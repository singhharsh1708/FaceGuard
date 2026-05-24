/**
 * FaceGuard App Store
 *
 * Central Zustand store for global application state.
 * Settings are persisted to disk via react-native-mmkv so they survive
 * app restarts without touching SQLite.
 */

import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import type {
  AppState,
  AppSettings,
  FaceDetectionResult,
  LivenessState,
  LivenessChallenge,
  SyncStats,
  User,
} from '../types';

// ---------------------------------------------------------------------------
// MMKV instance for persisting settings
// ---------------------------------------------------------------------------

const storage = createMMKV({ id: 'faceguard-settings' });

/** Key used for the serialised settings blob. */
const SETTINGS_KEY = 'app_settings';
const LAST_SYNC_KEY = 'last_sync_at';

// ---------------------------------------------------------------------------
// Default values
// ---------------------------------------------------------------------------

const DEFAULT_SETTINGS: AppSettings = {
  recognitionThreshold: 0.6,
  livenessRequired: true,
  challengeCount: 3,
  autoSync: true,
  syncInterval: 15, // minutes
  retentionDays: 30,
  hapticFeedback: true,
  soundEffects: true,
};

const DEFAULT_SYNC_STATS: SyncStats = {
  pendingCount: 0,
  syncedCount: 0,
  errorCount: 0,
  lastSyncAt: null,
  isOnline: false,
};

/**
 * Load persisted settings from MMKV, falling back to defaults for any
 * missing keys (e.g. after an app update adds new settings).
 */
function loadPersistedSettings(): AppSettings {
  try {
    const raw = storage.getString(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };

    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    console.warn('[Store] Failed to parse persisted settings, using defaults');
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Write the current settings to MMKV.
 */
function persistSettings(settings: AppSettings): void {
  try {
    storage.set(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    console.error('[Store] Failed to persist settings:', error);
  }
}

// ---------------------------------------------------------------------------
// Store actions interface
// ---------------------------------------------------------------------------

interface AppActions {
  // --- Scanner / processing ---
  setProcessing: (isProcessing: boolean) => void;
  setCameraReady: (ready: boolean) => void;
  setCurrentFace: (face: FaceDetectionResult | null) => void;

  // --- Auth ---
  setAuthenticated: (auth: boolean) => void;
  setCurrentUser: (user: User | null) => void;

  // --- Liveness ---
  setLivenessState: (state: LivenessState) => void;
  setCurrentChallenge: (challenge: LivenessChallenge | null) => void;
  setChallengeProgress: (progress: number) => void;
  resetLiveness: () => void;

  // --- Sync ---
  updateSyncStats: (stats: Partial<SyncStats>) => void;
  setLastSyncAt: (timestamp: number) => void;

  // --- Settings ---
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;

  // --- Bulk reset ---
  resetAppState: () => void;
}

// ---------------------------------------------------------------------------
// Store creation
// ---------------------------------------------------------------------------

export const useAppStore = create<AppState & AppActions>()((set, get) => ({
  // ---- Initial state -------------------------------------------------

  // Auth
  isAuthenticated: false,
  currentUser: null,

  // Scanner
  isCameraReady: false,
  isProcessing: false,
  currentFace: null,

  // Liveness
  livenessState: 'idle' as LivenessState,
  currentChallenge: null,
  challengeProgress: 0,

  // Sync
  syncStats: { ...DEFAULT_SYNC_STATS },

  // Settings (hydrated from MMKV)
  settings: loadPersistedSettings(),

  // ---- Actions -------------------------------------------------------

  setProcessing: (isProcessing) => set({ isProcessing }),

  setCameraReady: (ready) => set({ isCameraReady: ready }),

  setCurrentFace: (face) => set({ currentFace: face }),

  setAuthenticated: (auth) => set({ isAuthenticated: auth }),

  setCurrentUser: (user) => set({ currentUser: user }),

  setLivenessState: (state) => set({ livenessState: state }),

  setCurrentChallenge: (challenge) => set({ currentChallenge: challenge }),

  setChallengeProgress: (progress) =>
    set({ challengeProgress: Math.max(0, Math.min(1, progress)) }),

  resetLiveness: () =>
    set({
      livenessState: 'idle',
      currentChallenge: null,
      challengeProgress: 0,
    }),

  updateSyncStats: (patch) =>
    set((state) => ({
      syncStats: { ...state.syncStats, ...patch },
    })),

  setLastSyncAt: (timestamp) => {
    storage.set(LAST_SYNC_KEY, timestamp);
    set((state) => ({
      syncStats: { ...state.syncStats, lastSyncAt: timestamp },
    }));
  },

  updateSettings: (patch) => {
    const merged = { ...get().settings, ...patch };
    persistSettings(merged);
    set({ settings: merged });
  },

  resetSettings: () => {
    persistSettings(DEFAULT_SETTINGS);
    set({ settings: { ...DEFAULT_SETTINGS } });
  },

  resetAppState: () => {
    set({
      isAuthenticated: false,
      currentUser: null,
      isCameraReady: false,
      isProcessing: false,
      currentFace: null,
      livenessState: 'idle',
      currentChallenge: null,
      challengeProgress: 0,
      syncStats: { ...DEFAULT_SYNC_STATS },
    });
  },
}));

// ---------------------------------------------------------------------------
// Convenience selectors (for performance-critical reads)
// ---------------------------------------------------------------------------

/** Select only settings – avoids re-renders from scanner state changes. */
export const useSettings = () => useAppStore((s) => s.settings);

/** Select only sync stats. */
export const useSyncStats = () => useAppStore((s) => s.syncStats);

/** Select only liveness-related state. */
export const useLivenessSlice = () =>
  useAppStore((s) => ({
    livenessState: s.livenessState,
    currentChallenge: s.currentChallenge,
    challengeProgress: s.challengeProgress,
  }));

/** Select only scanner-related state. */
export const useScannerSlice = () =>
  useAppStore((s) => ({
    isProcessing: s.isProcessing,
    isCameraReady: s.isCameraReady,
    currentFace: s.currentFace,
  }));
