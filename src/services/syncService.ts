/**
 * FaceGuard Sync Service
 *
 * Monitors network connectivity and processes the offline sync queue
 * when the device comes back online. Uses exponential back-off for
 * retries and automatically purges stale synced records.
 *
 * Cloud API calls are mocked with console.log for the prototype.
 */

import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import {
  getQueueItems,
  markSynced,
  retryFailed,
  getSyncStats,
  purgeOldRecords,
} from './database';
import { useAppStore } from '../store/appStore';
import type { SyncQueueItem, SyncStats } from '../types';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Maximum retries before an item is considered permanently failed. */
const MAX_RETRIES = 5;

/** Base delay (ms) for exponential back-off: 1 s, 2 s, 4 s, 8 s, 16 s. */
const BASE_BACKOFF_MS = 1_000;

/** Minimum interval between full sync sweeps (ms). Prevents rapid-fire. */
const MIN_SYNC_INTERVAL_MS = 10_000; // 10 seconds

// ---------------------------------------------------------------------------
// Internal state
// ---------------------------------------------------------------------------

let isSyncing = false;
let syncTimerId: ReturnType<typeof setInterval> | null = null;
let unsubscribeNetInfo: (() => void) | null = null;
let lastSyncAttempt = 0;

// ---------------------------------------------------------------------------
// Mock cloud API
// ---------------------------------------------------------------------------

/**
 * Simulate pushing a sync-queue item to a remote AWS endpoint.
 * In a production build this would be a real fetch/Amplify call.
 *
 * The mock has a 10 % random failure rate so we can exercise the
 * retry / back-off logic during development.
 */
async function mockCloudPush(item: SyncQueueItem): Promise<void> {
  // Simulate network latency (200-800 ms)
  const latency = 200 + Math.random() * 600;
  await new Promise<void>((resolve) => setTimeout(resolve, latency));

  // 10 % chance of failure for testing retries
  if (Math.random() < 0.1) {
    throw new Error('[Mock] Simulated API failure');
  }

  console.log(
    `[Sync] ✓ Pushed to cloud — ${item.operation.toUpperCase()} ` +
      `${item.tableName}/${item.recordId}`,
  );
}

// ---------------------------------------------------------------------------
// Core sync logic
// ---------------------------------------------------------------------------

/**
 * Process all pending items in the sync queue.
 * Each item is attempted individually so that a single failure doesn't
 * block the rest of the queue.
 */
