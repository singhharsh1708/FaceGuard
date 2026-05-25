/**
 * Platform notes:
 *   iOS  — camera pixel buffer is always BGRA; hasPixelBuffer == true.
 *   Android — CameraX may return JPEG without a raw pixel buffer;
 *             returns null in that case and the caller falls back to demo mode.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';
import type { Photo } from 'react-native-vision-camera';
import type { FaceBoundingBox, FaceEmbedding } from '../types';

const INPUT_SIZE = 112;  // MobileFaceNet 112×112 RGB
const CHANNELS   = 3;
const INPUT_LEN  = INPUT_SIZE * INPUT_SIZE * CHANNELS;
const EMBED_DIM  = 192;  // 192-D embeddings
const BYTES_BGRA = 4;

// Metro bundles this binary into the app at build time — no network needed at runtime.
const MODEL_ASSET = require('../../assets/models/mobilefacenet.tflite');

export interface FaceRecognitionHookResult {
  generateEmbeddingFromPhoto: (
    photo: Photo,
    bounds?: FaceBoundingBox,
  ) => Promise<FaceEmbedding | null>;
  compareEmbeddings: (a: FaceEmbedding, b: FaceEmbedding) => number;
  isModelLoaded: boolean;
  loadError: string | null;
}

export function useFaceRecognition(): FaceRecognitionHookResult {
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [loadError, setLoadError]         = useState<string | null>(null);

  const tflite   = useTensorflowModel(MODEL_ASSET, []);
  const modelRef = useRef<TensorflowModel | null>(null);

  useEffect(() => {
    if (tflite.state === 'loaded' && tflite.model) {
      modelRef.current = tflite.model;
      setIsModelLoaded(true);
      setLoadError(null);
    } else if (tflite.state === 'error') {
      setLoadError(tflite.error?.message ?? 'Failed to load MobileFaceNet model');
      setIsModelLoaded(false);
    }
  }, [tflite]);

  const generateEmbeddingFromPhoto = useCallback(
    async (photo: Photo, bounds?: FaceBoundingBox): Promise<FaceEmbedding | null> => {
      const model = modelRef.current;
      if (!model) return null;

      if (!photo.hasPixelBuffer) {
        console.warn('[FaceRecognition] No raw pixel buffer — cannot run inference on this platform/format.');
        return null;
      }

      try {
        const pixelBuffer        = photo.getPixelBuffer();
        const pixels             = new Uint8Array(pixelBuffer);
        const { width, height }  = photo;

        const cropX = bounds ? Math.max(0, Math.floor(bounds.x))                  : Math.floor(width * 0.2);
        const cropY = bounds ? Math.max(0, Math.floor(bounds.y))                  : Math.floor(height * 0.1);
        const cropW = bounds ? Math.min(Math.ceil(bounds.width),  width  - cropX) : Math.floor(width * 0.6);
        const cropH = bounds ? Math.min(Math.ceil(bounds.height), height - cropY) : Math.floor(height * 0.8);

        const inputBuffer = new Float32Array(INPUT_LEN);

        for (let y = 0; y < INPUT_SIZE; y++) {
          for (let x = 0; x < INPUT_SIZE; x++) {
            const srcX = Math.min(Math.floor((x / INPUT_SIZE) * cropW) + cropX, width - 1);
            const srcY = Math.min(Math.floor((y / INPUT_SIZE) * cropH) + cropY, height - 1);

            const pxOffset = (srcY * width + srcX) * BYTES_BGRA;
            const b = pixels[pxOffset]     ?? 0;
            const g = pixels[pxOffset + 1] ?? 0;
            const r = pixels[pxOffset + 2] ?? 0;

            const outOffset = (y * INPUT_SIZE + x) * CHANNELS;
            inputBuffer[outOffset]     = r / 127.5 - 1.0;
            inputBuffer[outOffset + 1] = g / 127.5 - 1.0;
            inputBuffer[outOffset + 2] = b / 127.5 - 1.0;
          }
        }

        const outputs = model.runSync([inputBuffer.buffer]);
        if (!outputs || outputs.length === 0) return null;

        const raw       = new Float32Array(outputs[0]);
        const embedding = new Float32Array(EMBED_DIM);
        for (let i = 0; i < EMBED_DIM; i++) embedding[i] = raw[i] ?? 0;

        return l2Normalise(embedding);
      } catch (err) {
        console.warn('[FaceRecognition] Inference error:', err);
        return null;
      }
    },
    [],
  );

  const compareEmbeddings = useCallback(
    (a: FaceEmbedding, b: FaceEmbedding): number => cosineSimilarity(a, b),
    [],
  );

  return { generateEmbeddingFromPhoto, compareEmbeddings, isModelLoaded, loadError };
}

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) {
    throw new Error(`Embedding length mismatch: ${a.length} vs ${b.length}`);
  }
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot   += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function l2Normalise(vec: Float32Array): Float32Array {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < vec.length; i++) vec[i] /= norm;
  }
  return vec;
}
