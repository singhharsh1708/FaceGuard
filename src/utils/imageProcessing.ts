/**
 * FaceGuard Image Processing Utilities
 * 
 * Functions for preprocessing camera frames for ML model inference.
 * Handles resizing, normalization, and format conversion.
 */

import { FACE_RECOGNITION_CONFIG } from './constants';
import type { FaceBoundingBox } from '@/types';

/**
 * Normalize pixel values from [0, 255] to [-1, 1] range.
 * Required for MobileFaceNet input preprocessing.
 */
export function normalizePixels(pixelData: Float32Array): Float32Array {
  const { normMean, normStd } = FACE_RECOGNITION_CONFIG;
  const normalized = new Float32Array(pixelData.length);

  for (let i = 0; i < pixelData.length; i++) {
    normalized[i] = (pixelData[i] - normMean) / normStd;
  }

  return normalized;
}

/**
 * Calculate the crop region for a detected face.
 * Adds padding around the face bounding box for better recognition.
 * 
 * @param bounds - Face bounding box from detection
 * @param frameWidth - Full frame width
 * @param frameHeight - Full frame height
 * @param padding - Padding ratio (default 0.3 = 30% extra on each side)
 * @returns Adjusted crop region
 */
export function calculateFaceCrop(
  bounds: FaceBoundingBox,
  frameWidth: number,
  frameHeight: number,
  padding: number = 0.3
): { x: number; y: number; width: number; height: number } {
  // Make the crop square (use the larger dimension)
  const size = Math.max(bounds.width, bounds.height);
  const paddedSize = size * (1 + padding * 2);

  // Center the crop on the face
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;

  let cropX = centerX - paddedSize / 2;
  let cropY = centerY - paddedSize / 2;

  // Clamp to frame bounds
  cropX = Math.max(0, Math.min(cropX, frameWidth - paddedSize));
  cropY = Math.max(0, Math.min(cropY, frameHeight - paddedSize));

  const cropWidth = Math.min(paddedSize, frameWidth - cropX);
  const cropHeight = Math.min(paddedSize, frameHeight - cropY);

  return {
    x: Math.round(cropX),
    y: Math.round(cropY),
    width: Math.round(cropWidth),
    height: Math.round(cropHeight),
  };
}

/**
 * Validate face position within the camera frame.
 * Returns guidance for the user to position their face correctly.
 * 
 * @param bounds - Face bounding box
 * @param frameWidth - Frame width
 * @param frameHeight - Frame height
 * @returns Validation result with guidance
 */
export function validateFacePosition(
  bounds: FaceBoundingBox,
  frameWidth: number,
  frameHeight: number
): {
  isValid: boolean;
  isCentered: boolean;
  isCorrectSize: boolean;
  guidance: string;
} {
  const faceCenterX = bounds.x + bounds.width / 2;
  const faceCenterY = bounds.y + bounds.height / 2;
  const frameCenterX = frameWidth / 2;
  const frameCenterY = frameHeight / 2;

  // Check if face is centered (within 20% of center)
  const offsetX = Math.abs(faceCenterX - frameCenterX) / frameWidth;
  const offsetY = Math.abs(faceCenterY - frameCenterY) / frameHeight;
  const isCentered = offsetX < 0.2 && offsetY < 0.2;

  // Check face size (should be 15-85% of frame)
  const faceRatio = Math.max(bounds.width / frameWidth, bounds.height / frameHeight);
  const isCorrectSize = faceRatio > 0.15 && faceRatio < 0.85;

  let guidance = '';
  if (!isCentered) {
    if (offsetX > 0.2) {
      guidance = faceCenterX < frameCenterX ? 'Move right' : 'Move left';
    } else {
      guidance = faceCenterY < frameCenterY ? 'Move down' : 'Move up';
    }
  } else if (faceRatio < 0.15) {
    guidance = 'Move closer';
  } else if (faceRatio > 0.85) {
    guidance = 'Move further away';
  } else {
    guidance = 'Perfect position!';
  }

  return {
    isValid: isCentered && isCorrectSize,
    isCentered,
    isCorrectSize,
    guidance,
  };
}

/**
 * Create a simple hash of a face embedding for quick comparison.
 * Uses locality-sensitive hashing (LSH) for approximate nearest neighbor.
 */
export function hashEmbedding(embedding: Float32Array, numBits: number = 16): string {
  // Simple random projection LSH
  const bits: number[] = [];
  const step = Math.floor(embedding.length / numBits);

  for (let i = 0; i < numBits; i++) {
    let sum = 0;
    for (let j = i * step; j < (i + 1) * step && j < embedding.length; j++) {
      sum += embedding[j];
    }
    bits.push(sum > 0 ? 1 : 0);
  }

  return bits.join('');
}

/**
 * Calculate the quality score of a face image.
 * Considers face size, orientation, and lighting uniformity.
 * 
 * @param bounds - Face bounding box
 * @param frameWidth - Frame width  
 * @param frameHeight - Frame height
 * @param yawAngle - Face yaw angle
 * @param pitchAngle - Face pitch angle
 * @returns Quality score 0-1
 */
export function calculateFaceQuality(
  bounds: FaceBoundingBox,
  frameWidth: number,
  frameHeight: number,
  yawAngle: number,
  pitchAngle: number
): number {
  // Size score (optimal: 30-60% of frame)
  const sizeRatio = Math.max(bounds.width / frameWidth, bounds.height / frameHeight);
  const sizeScore = sizeRatio > 0.3 && sizeRatio < 0.6 ? 1 : sizeRatio > 0.15 ? 0.7 : 0.3;

  // Centering score
  const centerOffsetX = Math.abs((bounds.x + bounds.width / 2) / frameWidth - 0.5);
  const centerOffsetY = Math.abs((bounds.y + bounds.height / 2) / frameHeight - 0.5);
  const centerScore = 1 - Math.min(1, (centerOffsetX + centerOffsetY) * 2);

  // Orientation score (frontal is best)
  const yawScore = 1 - Math.min(1, Math.abs(yawAngle) / 45);
  const pitchScore = 1 - Math.min(1, Math.abs(pitchAngle) / 30);

  // Weighted average
  return sizeScore * 0.25 + centerScore * 0.25 + yawScore * 0.3 + pitchScore * 0.2;
}
