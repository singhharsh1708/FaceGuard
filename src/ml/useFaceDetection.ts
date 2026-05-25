/**
 * FaceGuard — useFaceDetection hook  (VisionCamera v5 / face-detector v2)
 *
 * In v5 the frame-processor pattern is replaced by the `Camera` component
 * from `react-native-vision-camera-face-detector`, which calls
 * `onFacesDetected(faces)` directly on the JS thread.
 *
 * Usage:
 * ```tsx
 * import { Camera } from 'react-native-vision-camera-face-detector';
 *
 * const { face, isFaceValid, guidance, handleFaces } = useFaceDetection();
 *
 * <Camera
 *   isActive
 *   cameraFacing="front"
 *   runClassifications
 *   runLandmarks
 *   trackingEnabled
 *   onFacesDetected={(faces) => handleFaces(faces)}
 *   onError={console.error}
 * />
 * ```
 */

import { useCallback, useState } from 'react';
import { Dimensions } from 'react-native';
import type { Face } from 'react-native-vision-camera-face-detector';
import type { FaceBoundingBox, FaceDetectionResult, FaceLandmarks } from '../types';

// ─── Constants ──────────────────────────────────────────────────────────────

const MIN_FACE_RATIO = 0.1;
const MAX_FACE_RATIO = 0.75;
const CENTER_TOLERANCE = 0.25;

// ─── Hook result ─────────────────────────────────────────────────────────────

export interface FaceDetectionHookResult {
  face: FaceDetectionResult | null;
  isFaceValid: boolean;
  guidance: string | null;
  /**
   * Pass the `faces` array received from `onFacesDetected`.
   * Optionally pass frame dimensions for accurate position checks;
   * defaults to screen size.
   */
  handleFaces: (faces: Face[], frameWidth?: number, frameHeight?: number) => void;
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useFaceDetection(): FaceDetectionHookResult {
  const [face, setFace] = useState<FaceDetectionResult | null>(null);
  const [isFaceValid, setIsFaceValid] = useState(false);
  const [guidance, setGuidance] = useState<string | null>(null);

  const handleFaces = useCallback(
    (faces: Face[], frameWidth?: number, frameHeight?: number) => {
      const { width: screenW, height: screenH } = Dimensions.get('window');
      const fw = frameWidth ?? screenW;
      const fh = frameHeight ?? screenH;

      if (!faces || faces.length === 0) {
        setFace(null);
        setIsFaceValid(false);
        setGuidance('Position your face in the frame');
        return;
      }

      const rawFace = faces[0];
      const mapped = mapToFaceDetectionResult(rawFace);
      const validation = validateFacePosition(mapped.bounds, fw, fh);

      setFace(mapped);
      setIsFaceValid(validation.valid);
      setGuidance(validation.message);
    },
    [],
  );

  return { face, isFaceValid, guidance, handleFaces };
}

// ─── Mapping ─────────────────────────────────────────────────────────────────

function mapToFaceDetectionResult(raw: Face): FaceDetectionResult {
  const bounds: FaceBoundingBox = {
    x: raw.bounds.x,
    y: raw.bounds.y,
    width: raw.bounds.width,
    height: raw.bounds.height,
  };

  const lm = raw.landmarks;
  const landmarks: FaceLandmarks = {
    leftEye:    lm?.LEFT_EYE    ?? { x: 0, y: 0 },
    rightEye:   lm?.RIGHT_EYE   ?? { x: 0, y: 0 },
    nose:       lm?.NOSE_BASE   ?? { x: 0, y: 0 },
    leftMouth:  lm?.MOUTH_LEFT  ?? { x: 0, y: 0 },
    rightMouth: lm?.MOUTH_RIGHT ?? { x: 0, y: 0 },
    leftEar:    lm?.LEFT_EAR,
    rightEar:   lm?.RIGHT_EAR,
  };

  return {
    bounds,
    landmarks,
    smilingProbability:      raw.smilingProbability      ?? 0,
    leftEyeOpenProbability:  raw.leftEyeOpenProbability  ?? 0,
    rightEyeOpenProbability: raw.rightEyeOpenProbability ?? 0,
    rollAngle:  raw.rollAngle,
    yawAngle:   raw.yawAngle,
    pitchAngle: raw.pitchAngle,
  };
}

// ─── Validation ──────────────────────────────────────────────────────────────

interface ValidationResult {
  valid: boolean;
  message: string | null;
}

function validateFacePosition(
  bounds: FaceBoundingBox,
  frameWidth: number,
  frameHeight: number,
): ValidationResult {
  const ratio = (bounds.width * bounds.height) / (frameWidth * frameHeight);

  if (ratio < MIN_FACE_RATIO) return { valid: false, message: 'Move closer to the camera' };
  if (ratio > MAX_FACE_RATIO) return { valid: false, message: 'Move further from the camera' };

  const faceCx = bounds.x + bounds.width / 2;
  const faceCy = bounds.y + bounds.height / 2;
  const dx = Math.abs(faceCx - frameWidth / 2) / frameWidth;
  const dy = Math.abs(faceCy - frameHeight / 2) / frameHeight;

  if (dx > CENTER_TOLERANCE) {
    return { valid: false, message: faceCx < frameWidth / 2 ? 'Move right' : 'Move left' };
  }
  if (dy > CENTER_TOLERANCE) {
    return { valid: false, message: faceCy < frameHeight / 2 ? 'Move down' : 'Move up' };
  }

  return { valid: true, message: null };
}
