/**
 * FaceGuard Database Service
 *
 * SQLite-backed persistence layer using @op-engineering/op-sqlite.
 * Manages users, attendance logs, and an offline sync queue.
 * All public methods are async and wrapped in try/catch for safety.
 *
 * Uses `executeSync` for schema DDL (called once at startup) and
 * `execute` (async) for all runtime queries to keep the UI thread free.
 */

import { open, type DB, type QueryResult } from '@op-engineering/op-sqlite';
import type {
  User,
  AttendanceRecord,
  SyncQueueItem,
  SyncStats,
  SyncStatus,
  FaceEmbedding,
} from '../types';

// ---------------------------------------------------------------------------
// Singleton database instance
// ---------------------------------------------------------------------------

let db: DB | null = null;

const DB_NAME = 'faceguard.db';

// ---------------------------------------------------------------------------
// Initialisation
// ---------------------------------------------------------------------------

/**
 * Open (or create) the database and ensure all tables exist.
 * Safe to call multiple times – subsequent calls are no-ops.
 */
export async function initDatabase(): Promise<void> {
  if (db) return;

  try {
    db = open({ name: DB_NAME });

    // Users table – stores enrolled face data
    db.executeSync(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        employee_id TEXT UNIQUE NOT NULL,
        department TEXT,
        embedding_data TEXT NOT NULL,
        enrolled_at INTEGER NOT NULL,
        last_seen INTEGER,
        avatar_uri TEXT,
        sync_status TEXT DEFAULT 'pending'
      );
    `);

    // Attendance logs table – check-in / check-out records
    db.executeSync(`
      CREATE TABLE IF NOT EXISTS attendance_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        type TEXT NOT NULL,
        confidence REAL NOT NULL,
        liveness_score REAL NOT NULL,
        latitude REAL,
        longitude REAL,
        photo_uri TEXT,
        sync_status TEXT DEFAULT 'pending',
        FOREIGN KEY (user_id) REFERENCES users(id)
      );
    `);

    // Sync queue – items waiting to be pushed to the cloud
    db.executeSync(`
      CREATE TABLE IF NOT EXISTS sync_queue (
        id TEXT PRIMARY KEY,
        table_name TEXT NOT NULL,
        record_id TEXT NOT NULL,
        operation TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        retry_count INTEGER DEFAULT 0,
        last_error TEXT
      );
    `);

    // Indexes for common queries
    db.executeSync(
      'CREATE INDEX IF NOT EXISTS idx_attendance_user ON attendance_logs(user_id);',
    );
    db.executeSync(
      'CREATE INDEX IF NOT EXISTS idx_attendance_ts ON attendance_logs(timestamp);',
    );
    db.executeSync(
      'CREATE INDEX IF NOT EXISTS idx_sync_status ON sync_queue(retry_count);',
    );

    console.log('[DB] Database initialised successfully');
  } catch (error) {
    console.error('[DB] Failed to initialise database:', error);
    throw error;
  }
}

/**
 * Return the open database handle, initialising if necessary.
 */
function getDb(): DB {
  if (!db) {
    throw new Error(
      '[DB] Database not initialised. Call initDatabase() first.',
    );
  }
  return db;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Serialise an array of Float32Array embeddings into a JSON string for storage.
 */
function serialiseEmbeddings(embeddings: FaceEmbedding[]): string {
  return JSON.stringify(embeddings.map((e) => Array.from(e)));
}

/**
 * Deserialise stored embedding JSON back into Float32Arrays.
 */
function deserialiseEmbeddings(raw: string): FaceEmbedding[] {
  const parsed: number[][] = JSON.parse(raw);
  return parsed.map((arr) => new Float32Array(arr));
}

/**
 * Map a raw database row to our domain `User` type.
 */
function rowToUser(row: Record<string, unknown>): User {
  const embeddings = deserialiseEmbeddings(row.embedding_data as string);
  return {
    id: row.id as string,
    name: row.name as string,
    employeeId: row.employee_id as string,
    department: (row.department as string) ?? undefined,
    enrolledAt: row.enrolled_at as number,
    lastSeen: (row.last_seen as number) ?? undefined,
    embeddingCount: embeddings.length,
    syncStatus: row.sync_status as SyncStatus,
    avatarUri: (row.avatar_uri as string) ?? undefined,
  };
}

/**
 * Map a raw database row to our domain `AttendanceRecord` type.
 */
function rowToAttendance(row: Record<string, unknown>): AttendanceRecord {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    userName: row.user_name as string,
    timestamp: row.timestamp as number,
    type: row.type as 'check_in' | 'check_out',
    confidence: row.confidence as number,
    livenessScore: row.liveness_score as number,
    latitude: (row.latitude as number) ?? undefined,
    longitude: (row.longitude as number) ?? undefined,
    syncStatus: row.sync_status as SyncStatus,
    photoUri: (row.photo_uri as string) ?? undefined,
  };
}

/**
 * Map a raw database row to our domain `SyncQueueItem` type.
 */
function rowToSyncItem(row: Record<string, unknown>): SyncQueueItem {
  return {
    id: row.id as string,
    tableName: row.table_name as string,
    recordId: row.record_id as string,
    operation: row.operation as 'create' | 'update' | 'delete',
    data: row.data as string,
    createdAt: row.created_at as number,
    retryCount: row.retry_count as number,
    lastError: (row.last_error as string) ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// User CRUD
// ---------------------------------------------------------------------------

/**
 * Enrol a new user with their face embeddings.
 * Returns the newly created `User`.
 */
export async function enrollUser(params: {
  id: string;
  name: string;
  employeeId: string;
  department?: string;
  embeddings: FaceEmbedding[];
  avatarUri?: string;
}): Promise<User> {
  try {
    const database = getDb();
    const now = Date.now();
    const embeddingData = serialiseEmbeddings(params.embeddings);

    await database.execute(
      `INSERT INTO users (id, name, employee_id, department, embedding_data, enrolled_at, avatar_uri, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending');`,
      [
        params.id,
        params.name,
        params.employeeId,
        params.department ?? null,
        embeddingData,
        now,
        params.avatarUri ?? null,
      ],
    );

    // Also add an entry to the sync queue
    await addToQueue({
      id: `sync_${params.id}_${now}`,
      tableName: 'users',
      recordId: params.id,
      operation: 'create',
      data: JSON.stringify({
        ...params,
        embeddings: undefined, // don't double-serialize embeddings
        embeddingData,
      }),
    });

    console.log(`[DB] User enrolled: ${params.name} (${params.employeeId})`);

    return {
      id: params.id,
      name: params.name,
      employeeId: params.employeeId,
      department: params.department,
      enrolledAt: now,
      embeddingCount: params.embeddings.length,
      syncStatus: 'pending',
      avatarUri: params.avatarUri,
    };
  } catch (error) {
    console.error('[DB] Failed to enrol user:', error);
    throw error;
  }
}

