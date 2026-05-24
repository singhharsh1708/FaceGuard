/**
 * FaceGuard — Liveness Detection Engine
 *
 * A state-machine that orchestrates liveness challenges (blink, smile,
 * turn_left, turn_right). A session randomly selects 2-3 challenges and
 * presents them one-by-one.  Each challenge has a 5-second timeout.
 *
 * Detection thresholds:
 *  • Blink  — eyeOpenProbability < 0.3 then > 0.7 within 500 ms
 *  • Smile  — smilingProbability > 0.7 for 3+ consecutive frames
 *  • Turn   — |yawAngle| > 25° for 3+ consecutive frames
 */

import type {
  FaceDetectionResult,
  LivenessChallenge,
  LivenessChallengeConfig,
  LivenessResult,
  LivenessState,
} from '../types';

// ─── Challenge Configurations ───────────────────────────────────────────────

/** Default timeout for every challenge (ms). */
const DEFAULT_TIMEOUT_MS = 5_000;

/** Maximum elapsed time (ms) between eyes-closed and eyes-open for a valid blink. */
const BLINK_RECOVERY_WINDOW_MS = 500;

/** Number of consecutive frames required for smile / head-turn confirmation. */
const CONSECUTIVE_FRAME_THRESHOLD = 3;

/**
 * Pre-defined configuration for each supported liveness challenge.
 * `thresholds` keys are specific to each challenge type.
 */
export const CHALLENGE_CONFIGS: Record<
  Exclude<LivenessChallenge, 'nod'>,
  LivenessChallengeConfig
> = {
  blink: {
    type: 'blink',
    label: 'Blink',
    instruction: 'Blink your eyes naturally',
    icon: '👁️',
    timeoutMs: DEFAULT_TIMEOUT_MS,
    thresholds: {
      /** Eye-open probability that counts as "closed". */
      closedThreshold: 0.3,
      /** Eye-open probability that counts as "open" after a blink. */
      openThreshold: 0.7,
      /** Max ms between close → open to count as a blink. */
      recoveryWindowMs: BLINK_RECOVERY_WINDOW_MS,
    },
  },
  smile: {
    type: 'smile',
    label: 'Smile',
    instruction: 'Give us your best smile!',
    icon: '😊',
    timeoutMs: DEFAULT_TIMEOUT_MS,
    thresholds: {
      /** Minimum smiling probability per frame. */
      smilingThreshold: 0.7,
      /** Number of consecutive frames above threshold. */
      consecutiveFrames: CONSECUTIVE_FRAME_THRESHOLD,
    },
  },
  turn_left: {
    type: 'turn_left',
    label: 'Turn Left',
    instruction: 'Slowly turn your head to the left',
    icon: '👈',
    timeoutMs: DEFAULT_TIMEOUT_MS,
    thresholds: {
      /** Minimum absolute yaw angle (degrees) — negative = left. */
      yawThreshold: -25,
      consecutiveFrames: CONSECUTIVE_FRAME_THRESHOLD,
    },
  },
  turn_right: {
    type: 'turn_right',
    label: 'Turn Right',
    instruction: 'Slowly turn your head to the right',
    icon: '👉',
    timeoutMs: DEFAULT_TIMEOUT_MS,
    thresholds: {
      /** Minimum yaw angle (degrees) — positive = right. */
      yawThreshold: 25,
      consecutiveFrames: CONSECUTIVE_FRAME_THRESHOLD,
    },
  },
};

// ─── Internal tracker types ─────────────────────────────────────────────────

interface BlinkTracker {
  /** Timestamp (ms) when eyes were detected as closed. */
  closedAt: number | null;
}

interface ConsecutiveTracker {
  /** Running count of consecutive frames that satisfy the threshold. */
  count: number;
}

// ─── LivenessEngine ─────────────────────────────────────────────────────────

/**
 * Orchestrates a liveness-detection session.
 *
 * Usage:
 * ```ts
 * const engine = new LivenessEngine();
 * engine.startSession();           // picks 2-3 random challenges
 *
 * // inside your frame-processor / camera callback:
 * const result = engine.processFace(detectedFace);
 * if (result) {
 *   // session complete – check result.passed
 * }
 * ```
 */
export class LivenessEngine {
  // ── Session state ──────────────────────────────────────────────────────

  private _state: LivenessState = 'idle';
  private _challenges: LivenessChallengeConfig[] = [];
  private _currentIndex = 0;
  private _challengeStartedAt = 0;

  // ── Per-challenge trackers ─────────────────────────────────────────────

  private _blinkTracker: BlinkTracker = { closedAt: null };
  private _consecutiveTracker: ConsecutiveTracker = { count: 0 };

  // ── Results accumulator ────────────────────────────────────────────────

  private _results: LivenessResult['challenges'] = [];

  // ────────────────────────────────────────────────────────────────────────
  // Public API
  // ────────────────────────────────────────────────────────────────────────

