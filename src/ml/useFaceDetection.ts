/**
 * FaceGuard — useFaceDetection hook
 *
 * Wraps `react-native-vision-camera-face-detector` and maps results to
 * the app's `FaceDetectionResult` type.  Processing is throttled to
 * ~10 FPS to save battery and keep the UI responsive.
 *
 * Also exposes a helper that validates whether the detected face is
 * centred in the frame and occupies a reasonable portion of it.
 */

import { useCallback, useRef, useState } from 'react';
import { Dimensions } from 'react-native';
import {
  useFaceDetector,
  type FaceDetectorOptions,
  type Face,
} from 'react-native-vision-camera-face-detector';
import type { Frame } from 'react-native-vision-camera';
import type { FaceBoundingBox, FaceDetectionResult, FaceLandmarks } from '../types';

// ─── Constants ──────────────────────────────────────────────────────────────

/** Target processing rate. 100 ms ≈ 10 FPS. */
const THROTTLE_INTERVAL_MS = 100;

/** The face bounding-box must occupy at least this fraction of the frame. */
const MIN_FACE_RATIO = 0.1;

/** The face bounding-box must not exceed this fraction of the frame. */
const MAX_FACE_RATIO = 0.75;

/**
 * Maximum distance (as a fraction of frame dimension) the face centre
 * can be from the frame centre to still be considered "centred".
 */
const CENTER_TOLERANCE = 0.25;

// ─── Face-detector options ──────────────────────────────────────────────────

const DETECTION_OPTIONS: FaceDetectorOptions = {
  performanceMode: 'fast',
  runLandmarks: true,
  runClassifications: true,
  runContours: false,
  minFaceSize: 0.15,
  trackingEnabled: true,
};

// ─── Hook ───────────────────────────────────────────────────────────────────

export interface FaceDetectionHookResult {
  /** The latest detected face mapped to our internal type, or `null`. */
  face: FaceDetectionResult | null;

  /** Whether the face passes position-validation (centred & proper size). */
  isFaceValid: boolean;

  /** Human-readable guidance when the face is not valid. */
  guidance: string | null;

  /**
   * Call this inside a VisionCamera frame-processor.
   * It is already throttled to ~10 FPS.
   */
  processFrame: (frame: Frame) => void;
}

/**
 * Hook that provides real-time face-detection results from the camera.
 *
 * @example
 * ```tsx
 * const { face, isFaceValid, guidance, processFrame } = useFaceDetection();
 *
 * const frameProcessor = useFrameProcessor((frame) => {
 *   'worklet';
 *   processFrame(frame);
 * }, [processFrame]);
 * ```
 */
export function useFaceDetection(): FaceDetectionHookResult {
  const [face, setFace] = useState<FaceDetectionResult | null>(null);
  const [isFaceValid, setIsFaceValid] = useState(false);
  const [guidance, setGuidance] = useState<string | null>(null);

  const lastProcessedAt = useRef(0);

  // The underlying ML Kit face-detector from the community plugin
  const { detectFaces } = useFaceDetector(DETECTION_OPTIONS);

  /**
   * Process a single camera frame.
   * Throttled so we only run detection ~10 times per second.
   */
  const processFrame = useCallback(
    (frame: Frame) => {
      const now = Date.now();
      if (now - lastProcessedAt.current < THROTTLE_INTERVAL_MS) {
        return; // skip — too soon
      }
      lastProcessedAt.current = now;

      try {
        const faces: Face[] = detectFaces(frame);

        if (!faces || faces.length === 0) {
          setFace(null);
          setIsFaceValid(false);
          setGuidance('Position your face in the frame');
          return;
        }

        // Use the first (most prominent) face
        const rawFace = faces[0];
        const mapped = mapToFaceDetectionResult(rawFace);
        const { width: frameW, height: frameH } = frame;

        // Validate position / size
        const validation = validateFacePosition(mapped.bounds, frameW, frameH);
        setFace(mapped);
        setIsFaceValid(validation.valid);
        setGuidance(validation.message);
      } catch {
        // Detection can fail transiently; swallow and wait for next frame.
        setFace(null);
        setIsFaceValid(false);
        setGuidance('Detection error — hold steady');
      }
    },
    [detectFaces],
  );

  return { face, isFaceValid, guidance, processFrame };
}