/**
 * Retrieve a single user by ID.
 * Returns `null` if the user does not exist.
 */
export async function getUser(userId: string): Promise<User | null> {
  try {
    const database = getDb();
    const result: QueryResult = await database.execute(
      'SELECT * FROM users WHERE id = ?;',
      [userId],
    );

    if (!result.rows || result.rows.length === 0) return null;

    return rowToUser(result.rows[0] as Record<string, unknown>);
  } catch (error) {
    console.error('[DB] Failed to get user:', error);
    throw error;
  }
}

/**
 * Get the raw embedding data for a user (needed for face matching).
 */
export async function getUserEmbeddings(
  userId: string,
): Promise<FaceEmbedding[] | null> {
  try {
    const database = getDb();
    const result: QueryResult = await database.execute(
      'SELECT embedding_data FROM users WHERE id = ?;',
      [userId],
    );

    if (!result.rows || result.rows.length === 0) return null;

    const row = result.rows[0] as Record<string, unknown>;
    return deserialiseEmbeddings(row.embedding_data as string);
  } catch (error) {
    console.error('[DB] Failed to get user embeddings:', error);
    throw error;
  }
}

/**
 * Fetch all enrolled users, ordered by enrolment date (newest first).
 */
export async function getAllUsers(): Promise<User[]> {
  try {
    const database = getDb();
    const result: QueryResult = await database.execute(
      'SELECT * FROM users ORDER BY enrolled_at DESC;',
    );

    if (!result.rows || result.rows.length === 0) return [];

    return result.rows.map((row: Record<string, unknown>) => rowToUser(row));
  } catch (error) {
    console.error('[DB] Failed to get all users:', error);
    throw error;
  }
}

