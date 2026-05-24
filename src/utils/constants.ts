/**
 * FaceGuard Constants
 * 
 * Global configuration values for ML models, thresholds, and app behavior.
 */

// ===== ML Model Configuration =====

/** MobileFaceNet model configuration */
export const FACE_RECOGNITION_CONFIG = {
  /** Input image dimensions */
  inputWidth: 112,
  inputHeight: 112,
  /** Number of channels (RGB) */
  channels: 3,
  /** Output embedding dimensions */
  embeddingDimension: 128,
  /** Model file path */
  modelFile: 'mobilefacenet.tflite',
  /** Pixel normalization range: [-1, 1] */
  normMean: 127.5,
  normStd: 127.5,
} as const;

// ===== Face Detection Thresholds =====

export const FACE_DETECTION_CONFIG = {
  /** Minimum face size relative to frame (0-1) */
  minFaceSize: 0.15,
  /** Maximum face size relative to frame (0-1) */
  maxFaceSize: 0.85,
  /** Minimum detection confidence */
  minConfidence: 0.7,
  /** Frame processing rate (FPS) */
  targetFPS: 10,
  /** Face must be within this % of center */
  centerTolerance: 0.2,
} as const;

// ===== Liveness Detection Thresholds =====

export const LIVENESS_CONFIG = {
  /** Blink detection */
  blink: {
    /** Eye open probability below this = closed */
    eyeClosedThreshold: 0.3,
    /** Eye open probability above this = open */
    eyeOpenThreshold: 0.7,
    /** Max time between close and open (ms) */
    maxBlinkDuration: 500,
    /** Consecutive frames required */
    requiredFrames: 3,
  },
  /** Smile detection */
  smile: {
    /** Smile probability above this = smiling */
    smileThreshold: 0.7,
    /** Consecutive frames required */
    requiredFrames: 3,
  },
  /** Head turn detection */
  headTurn: {
    /** Yaw angle threshold for left turn (degrees) */
    leftTurnThreshold: -25,
    /** Yaw angle threshold for right turn (degrees) */
    rightTurnThreshold: 25,
    /** Consecutive frames required */
    requiredFrames: 3,
  },
  /** Challenge timeout (ms) */
  challengeTimeout: 5000,
  /** Number of challenges per session */
  defaultChallengeCount: 3,
  /** Minimum challenges to pass */
  minPassCount: 2,
} as const;

// ===== Face Recognition Thresholds =====

export const RECOGNITION_CONFIG = {
  /** Cosine similarity threshold for a match */
  defaultThreshold: 0.6,
  /** High confidence match */
  highConfidenceThreshold: 0.8,
  /** Number of embeddings to capture during enrollment */
  enrollmentCaptureCount: 5,
  /** Minimum embeddings required for enrollment */
  minEnrollmentEmbeddings: 3,
} as const;

// ===== Sync Configuration =====

export const SYNC_CONFIG = {
  /** Auto-sync interval (minutes) */
  defaultSyncInterval: 15,
  /** Max retry attempts */
  maxRetries: 5,
  /** Initial retry delay (ms) */
  initialRetryDelay: 1000,
  /** Max retry delay (ms) */
  maxRetryDelay: 60000,
  /** Batch size for sync operations */
  batchSize: 50,
  /** Default data retention (days) */
  defaultRetentionDays: 30,
} as const;

// ===== UI Constants =====

export const UI_CONFIG = {
  /** Animation durations */
  animation: {
    fast: 150,
    normal: 300,
    slow: 500,
    verySlow: 1000,
  },
  /** Camera guide dimensions */
  camera: {
    /** Guide circle size as % of screen width */
    guideSizeRatio: 0.7,
    /** Corner marker size */
    cornerSize: 24,
    /** Corner marker border width */
    cornerBorderWidth: 3,
  },
} as const;

// ===== Database Configuration =====

export const DB_CONFIG = {
  /** Database name */
  name: 'faceguard.db',
  /** Schema version */
  version: 1,
} as const;