  /**
   * Start a new liveness session.
   * Randomly selects 2-3 challenges and transitions to `detecting_face`.
   *
   * @param challengeCount  Override the number of challenges (default: random 2-3).
   */
  startSession(challengeCount?: number): void {
    const count = challengeCount ?? randomInt(2, 3);
    this._challenges = pickRandomChallenges(count);
    this._currentIndex = 0;
    this._results = [];
    this._state = 'detecting_face';
    this._resetTrackers();
  }

  /**
   * Feed a face-detection frame into the engine.
   *
   * @returns A `LivenessResult` when the session is complete (pass **or** fail),
   *          or `null` while the session is still in progress.
   */
  processFace(face: FaceDetectionResult | null): LivenessResult | null {
    // Nothing to do when idle or already finished.
    if (
      this._state === 'idle' ||
      this._state === 'liveness_confirmed' ||
      this._state === 'liveness_failed'
    ) {
      return null;
    }

    // ── Face presence check ───────────────────────────────────────────
    if (!face) {
      // Lost the face — stay in detecting_face state.
      if (this._state !== 'detecting_face') {
        this._state = 'detecting_face';
      }
      return null;
    }

    // ── Transition: detecting_face → challenge_active ─────────────────
    if (this._state === 'detecting_face' || this._state === 'face_detected') {
      this._state = 'challenge_active';
      this._challengeStartedAt = Date.now();
      this._resetTrackers();
      return null;
    }

    // ── Transition: after a passed challenge → next or done ───────────
    if (this._state === 'challenge_passed') {
      this._currentIndex += 1;
      if (this._currentIndex >= this._challenges.length) {
        return this._finalise(true);
      }
      // Move to next challenge
      this._state = 'challenge_active';
      this._challengeStartedAt = Date.now();
      this._resetTrackers();
      return null;
    }

    // ── Active challenge processing ───────────────────────────────────
    if (this._state === 'challenge_active') {
      const config = this._challenges[this._currentIndex];
      const elapsed = Date.now() - this._challengeStartedAt;

      // Timeout check
      if (elapsed >= config.timeoutMs) {
        this._results.push({
          type: config.type,
          passed: false,
          confidence: 0,
          durationMs: elapsed,
        });
        this._state = 'challenge_failed';
        return this._finalise(false);
      }

      // Evaluate the current challenge
      const passed = this._evaluateChallenge(config, face);
      if (passed) {
        this._results.push({
          type: config.type,
          passed: true,
          confidence: this._computeConfidence(config, face),
          durationMs: elapsed,
        });
        this._state = 'challenge_passed';
      }
    }

    return null;
  }

  /**
   * Returns the current challenge configuration, or `null` if no session
   * is active.
   */
  getCurrentChallenge(): LivenessChallengeConfig | null {
    if (this._challenges.length === 0) return null;
    if (this._currentIndex >= this._challenges.length) return null;
    return this._challenges[this._currentIndex];
  }

  /** Returns the current liveness state. */
  getState(): LivenessState {
    return this._state;
  }

  /**
   * Returns the progress of the session as a value between 0 and 1.
   * Based on how many challenges have been completed.
   */
  getProgress(): number {
    if (this._challenges.length === 0) return 0;
    return this._currentIndex / this._challenges.length;
  }

  /** Returns the ordered list of challenges for this session. */
  getChallenges(): LivenessChallengeConfig[] {
    return [...this._challenges];
  }

  /** Returns the 0-based index of the current challenge. */
  getCurrentChallengeIndex(): number {
    return this._currentIndex;
  }

  /** Completely resets the engine to `idle`. */
  reset(): void {
    this._state = 'idle';
    this._challenges = [];
    this._currentIndex = 0;
    this._challengeStartedAt = 0;
    this._results = [];
    this._resetTrackers();
  }

  // ────────────────────────────────────────────────────────────────────────
  // Private helpers
  // ────────────────────────────────────────────────────────────────────────

  /**
   * Evaluate whether the current frame satisfies the active challenge.
   */
  private _evaluateChallenge(
    config: LivenessChallengeConfig,
    face: FaceDetectionResult,
  ): boolean {
    switch (config.type) {
      case 'blink':
        return this._evaluateBlink(config, face);
      case 'smile':
        return this._evaluateSmile(config, face);
      case 'turn_left':
        return this._evaluateTurnLeft(config, face);
      case 'turn_right':
        return this._evaluateTurnRight(config, face);
      default:
        return false;
    }
  }

  // ── Blink ──────────────────────────────────────────────────────────────