/**
 * Retrieve all users with their raw embeddings (for bulk recognition matching).
 * Returns an array of { user, embeddings } pairs.
 */
export async function getAllUsersWithEmbeddings(): Promise<
  { user: User; embeddings: FaceEmbedding[] }[]
> {
  try {
    const database = getDb();
    const result: QueryResult = await database.execute(
      'SELECT * FROM users ORDER BY enrolled_at DESC;',
    );

    if (!result.rows || result.rows.length === 0) return [];

    return result.rows.map((row: Record<string, unknown>) => ({
      user: rowToUser(row),
      embeddings: deserialiseEmbeddings(row.embedding_data as string),
    }));
  } catch (error) {
    console.error('[DB] Failed to get users with embeddings:', error);
    throw error;
  }
}

/**
 * Delete a user and their related attendance logs.
 */
export async function deleteUser(userId: string): Promise<void> {
  try {
    const database = getDb();
    const now = Date.now();

    // Remove attendance logs referencing this user
    await database.execute('DELETE FROM attendance_logs WHERE user_id = ?;', [
      userId,
    ]);

    // Remove the user
    await database.execute('DELETE FROM users WHERE id = ?;', [userId]);

    // Queue the deletion for syncing
    await addToQueue({
      id: `sync_del_${userId}_${now}`,
      tableName: 'users',
      recordId: userId,
      operation: 'delete',
      data: JSON.stringify({ userId }),
    });

    console.log(`[DB] User deleted: ${userId}`);
  } catch (error) {
    console.error('[DB] Failed to delete user:', error);
    throw error;
  }
}

/**
 * Bump a user's `last_seen` timestamp (called on each successful recognition).
 */
