/**
 * Liveness detection state machine.
 * Randomly selects 2-3 challenges per session, each with a 5-second timeout.
 *
 * Thresholds:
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

const DEFAULT_TIMEOUT_MS          = 5_000;
const BLINK_RECOVERY_WINDOW_MS    = 500;
const CONSECUTIVE_FRAME_THRESHOLD = 3;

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
      closedThreshold: 0.3,
      openThreshold: 0.7,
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
      smilingThreshold: 0.7,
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
      yawThreshold: 25,
      consecutiveFrames: CONSECUTIVE_FRAME_THRESHOLD,
    },
  },
};

interface BlinkTracker {
  closedAt: number | null;
}

interface ConsecutiveTracker {
  count: number;
}

export class LivenessEngine {
  private _state: LivenessState = 'idle';
  private _challenges: LivenessChallengeConfig[] = [];
  private _currentIndex = 0;
  private _challengeStartedAt = 0;

  private _blinkTracker: BlinkTracker = { closedAt: null };
  private _consecutiveTracker: ConsecutiveTracker = { count: 0 };

  private _results: LivenessResult['challenges'] = [];

  /**
   * Start a new session. Randomly selects 2-3 challenges.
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
   * @returns A `LivenessResult` when the session completes, or `null` while in progress.
   */
  processFace(face: FaceDetectionResult | null): LivenessResult | null {
    if (
      this._state === 'idle' ||
      this._state === 'liveness_confirmed' ||
      this._state === 'liveness_failed'
    ) {
      return null;
    }

    if (!face) {
      if (this._state !== 'detecting_face') this._state = 'detecting_face';
      return null;
    }

    if (this._state === 'detecting_face' || this._state === 'face_detected') {
      this._state = 'challenge_active';
      this._challengeStartedAt = Date.now();
      this._resetTrackers();
      return null;
    }

    if (this._state === 'challenge_passed') {
      this._currentIndex += 1;
      if (this._currentIndex >= this._challenges.length) {
        return this._finalise(true);
      }
      this._state = 'challenge_active';
      this._challengeStartedAt = Date.now();
      this._resetTrackers();
      return null;
    }

    if (this._state === 'challenge_active') {
      const config  = this._challenges[this._currentIndex];
      const elapsed = Date.now() - this._challengeStartedAt;

      if (elapsed >= config.timeoutMs) {
        this._results.push({ type: config.type, passed: false, confidence: 0, durationMs: elapsed });
        this._state = 'challenge_failed';
        return this._finalise(false);
      }

      if (this._evaluateChallenge(config, face)) {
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

  getCurrentChallenge(): LivenessChallengeConfig | null {
    if (this._challenges.length === 0) return null;
    if (this._currentIndex >= this._challenges.length) return null;
    return this._challenges[this._currentIndex];
  }

  getState(): LivenessState {
    return this._state;
  }

  getProgress(): number {
    if (this._challenges.length === 0) return 0;
    return this._currentIndex / this._challenges.length;
  }

  getChallenges(): LivenessChallengeConfig[] {
    return [...this._challenges];
  }

  getCurrentChallengeIndex(): number {
    return this._currentIndex;
  }

  reset(): void {
    this._state = 'idle';
    this._challenges = [];
    this._currentIndex = 0;
    this._challengeStartedAt = 0;
    this._results = [];
    this._resetTrackers();
  }

  private _evaluateChallenge(config: LivenessChallengeConfig, face: FaceDetectionResult): boolean {
    switch (config.type) {
      case 'blink':      return this._evaluateBlink(config, face);
      case 'smile':      return this._evaluateSmile(config, face);
      case 'turn_left':  return this._evaluateTurnLeft(config, face);
      case 'turn_right': return this._evaluateTurnRight(config, face);
      default:           return false;
    }
  }

  // Blink detection: eyes must close (< closedThreshold) then reopen (> openThreshold)
  // within recoveryWindowMs — prevents a slow eyes-closed from counting.
  private _evaluateBlink(config: LivenessChallengeConfig, face: FaceDetectionResult): boolean {
    const avgEyeOpen = (face.leftEyeOpenProbability + face.rightEyeOpenProbability) / 2;
    const { closedThreshold, openThreshold, recoveryWindowMs } = config.thresholds;
    const now = Date.now();

    if (avgEyeOpen < closedThreshold) {
      if (this._blinkTracker.closedAt === null) this._blinkTracker.closedAt = now;
    } else if (avgEyeOpen > openThreshold && this._blinkTracker.closedAt !== null) {
      const delta = now - this._blinkTracker.closedAt;
      this._blinkTracker.closedAt = null;
      if (delta <= recoveryWindowMs) return true;
    }

    return false;
  }

  private _evaluateSmile(config: LivenessChallengeConfig, face: FaceDetectionResult): boolean {
    const { smilingThreshold, consecutiveFrames } = config.thresholds;
    if (face.smilingProbability > smilingThreshold) {
      this._consecutiveTracker.count += 1;
    } else {
      this._consecutiveTracker.count = 0;
    }
    return this._consecutiveTracker.count >= consecutiveFrames;
  }

  private _evaluateTurnLeft(config: LivenessChallengeConfig, face: FaceDetectionResult): boolean {
    const { yawThreshold, consecutiveFrames } = config.thresholds;
    if (face.yawAngle <= yawThreshold) {
      this._consecutiveTracker.count += 1;
    } else {
      this._consecutiveTracker.count = 0;
    }
    return this._consecutiveTracker.count >= consecutiveFrames;
  }

  private _evaluateTurnRight(config: LivenessChallengeConfig, face: FaceDetectionResult): boolean {
    const { yawThreshold, consecutiveFrames } = config.thresholds;
    if (face.yawAngle >= yawThreshold) {
      this._consecutiveTracker.count += 1;
    } else {
      this._consecutiveTracker.count = 0;
    }
    return this._consecutiveTracker.count >= consecutiveFrames;
  }

  private _computeConfidence(config: LivenessChallengeConfig, face: FaceDetectionResult): number {
    switch (config.type) {
      case 'blink':
        return Math.min(1, (face.leftEyeOpenProbability + face.rightEyeOpenProbability) / 2);
      case 'smile':
        return Math.min(1, face.smilingProbability);
      case 'turn_left':
      case 'turn_right':
        return Math.min(1, Math.abs(face.yawAngle) / 45);
      default:
        return 0;
    }
  }

  private _finalise(passed: boolean): LivenessResult {
    this._state = passed ? 'liveness_confirmed' : 'liveness_failed';
    const overallConfidence =
      this._results.length > 0
        ? this._results.reduce((sum, r) => sum + r.confidence, 0) / this._results.length
        : 0;
    return { passed, challenges: [...this._results], overallConfidence, timestamp: Date.now() };
  }

  private _resetTrackers(): void {
    this._blinkTracker       = { closedAt: null };
    this._consecutiveTracker = { count: 0 };
  }
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Fisher-Yates partial shuffle — only shuffles until we have `count` elements.
function pickRandomChallenges(count: number): LivenessChallengeConfig[] {
  const all      = Object.values(CHALLENGE_CONFIGS);
  const shuffled = [...all];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, Math.min(count, shuffled.length));
}
