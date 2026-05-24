/**
 * FaceGuard Type Definitions
 */

// ===== Face Detection Types =====

export interface FaceBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FaceLandmarks {
  leftEye: { x: number; y: number };
  rightEye: { x: number; y: number };
  nose: { x: number; y: number };
  leftMouth: { x: number; y: number };
  rightMouth: { x: number; y: number };
  leftEar?: { x: number; y: number };
  rightEar?: { x: number; y: number };
}

export interface FaceDetectionResult {
  bounds: FaceBoundingBox;
  landmarks: FaceLandmarks;
  smilingProbability: number;
  leftEyeOpenProbability: number;
  rightEyeOpenProbability: number;
  rollAngle: number; // head tilt
  yawAngle: number; // left-right turn
  pitchAngle: number; // up-down nod
}

// ===== Liveness Detection Types =====

export type LivenessChallenge = 'blink' | 'smile' | 'turn_left' | 'turn_right' | 'nod';

export type LivenessState =
  | 'idle'
  | 'detecting_face'
  | 'face_detected'
  | 'challenge_active'
  | 'challenge_passed'
  | 'challenge_failed'
  | 'liveness_confirmed'
  | 'liveness_failed';

export interface LivenessChallengeConfig {
  type: LivenessChallenge;
  label: string;
  instruction: string;
  icon: string;
  timeoutMs: number;
  thresholds: Record<string, number>;
}

export interface LivenessResult {
  passed: boolean;
  challenges: {
    type: LivenessChallenge;
    passed: boolean;
    confidence: number;
    durationMs: number;
  }[];
  overallConfidence: number;
  timestamp: number;
}

// ===== Face Recognition Types =====

export type FaceEmbedding = Float32Array;

export interface RecognitionResult {
  matched: boolean;
  userId: string | null;
  userName: string | null;
  confidence: number;
  distanceScore: number;
  processingTimeMs: number;
}

// ===== User & Enrollment Types =====

export interface User {
  id: string;
  name: string;
  employeeId: string;
  department?: string;
  enrolledAt: number;
  lastSeen?: number;
  embeddingCount: number;
  syncStatus: SyncStatus;
  avatarUri?: string;
}

export interface EnrollmentData {
  name: string;
  employeeId: string;
  department?: string;
  embeddings: FaceEmbedding[];
  capturedImages: string[]; // base64 or file URIs
}

// ===== Attendance Types =====

export interface AttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  timestamp: number;
  type: 'check_in' | 'check_out';
  confidence: number;
  livenessScore: number;
  latitude?: number;
  longitude?: number;
  syncStatus: SyncStatus;
  photoUri?: string;
}

// ===== Sync Types =====

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'error';

export interface SyncQueueItem {
  id: string;
  tableName: string;
  recordId: string;
  operation: 'create' | 'update' | 'delete';
  data: string; // JSON stringified
  createdAt: number;
  retryCount: number;
  lastError?: string;
}

export interface SyncStats {
  pendingCount: number;
  syncedCount: number;
  errorCount: number;
  lastSyncAt: number | null;
  isOnline: boolean;
}

// ===== App State Types =====

export interface AppState {
  // Auth
  isAuthenticated: boolean;
  currentUser: User | null;

  // Scanner
  isCameraReady: boolean;
  isProcessing: boolean;
  currentFace: FaceDetectionResult | null;

  // Liveness
  livenessState: LivenessState;
  currentChallenge: LivenessChallenge | null;
  challengeProgress: number; // 0-1

  // Sync
  syncStats: SyncStats;

  // Settings
  settings: AppSettings;
}

export interface AppSettings {
  recognitionThreshold: number; // 0.5-0.9, default 0.6
  livenessRequired: boolean;
  challengeCount: number; // 2-4
  autoSync: boolean;
  syncInterval: number; // minutes
  retentionDays: number; // local data retention
  hapticFeedback: boolean;
  soundEffects: boolean;
}

// ===== Navigation Types =====

export type RootStackParamList = {
  index: undefined;
  enroll: undefined;
  verify: undefined;
  attendance: undefined;
  settings: undefined;
  'user-detail': { userId: string };
};

// ===== ML Model Types =====

export interface ModelInfo {
  name: string;
  version: string;
  size: number; // bytes
  inputShape: number[];
  outputShape: number[];
  isLoaded: boolean;
  loadTimeMs?: number;
}