async function processQueue(): Promise<void> {
  if (isSyncing) {
    console.log('[Sync] Sync already in progress – skipping');
    return;
  }

  // Throttle: don't sync more often than MIN_SYNC_INTERVAL_MS
  const now = Date.now();
  if (now - lastSyncAttempt < MIN_SYNC_INTERVAL_MS) return;
  lastSyncAttempt = now;

  isSyncing = true;

  try {
    const items = await getQueueItems(20);
    if (items.length === 0) {
      console.log('[Sync] Queue is empty – nothing to sync');
      isSyncing = false;
      await refreshStats();
      return;
    }

    console.log(`[Sync] Processing ${items.length} queue items…`);

    let successCount = 0;
    let failCount = 0;

    for (const item of items) {
      // Skip items that have exceeded max retries
      if (item.retryCount >= MAX_RETRIES) {
        console.warn(
          `[Sync] Skipping permanently failed item: ${item.id} ` +
            `(${item.retryCount} retries)`,
        );
        continue;
      }

      try {
        await mockCloudPush(item);
        await markSynced(item);
        successCount++;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown error';
        await retryFailed(item.id, message);
        failCount++;

        // Exponential back-off before trying the next item
        const backoff = BASE_BACKOFF_MS * Math.pow(2, item.retryCount);
        console.log(
          `[Sync] Item ${item.id} failed – will back off ${backoff} ms ` +
            `(attempt ${item.retryCount + 1}/${MAX_RETRIES})`,
        );
        await new Promise<void>((resolve) => setTimeout(resolve, backoff));
      }
    }

    console.log(
      `[Sync] Sweep complete – ${successCount} synced, ${failCount} failed`,
    );

    // Update the store's last-sync timestamp
    useAppStore.getState().setLastSyncAt(Date.now());
  } catch (error) {
    console.error('[Sync] Unexpected error during sync sweep:', error);
  } finally {
    isSyncing = false;
    await refreshStats();
  }
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

/**
 * Pull fresh stats from the database and push them into the Zustand store.
 */
async function refreshStats(): Promise<void> {
  try {
    const stats: SyncStats = await getSyncStats();

    // Preserve the isOnline flag from the store (it's set via NetInfo)
    const currentOnline = useAppStore.getState().syncStats.isOnline;
    const lastSync = useAppStore.getState().syncStats.lastSyncAt;

    useAppStore.getState().updateSyncStats({
      ...stats,
      isOnline: currentOnline,
      lastSyncAt: lastSync ?? stats.lastSyncAt,
    });
  } catch (error) {
    console.error('[Sync] Failed to refresh stats:', error);
  }
}

// ---------------------------------------------------------------------------
// Connectivity monitoring
// ---------------------------------------------------------------------------

/**
 * Handle connectivity changes from NetInfo.
 * Triggers an immediate sync attempt when the device comes online.
 */
function handleConnectivityChange(state: NetInfoState): void {
  const isOnline = state.isConnected === true && state.isInternetReachable !== false;

  console.log(`[Sync] Connectivity changed – online: ${isOnline}`);

  // Update the store
  useAppStore.getState().updateSyncStats({ isOnline });

  if (isOnline) {
    // Trigger an immediate sync when we come back online
    processQueue();
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Start the sync service:
 *  1. Subscribe to NetInfo connectivity events.
 *  2. Kick off an initial sync attempt.
 *  3. Optionally start a recurring interval timer.
 *
 * Safe to call multiple times – subsequent calls are no-ops.
 */
export function startSyncService(): void {
  if (unsubscribeNetInfo) {
    console.log('[Sync] Service already running');
    return;
  }

  console.log('[Sync] Starting sync service…');

  // 1. Subscribe to connectivity changes
  unsubscribeNetInfo = NetInfo.addEventListener(handleConnectivityChange);

  // 2. Check current connectivity & run initial sync
  NetInfo.fetch().then((state) => {
    handleConnectivityChange(state);
  });

  // 3. Start periodic sync if autoSync is enabled
  const { settings } = useAppStore.getState();
  if (settings.autoSync) {
    startPeriodicSync(settings.syncInterval);
  }
}

/**
 * Stop the sync service and clean up resources.
 */
export function stopSyncService(): void {
  console.log('[Sync] Stopping sync service…');

  if (unsubscribeNetInfo) {
    unsubscribeNetInfo();
    unsubscribeNetInfo = null;
  }

  stopPeriodicSync();
}

/**
 * Start a recurring sync interval.
 * @param intervalMinutes – How often to sweep the queue (minutes).
 */
export function startPeriodicSync(intervalMinutes: number): void {
  stopPeriodicSync(); // clear any existing timer

  const intervalMs = intervalMinutes * 60 * 1000;
  console.log(`[Sync] Periodic sync enabled every ${intervalMinutes} min`);

  syncTimerId = setInterval(() => {
    const { isOnline } = useAppStore.getState().syncStats;
    if (isOnline) {
      processQueue();
    }
  }, intervalMs);
}

/**
 * Stop the recurring sync interval.
 */
export function stopPeriodicSync(): void {
  if (syncTimerId) {
    clearInterval(syncTimerId);
    syncTimerId = null;
    console.log('[Sync] Periodic sync stopped');
  }
}

/**
 * Manually trigger a sync sweep (e.g. from a "Sync Now" button).
 * Returns immediately if already syncing or offline.
 */
export async function syncNow(): Promise<void> {
  const { isOnline } = useAppStore.getState().syncStats;

  if (!isOnline) {
    console.log('[Sync] Cannot sync – device is offline');
    return;
  }

  // Reset the throttle so manual sync always fires
  lastSyncAttempt = 0;
  await processQueue();
}

/**
 * Purge synced attendance records older than the configured retention window.
 * Should be called periodically (e.g. once per day).
 */
export async function purgeStaleData(): Promise<number> {
  const { retentionDays } = useAppStore.getState().settings;
  console.log(
    `[Sync] Purging synced records older than ${retentionDays} days…`,
  );
  const deleted = await purgeOldRecords(retentionDays);
  await refreshStats();
  return deleted;
}

/**
 * Get the current sync statistics (shorthand for reading the store).
 */
export function getSyncStatus(): SyncStats {
  return useAppStore.getState().syncStats;
}
