/**
 * FaceGuard — useFaceRecognition hook
 *
 * Loads the MobileFaceNet TFLite model and provides:
 *  • `generateEmbedding(frame)` — produces a 128-D Float32Array from a camera frame
 *  • `compareEmbeddings(a, b)` — cosine-similarity between two embeddings
 *  • `isModelLoaded` — readiness flag
 *
 * Frame pre-processing (resize → normalise) is performed via the
 * `vision-camera-resize-plugin` so it stays on the native side and
 * avoids marshalling full-resolution bitmaps through the JS bridge.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';
import { useResizePlugin } from 'vision-camera-resize-plugin';
import type { Frame } from 'react-native-vision-camera';
import type { FaceEmbedding } from '../types';

// ─── Constants ──────────────────────────────────────────────────────────────

/** MobileFaceNet expects a 112 × 112 RGB input. */
const INPUT_SIZE = 112;

/** Number of colour channels. */
const CHANNELS = 3;

/** Total elements in the flattened input tensor. */
const INPUT_LENGTH = INPUT_SIZE * INPUT_SIZE * CHANNELS;

/** Embedding dimensionality output by MobileFaceNet. */
const EMBEDDING_DIM = 128;

/**
 * Path to the bundled TFLite model asset.
 * The file should live at `assets/models/mobilefacenet.tflite` and be
 * referenced via `require()` so Metro bundles it.
 */
const MODEL_ASSET = require('../../assets/models/mobilefacenet.tflite');

// ─── Hook result type ───────────────────────────────────────────────────────

export interface FaceRecognitionHookResult {
  /**
   * Generate a 128-D face embedding from a camera frame.
   *
   * @param frame  The current `Frame` from VisionCamera.
   * @returns A `Float32Array` of length 128, or `null` if the model is
   *          not yet loaded or inference fails.
   */
  generateEmbedding: (frame: Frame) => FaceEmbedding | null;

  /**
   * Compute the cosine similarity between two embeddings.
   *
   * @returns A value in [-1, 1] where 1 means identical.
   */
  compareEmbeddings: (a: FaceEmbedding, b: FaceEmbedding) => number;

  /** `true` once the TFLite model has been loaded and is ready. */
  isModelLoaded: boolean;

  /** If the model failed to load, the error is surfaced here. */
  loadError: string | null;
}

// ─── Hook ───────────────────────────────────────────────────────────────────

/**
 * Hook that manages the MobileFaceNet lifecycle and exposes embedding
 * generation helpers.
 *
 * @example
 * ```tsx
 * const { generateEmbedding, compareEmbeddings, isModelLoaded } =
 *   useFaceRecognition();
 *
 * // Inside a frame-processor worklet:
 * const embedding = generateEmbedding(frame);
 * if (embedding) {
 *   const similarity = compareEmbeddings(embedding, storedEmbedding);
 * }
 * ```
 */
export function useFaceRecognition(): FaceRecognitionHookResult {
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // ── Load model via react-native-fast-tflite ────────────────────────
  const model = useTensorflowModel(MODEL_ASSET, []);
  const modelRef = useRef<TensorflowModel | null>(null);

  useEffect(() => {
    if (model.state === 'loaded' && model.model) {
      modelRef.current = model.model;
      setIsModelLoaded(true);
      setLoadError(null);
    } else if (model.state === 'error') {
      setLoadError(
        model.error?.message ?? 'Failed to load MobileFaceNet model',
      );
      setIsModelLoaded(false);
    }
  }, [model]);

  // ── Resize plugin ──────────────────────────────────────────────────
  const { resize } = useResizePlugin();

  // ── Generate embedding ─────────────────────────────────────────────

  const generateEmbedding = useCallback(
    (frame: Frame): FaceEmbedding | null => {
      const tflite = modelRef.current;
      if (!tflite) return null;

      try {
        // 1. Resize the camera frame to 112×112 using the native plugin.
        //    Output format is 'rgb' — a flat Uint8Array of [R,G,B, R,G,B, …].
        const resized = resize(frame, {
          scale: {
            width: INPUT_SIZE,
            height: INPUT_SIZE,
          },
          pixelFormat: 'rgb',
          dataType: 'uint8',
        });

        // 2. Normalise pixel values from [0, 255] → [-1, 1].
        const inputBuffer = new Float32Array(INPUT_LENGTH);
        for (let i = 0; i < INPUT_LENGTH; i++) {
          inputBuffer[i] = (resized[i] / 127.5) - 1.0;
        }

        // 3. Run inference.
        const outputs = tflite.runSync([inputBuffer.buffer]);

        // 4. Extract the 128-D embedding from the first output tensor.
        if (!outputs || outputs.length === 0) return null;
        const raw = new Float32Array(outputs[0]);

        // Ensure we return a Float32Array of the expected length.
        const embedding = new Float32Array(EMBEDDING_DIM);
        for (let i = 0; i < EMBEDDING_DIM; i++) {
          embedding[i] = raw[i] ?? 0;
        }

        // 5. L2-normalise the embedding so cosine-similarity reduces to
        //    a simple dot product later.
        return l2Normalise(embedding);
      } catch (err) {
        console.warn('[FaceRecognition] Inference failed:', err);
        return null;
      }
    },
    [resize],
  );

  // ── Compare embeddings ─────────────────────────────────────────────

  const compareEmbeddings = useCallback(
    (a: FaceEmbedding, b: FaceEmbedding): number => {
      return cosineSimilarity(a, b);
    },
    [],
  );

  return { generateEmbedding, compareEmbeddings, isModelLoaded, loadError };
}

// ─── Math helpers ───────────────────────────────────────────────────────────

/**
 * Cosine similarity between two Float32Arrays.
 *
 * @returns Value in [-1, 1] where 1 = identical direction.
 */
function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) {
    throw new Error(
      `Embedding length mismatch: ${a.length} vs ${b.length}`,
    );
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * In-place L2 normalisation of a Float32Array.
 *
 * @returns The same array, normalised so its L2-norm equals 1.
 */
function l2Normalise(vec: Float32Array): Float32Array {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) {
    norm += vec[i] * vec[i];
  }
  norm = Math.sqrt(norm);

  if (norm > 0) {
    for (let i = 0; i < vec.length; i++) {
      vec[i] /= norm;
    }
  }

  return vec;
}