export async function updateLastSeen(userId: string): Promise<void> {
  try {
    const database = getDb();
    const now = Date.now();
    await database.execute('UPDATE users SET last_seen = ? WHERE id = ?;', [
      now,
      userId,
    ]);
  } catch (error) {
    console.error('[DB] Failed to update last_seen:', error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Attendance CRUD
// ---------------------------------------------------------------------------

/**
 * Record an attendance event (check-in or check-out).
 * Returns the newly created `AttendanceRecord`.
 */
export async function logAttendance(params: {
  id: string;
  userId: string;
  userName: string;
  type: 'check_in' | 'check_out';
  confidence: number;
  livenessScore: number;
  latitude?: number;
  longitude?: number;
  photoUri?: string;
}): Promise<AttendanceRecord> {
  try {
    const database = getDb();
    const now = Date.now();

    await database.execute(
      `INSERT INTO attendance_logs
         (id, user_id, user_name, timestamp, type, confidence, liveness_score,
          latitude, longitude, photo_uri, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending');`,
      [
        params.id,
        params.userId,
        params.userName,
        now,
        params.type,
        params.confidence,
        params.livenessScore,
        params.latitude ?? null,
        params.longitude ?? null,
        params.photoUri ?? null,
      ],
    );

    // Also update the user's last-seen timestamp
    await updateLastSeen(params.userId);

    // Queue for cloud sync
    await addToQueue({
      id: `sync_att_${params.id}_${now}`,
      tableName: 'attendance_logs',
      recordId: params.id,
      operation: 'create',
      data: JSON.stringify({ ...params, timestamp: now }),
    });

    console.log(
      `[DB] Attendance logged: ${params.userName} – ${params.type}`,
    );

    return {
      id: params.id,
      userId: params.userId,
      userName: params.userName,
      timestamp: now,
      type: params.type,
      confidence: params.confidence,
      livenessScore: params.livenessScore,
      latitude: params.latitude,
      longitude: params.longitude,
      syncStatus: 'pending',
      photoUri: params.photoUri,
    };
  } catch (error) {
    console.error('[DB] Failed to log attendance:', error);
    throw error;
  }
}

/**
 * Fetch attendance logs, optionally limited to the N most recent.
 * Ordered newest-first.
 */
export async function getAttendanceLogs(
  limit = 50,
): Promise<AttendanceRecord[]> {
  try {
    const database = getDb();
    const result: QueryResult = await database.execute(
      'SELECT * FROM attendance_logs ORDER BY timestamp DESC LIMIT ?;',
      [limit],
    );

    if (!result.rows || result.rows.length === 0) return [];

    return result.rows.map((row: Record<string, unknown>) =>
      rowToAttendance(row),
    );
  } catch (error) {
    console.error('[DB] Failed to get attendance logs:', error);
    throw error;
  }
}

/**
 * Fetch attendance history for a specific user, newest-first.
 */
export async function getAttendanceByUser(
  userId: string,
  limit = 50,
): Promise<AttendanceRecord[]> {
  try {
    const database = getDb();
    const result: QueryResult = await database.execute(
      'SELECT * FROM attendance_logs WHERE user_id = ? ORDER BY timestamp DESC LIMIT ?;',
      [userId, limit],
    );

    if (!result.rows || result.rows.length === 0) return [];

    return result.rows.map((row: Record<string, unknown>) =>
      rowToAttendance(row),
    );
  } catch (error) {
    console.error('[DB] Failed to get attendance for user:', error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Sync Queue Operations
// ---------------------------------------------------------------------------

/**
 * Push a new item into the offline sync queue.
 */
export async function addToQueue(params: {
  id: string;
  tableName: string;
  recordId: string;
  operation: 'create' | 'update' | 'delete';
  data: string;
}): Promise<void> {
  try {
    const database = getDb();
    const now = Date.now();

    await database.execute(
      `INSERT INTO sync_queue (id, table_name, record_id, operation, data, created_at)
       VALUES (?, ?, ?, ?, ?, ?);`,
      [
        params.id,
        params.tableName,
        params.recordId,
        params.operation,
        params.data,
        now,
      ],
    );
  } catch (error) {
    console.error('[DB] Failed to add to sync queue:', error);
    throw error;
  }
}

/**
 * Get all pending sync queue items, optionally capped at `limit`.
 * Items with the fewest retry attempts are returned first.
 */
export async function getQueueItems(
  limit = 20,
): Promise<SyncQueueItem[]> {
  try {
    const database = getDb();
    const result: QueryResult = await database.execute(
      'SELECT * FROM sync_queue ORDER BY retry_count ASC, created_at ASC LIMIT ?;',
      [limit],
    );

    if (!result.rows || result.rows.length === 0) return [];

    return result.rows.map((row: Record<string, unknown>) =>
      rowToSyncItem(row),
    );
  } catch (error) {
    console.error('[DB] Failed to get queue items:', error);
    throw error;
  }
}

/**
 * Mark a sync queue item as successfully synced (remove it from the queue)
 * and update the corresponding record's `sync_status` in its source table.
 */
export async function markSynced(item: SyncQueueItem): Promise<void> {
  try {
    const database = getDb();

    // Remove from the queue
    await database.execute('DELETE FROM sync_queue WHERE id = ?;', [item.id]);

    // Update the source record's sync status
    if (item.tableName === 'users') {
      await database.execute(
        "UPDATE users SET sync_status = 'synced' WHERE id = ?;",
        [item.recordId],
      );
    } else if (item.tableName === 'attendance_logs') {
      await database.execute(
        "UPDATE attendance_logs SET sync_status = 'synced' WHERE id = ?;",
        [item.recordId],
      );
    }

    console.log(`[DB] Sync completed for ${item.tableName}/${item.recordId}`);
  } catch (error) {
    console.error('[DB] Failed to mark item as synced:', error);
    throw error;
  }
}

/**
 * Increment the retry count for a failed sync item and record the error.
 */
export async function retryFailed(
  itemId: string,
  errorMessage: string,
): Promise<void> {
  try {
    const database = getDb();

    await database.execute(
      `UPDATE sync_queue
         SET retry_count = retry_count + 1,
             last_error = ?
       WHERE id = ?;`,
      [errorMessage, itemId],
    );
  } catch (error) {
    console.error('[DB] Failed to update retry for sync item:', error);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Statistics & Maintenance
// ---------------------------------------------------------------------------

/**
 * Total number of enrolled users.
 */
export async function getUserCount(): Promise<number> {
  try {
    const database = getDb();
    const result: QueryResult = await database.execute(
      'SELECT COUNT(*) as count FROM users;',
    );
    const row = result.rows?.[0] as Record<string, unknown> | undefined;
    return (row?.count as number) ?? 0;
  } catch (error) {
    console.error('[DB] Failed to get user count:', error);
    return 0;
  }
}

/**
 * Total number of attendance records.
 */
export async function getAttendanceCount(): Promise<number> {
  try {
    const database = getDb();
    const result: QueryResult = await database.execute(
      'SELECT COUNT(*) as count FROM attendance_logs;',
    );
    const row = result.rows?.[0] as Record<string, unknown> | undefined;
    return (row?.count as number) ?? 0;
  } catch (error) {
    console.error('[DB] Failed to get attendance count:', error);
    return 0;
  }
}

/**
 * Get a snapshot of sync queue statistics.
 */
export async function getSyncStats(): Promise<SyncStats> {
  try {
    const database = getDb();

    const pending: QueryResult = await database.execute(
      'SELECT COUNT(*) as count FROM sync_queue WHERE retry_count < 5;',
    );
    const errored: QueryResult = await database.execute(
      'SELECT COUNT(*) as count FROM sync_queue WHERE retry_count >= 5;',
    );
    const synced: QueryResult = await database.execute(
      "SELECT COUNT(*) as count FROM attendance_logs WHERE sync_status = 'synced';",
    );

    const pendingRow = pending.rows?.[0] as Record<string, unknown> | undefined;
    const errorRow = errored.rows?.[0] as Record<string, unknown> | undefined;
    const syncedRow = synced.rows?.[0] as Record<string, unknown> | undefined;

    return {
      pendingCount: (pendingRow?.count as number) ?? 0,
      syncedCount: (syncedRow?.count as number) ?? 0,
      errorCount: (errorRow?.count as number) ?? 0,
      lastSyncAt: null, // updated by syncService
      isOnline: false, // updated by syncService
    };
  } catch (error) {
    console.error('[DB] Failed to get sync stats:', error);
    return {
      pendingCount: 0,
      syncedCount: 0,
      errorCount: 0,
      lastSyncAt: null,
      isOnline: false,
    };
  }
}

/**
 * Purge synced attendance records older than `days`.
 * Returns the number of records deleted.
 */
export async function purgeOldRecords(days: number): Promise<number> {
  try {
    const database = getDb();
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;

    const result: QueryResult = await database.execute(
      "DELETE FROM attendance_logs WHERE sync_status = 'synced' AND timestamp < ?;",
      [cutoff],
    );

    const deleted = result.rowsAffected ?? 0;
    console.log(
      `[DB] Purged ${deleted} synced attendance records older than ${days} days`,
    );
    return deleted;
  } catch (error) {
    console.error('[DB] Failed to purge old records:', error);
    return 0;
  }
}

/**
 * Close the database connection. Usually only needed on app shutdown.
 */
export async function closeDatabase(): Promise<void> {
  try {
    if (db) {
      db.close();
      db = null;
      console.log('[DB] Database closed');
    }
  } catch (error) {
    console.error('[DB] Failed to close database:', error);
  }
}
