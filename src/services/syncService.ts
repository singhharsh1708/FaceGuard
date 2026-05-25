/**
 * Monitors network connectivity and processes the offline sync queue when online.
 * Uses exponential back-off for retries and purges stale synced records on demand.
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

const MAX_RETRIES         = 5;
const BASE_BACKOFF_MS     = 1_000;
const MIN_SYNC_INTERVAL_MS = 10_000;

let isSyncing             = false;
let syncTimerId: ReturnType<typeof setInterval> | null = null;
let unsubscribeNetInfo: (() => void) | null = null;
let lastSyncAttempt       = 0;

/**
 * Cloud push configuration via environment variables (see .env.example):
 *   EXPO_PUBLIC_SYNC_API_URL  — POST endpoint for attendance records
 *   EXPO_PUBLIC_SYNC_API_KEY  — Bearer token for Authorization header
 *
 * Expected contract:
 *   POST <SYNC_API_URL>
 *   Content-Type: application/json
 *   Authorization: Bearer <key>
 *   Body: { operation, tableName, recordId, data }
 *   Success: HTTP 2xx
 */
const SYNC_API_URL = process.env['EXPO_PUBLIC_SYNC_API_URL'] ?? '';
const SYNC_API_KEY = process.env['EXPO_PUBLIC_SYNC_API_KEY'] ?? '';

async function pushToCloud(item: SyncQueueItem): Promise<void> {
  if (!SYNC_API_URL) {
    console.warn('[Sync] EXPO_PUBLIC_SYNC_API_URL not set — skipping cloud push. Add it to .env to enable real sync.');
    return;
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (SYNC_API_KEY) headers['Authorization'] = `Bearer ${SYNC_API_KEY}`;

  const response = await fetch(SYNC_API_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      operation: item.operation,
      tableName: item.tableName,
      recordId:  item.recordId,
      data:      item.data,
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`[Sync] HTTP ${response.status} — ${text.slice(0, 120)}`);
  }

  console.log(`[Sync] ✓ Pushed to cloud — ${item.operation.toUpperCase()} ${item.tableName}/${item.recordId}`);
}

async function processQueue(): Promise<void> {
  if (isSyncing) {
    console.log('[Sync] Sync already in progress – skipping');
    return;
  }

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
    let failCount    = 0;

    for (const item of items) {
      if (item.retryCount >= MAX_RETRIES) {
        console.warn(`[Sync] Skipping permanently failed item: ${item.id} (${item.retryCount} retries)`);
        continue;
      }

      try {
        await pushToCloud(item);
        await markSynced(item);
        successCount++;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        await retryFailed(item.id, message);
        failCount++;

        const backoff = BASE_BACKOFF_MS * Math.pow(2, item.retryCount);
        console.log(`[Sync] Item ${item.id} failed – will back off ${backoff} ms (attempt ${item.retryCount + 1}/${MAX_RETRIES})`);
        await new Promise<void>((resolve) => setTimeout(resolve, backoff));
      }
    }

    console.log(`[Sync] Sweep complete – ${successCount} synced, ${failCount} failed`);
    useAppStore.getState().setLastSyncAt(Date.now());
  } catch (error) {
    console.error('[Sync] Unexpected error during sync sweep:', error);
  } finally {
    isSyncing = false;
    await refreshStats();
  }
}

async function refreshStats(): Promise<void> {
  try {
    const stats: SyncStats = await getSyncStats();
    const currentOnline    = useAppStore.getState().syncStats.isOnline;
    const lastSync         = useAppStore.getState().syncStats.lastSyncAt;
    useAppStore.getState().updateSyncStats({
      ...stats,
      isOnline:   currentOnline,
      lastSyncAt: lastSync ?? stats.lastSyncAt,
    });
  } catch (error) {
    console.error('[Sync] Failed to refresh stats:', error);
  }
}

function handleConnectivityChange(state: NetInfoState): void {
  const isOnline = state.isConnected === true && state.isInternetReachable !== false;
  console.log(`[Sync] Connectivity changed – online: ${isOnline}`);
  useAppStore.getState().updateSyncStats({ isOnline });
  if (isOnline) processQueue();
}

export function startSyncService(): void {
  if (unsubscribeNetInfo) {
    console.log('[Sync] Service already running');
    return;
  }

  console.log('[Sync] Starting sync service…');
  unsubscribeNetInfo = NetInfo.addEventListener(handleConnectivityChange);
  NetInfo.fetch().then(handleConnectivityChange);

  const { settings } = useAppStore.getState();
  if (settings.autoSync) startPeriodicSync(settings.syncInterval);
}

export function stopSyncService(): void {
  console.log('[Sync] Stopping sync service…');
  if (unsubscribeNetInfo) {
    unsubscribeNetInfo();
    unsubscribeNetInfo = null;
  }
  stopPeriodicSync();
}

export function startPeriodicSync(intervalMinutes: number): void {
  stopPeriodicSync();
  const intervalMs = intervalMinutes * 60 * 1000;
  console.log(`[Sync] Periodic sync enabled every ${intervalMinutes} min`);
  syncTimerId = setInterval(() => {
    if (useAppStore.getState().syncStats.isOnline) processQueue();
  }, intervalMs);
}

export function stopPeriodicSync(): void {
  if (syncTimerId) {
    clearInterval(syncTimerId);
    syncTimerId = null;
    console.log('[Sync] Periodic sync stopped');
  }
}

export async function syncNow(): Promise<void> {
  if (!useAppStore.getState().syncStats.isOnline) {
    console.log('[Sync] Cannot sync – device is offline');
    return;
  }
  // Reset throttle so a manual sync always fires immediately.
  lastSyncAttempt = 0;
  await processQueue();
}

export async function purgeStaleData(): Promise<number> {
  const { retentionDays } = useAppStore.getState().settings;
  console.log(`[Sync] Purging synced records older than ${retentionDays} days…`);
  const deleted = await purgeOldRecords(retentionDays);
  await refreshStats();
  return deleted;
}

export function getSyncStatus(): SyncStats {
  return useAppStore.getState().syncStats;
}