// ─── Mapping helpers ────────────────────────────────────────────────────────

/**
 * Map the raw ML Kit `Face` object to our app-internal `FaceDetectionResult`.
 */
function mapToFaceDetectionResult(raw: Face): FaceDetectionResult {
  const bounds: FaceBoundingBox = {
    x: raw.bounds.x,
    y: raw.bounds.y,
    width: raw.bounds.width,
    height: raw.bounds.height,
  };

  // ML Kit provides landmarks as an array or named properties depending
  // on the plugin version — we normalise defensively.
  const landmarks: FaceLandmarks = {
    leftEye: getLandmarkPoint(raw, 'LEFT_EYE'),
    rightEye: getLandmarkPoint(raw, 'RIGHT_EYE'),
    nose: getLandmarkPoint(raw, 'NOSE_BASE'),
    leftMouth: getLandmarkPoint(raw, 'MOUTH_LEFT'),
    rightMouth: getLandmarkPoint(raw, 'MOUTH_RIGHT'),
    leftEar: getLandmarkPointOptional(raw, 'LEFT_EAR'),
    rightEar: getLandmarkPointOptional(raw, 'RIGHT_EAR'),
  };

  return {
    bounds,
    landmarks,
    smilingProbability: raw.smilingProbability ?? 0,
    leftEyeOpenProbability: raw.leftEyeOpenProbability ?? 0,
    rightEyeOpenProbability: raw.rightEyeOpenProbability ?? 0,
    rollAngle: raw.rollAngle ?? 0,
    yawAngle: raw.yawAngle ?? 0,
    pitchAngle: raw.pitchAngle ?? 0,
  };
}

/**
 * Safely extract a required landmark point from the raw face.
 * Falls back to `{ x: 0, y: 0 }` if missing.
 */
function getLandmarkPoint(
  face: Face,
  name: string,
): { x: number; y: number } {
  const lm = (face as any).landmarks?.[name] ?? (face as any)[name];
  if (lm && typeof lm.x === 'number' && typeof lm.y === 'number') {
    return { x: lm.x, y: lm.y };
  }
  return { x: 0, y: 0 };
}

/**
 * Same as `getLandmarkPoint` but returns `undefined` when the landmark
 * is not available, matching the optional fields in `FaceLandmarks`.
 */
function getLandmarkPointOptional(
  face: Face,
  name: string,
): { x: number; y: number } | undefined {
  const lm = (face as any).landmarks?.[name] ?? (face as any)[name];
  if (lm && typeof lm.x === 'number' && typeof lm.y === 'number') {
    return { x: lm.x, y: lm.y };
  }
  return undefined;
}

// ─── Face-position validation ───────────────────────────────────────────────

interface ValidationResult {
  valid: boolean;
  message: string | null;
}

/**
 * Check that the face bounding-box is roughly centred in the frame and
 * occupies a reasonable proportion of it.
 */
function validateFacePosition(
  bounds: FaceBoundingBox,
  frameWidth: number,
  frameHeight: number,
): ValidationResult {
  const faceArea = bounds.width * bounds.height;
  const frameArea = frameWidth * frameHeight;
  const ratio = faceArea / frameArea;

  // ── Size checks ────────────────────────────────────────────────────
  if (ratio < MIN_FACE_RATIO) {
    return { valid: false, message: 'Move closer to the camera' };
  }
  if (ratio > MAX_FACE_RATIO) {
    return { valid: false, message: 'Move further from the camera' };
  }

  // ── Centre checks ─────────────────────────────────────────────────
  const faceCenterX = bounds.x + bounds.width / 2;
  const faceCenterY = bounds.y + bounds.height / 2;
  const frameCenterX = frameWidth / 2;
  const frameCenterY = frameHeight / 2;

  const dx = Math.abs(faceCenterX - frameCenterX) / frameWidth;
  const dy = Math.abs(faceCenterY - frameCenterY) / frameHeight;

  if (dx > CENTER_TOLERANCE) {
    return {
      valid: false,
      message: faceCenterX < frameCenterX ? 'Move right' : 'Move left',
    };
  }
  if (dy > CENTER_TOLERANCE) {
    return {
      valid: false,
      message: faceCenterY < frameCenterY ? 'Move down' : 'Move up',
    };
  }

  return { valid: true, message: null };
}