  /**
   * Blink detection works in two phases:
   * 1. Detect eyes closed (avg eyeOpenProbability < closedThreshold).
   * 2. Detect eyes re-opened (avg > openThreshold) within recoveryWindowMs.
   */
  private _evaluateBlink(
    config: LivenessChallengeConfig,
    face: FaceDetectionResult,
  ): boolean {
    const avgEyeOpen =
      (face.leftEyeOpenProbability + face.rightEyeOpenProbability) / 2;
    const { closedThreshold, openThreshold, recoveryWindowMs } =
      config.thresholds;
    const now = Date.now();

    if (avgEyeOpen < closedThreshold) {
      // Eyes are closed – record timestamp if not already.
      if (this._blinkTracker.closedAt === null) {
        this._blinkTracker.closedAt = now;
      }
    } else if (avgEyeOpen > openThreshold && this._blinkTracker.closedAt !== null) {
      // Eyes re-opened – check if within the recovery window.
      const delta = now - this._blinkTracker.closedAt;
      this._blinkTracker.closedAt = null; // reset
      if (delta <= recoveryWindowMs) {
        return true; // valid blink!
      }
    }

    return false;
  }

  // ── Smile ──────────────────────────────────────────────────────────────

  /**
   * Smile detection: smilingProbability must exceed the threshold for
   * `consecutiveFrames` frames in a row.
   */
  private _evaluateSmile(
    config: LivenessChallengeConfig,
    face: FaceDetectionResult,
  ): boolean {
    const { smilingThreshold, consecutiveFrames } = config.thresholds;

    if (face.smilingProbability > smilingThreshold) {
      this._consecutiveTracker.count += 1;
    } else {
      this._consecutiveTracker.count = 0;
    }

    return this._consecutiveTracker.count >= consecutiveFrames;
  }

  // ── Turn Left ──────────────────────────────────────────────────────────

  /**
   * Turn-left detection: yawAngle must be <= yawThreshold (negative) for
   * `consecutiveFrames` frames.
   */
  private _evaluateTurnLeft(
    config: LivenessChallengeConfig,
    face: FaceDetectionResult,
  ): boolean {
    const { yawThreshold, consecutiveFrames } = config.thresholds;

    if (face.yawAngle <= yawThreshold) {
      this._consecutiveTracker.count += 1;
    } else {
      this._consecutiveTracker.count = 0;
    }

    return this._consecutiveTracker.count >= consecutiveFrames;
  }

  // ── Turn Right ─────────────────────────────────────────────────────────

  /**
   * Turn-right detection: yawAngle must be >= yawThreshold (positive) for
   * `consecutiveFrames` frames.
   */
  private _evaluateTurnRight(
    config: LivenessChallengeConfig,
    face: FaceDetectionResult,
  ): boolean {
    const { yawThreshold, consecutiveFrames } = config.thresholds;

    if (face.yawAngle >= yawThreshold) {
      this._consecutiveTracker.count += 1;
    } else {
      this._consecutiveTracker.count = 0;
    }

    return this._consecutiveTracker.count >= consecutiveFrames;
  }

  // ── Confidence ─────────────────────────────────────────────────────────

  /**
   * Compute a 0-1 confidence score for the current challenge result.
   * Higher is better.
   */
  private _computeConfidence(
    config: LivenessChallengeConfig,
    face: FaceDetectionResult,
  ): number {
    switch (config.type) {
      case 'blink':
        // Confidence is based on how "open" the eyes are after the blink.
        return Math.min(
          1,
          (face.leftEyeOpenProbability + face.rightEyeOpenProbability) / 2,
        );
      case 'smile':
        return Math.min(1, face.smilingProbability);
      case 'turn_left':
        return Math.min(1, Math.abs(face.yawAngle) / 45);
      case 'turn_right':
        return Math.min(1, Math.abs(face.yawAngle) / 45);
      default:
        return 0;
    }
  }

  // ── Session finalisation ───────────────────────────────────────────────

  /**
   * Build the final `LivenessResult` and set the terminal state.
   */
  private _finalise(passed: boolean): LivenessResult {
    this._state = passed ? 'liveness_confirmed' : 'liveness_failed';

    const overallConfidence =
      this._results.length > 0
        ? this._results.reduce((sum, r) => sum + r.confidence, 0) /
          this._results.length
        : 0;

    return {
      passed,
      challenges: [...this._results],
      overallConfidence,
      timestamp: Date.now(),
    };
  }

  /** Reset per-challenge trackers between challenges. */
  private _resetTrackers(): void {
    this._blinkTracker = { closedAt: null };
    this._consecutiveTracker = { count: 0 };
  }
}

// ─── Utility functions ────────────────────────────────────────────────────────

/** Inclusive random integer between `min` and `max`. */
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Pick `count` unique random challenges from the available set.
 * Uses Fisher-Yates partial shuffle.
 */
function pickRandomChallenges(count: number): LivenessChallengeConfig[] {
  const all = Object.values(CHALLENGE_CONFIGS);
  const shuffled = [...all];

  // Fisher-Yates shuffle (partial — we only need `count` elements)
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, Math.min(count, shuffled.length));
}
