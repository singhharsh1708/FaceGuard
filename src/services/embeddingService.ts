/**
 * FaceGuard — Embedding Service
 *
 * Pure-function utilities for face-embedding operations:
 *  • Cosine similarity
 *  • L2 normalisation
 *  • Best-match search against a stored gallery
 *  • Base64 serialisation / deserialisation for persistent storage
 *
 * All functions are **synchronous** and work with `Float32Array`.
 */

// ─── Cosine Similarity ─────────────────────────────────────────────────────

/**
 * Compute the cosine similarity between two embeddings.
 *
 * @param a  First embedding vector (Float32Array).
 * @param b  Second embedding vector (Float32Array).
 * @returns  A scalar in the range [-1, 1] where 1 means the vectors
 *           point in exactly the same direction (identical face).
 * @throws   If the two arrays have different lengths.
 *
 * @example
 * ```ts
 * const sim = cosineSimilarity(embeddingA, embeddingB);
 * if (sim > 0.6) console.log('Match!');
 * ```
 */
export function cosineSimilarity(
  a: Float32Array,
  b: Float32Array,
): number {
  if (a.length !== b.length) {
    throw new Error(
      `[embeddingService] Length mismatch: a.length=${a.length}, b.length=${b.length}`,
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

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return dot / denominator;
}

// ─── Normalisation ──────────────────────────────────────────────────────────

/**
 * L2-normalise an embedding so that its Euclidean norm equals 1.
 *
 * A **new** Float32Array is returned — the original is not mutated.
 *
 * @param embedding  Raw embedding vector.
 * @returns          A unit-length copy of the vector.
 *
 * @example
 * ```ts
 * const normed = normalizeEmbedding(rawEmbedding);
 * ```
 */
export function normalizeEmbedding(
  embedding: Float32Array,
): Float32Array {
  let squaredSum = 0;
  for (let i = 0; i < embedding.length; i++) {
    squaredSum += embedding[i] * embedding[i];
  }

  const norm = Math.sqrt(squaredSum);
  const result = new Float32Array(embedding.length);

  if (norm > 0) {
    for (let i = 0; i < embedding.length; i++) {
      result[i] = embedding[i] / norm;
    }
  } else {
    // Zero vector — return as-is (copy).
    result.set(embedding);
  }

  return result;
}

// ─── Best-match search ──────────────────────────────────────────────────────

/** Result of a gallery search. */
export interface MatchResult {
  /** 0-based index of the best-matching embedding in the gallery. */
  index: number;
  /** Cosine similarity score of the best match. */
  similarity: number;
}

/**
 * Find the stored embedding that is closest to `query` by cosine
 * similarity, **if** it exceeds the given `threshold`.
 *
 * @param query      The query embedding to match.
 * @param stored     Array of gallery embeddings to search against.
 * @param threshold  Minimum cosine similarity to consider a match
 *                   (e.g. 0.6).
 * @returns          The index and similarity of the best match, or
 *                   `null` if no embedding exceeds the threshold.
 *
 * @example
 * ```ts
 * const match = findBestMatch(queryEmb, galleryEmbs, 0.6);
 * if (match) {
 *   console.log(`Matched user #${match.index} with ${match.similarity}`);
 * }
 * ```
 */
export function findBestMatch(
  query: Float32Array,
  stored: Float32Array[],
  threshold: number,
): MatchResult | null {
  if (stored.length === 0) return null;

  let bestIndex = -1;
  let bestSimilarity = -Infinity;

  for (let i = 0; i < stored.length; i++) {
    const sim = cosineSimilarity(query, stored[i]);
    if (sim > bestSimilarity) {
      bestSimilarity = sim;
      bestIndex = i;
    }
  }

  if (bestSimilarity >= threshold && bestIndex >= 0) {
    return { index: bestIndex, similarity: bestSimilarity };
  }

  return null;
}

// ─── Serialisation ──────────────────────────────────────────────────────────

/**
 * Serialise a `Float32Array` embedding to a **Base64** string so it can
 * be stored in SQLite or MMKV.
 *
 * The encoding is: raw little-endian IEEE-754 bytes → Base64.
 *
 * @param embedding  The embedding to serialise.
 * @returns          A Base64-encoded string.
 *
 * @example
 * ```ts
 * const encoded = serializeEmbedding(embedding);
 * db.execute('INSERT INTO embeddings (data) VALUES (?)', [encoded]);
 * ```
 */
export function serializeEmbedding(embedding: Float32Array): string {
  // Convert Float32Array → raw bytes → Base64 via a Uint8Array view.
  const bytes = new Uint8Array(embedding.buffer, embedding.byteOffset, embedding.byteLength);

  // Build a binary string from the raw bytes.
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  // Use the global btoa (available in React Native's Hermes / JSC).
  return btoa(binary);
}

/**
 * Deserialise a Base64 string back into a `Float32Array` embedding.
 *
 * @param data  The Base64-encoded string produced by `serializeEmbedding`.
 * @returns     The reconstructed `Float32Array`.
 *
 * @example
 * ```ts
 * const row = db.execute('SELECT data FROM embeddings WHERE id = ?', [id]);
 * const embedding = deserializeEmbedding(row.data);
 * ```
 */
export function deserializeEmbedding(data: string): Float32Array {
  // Decode Base64 → binary string → Uint8Array → Float32Array.
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  // Ensure proper alignment by copying into a new ArrayBuffer.
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);

  return new Float32Array(buffer);
}

// ─── Utility: Euclidean distance ────────────────────────────────────────────

/**
 * Compute the Euclidean (L2) distance between two embeddings.
 *
 * Useful when you need a distance metric rather than a similarity score.
 * For L2-normalised vectors: distance = √(2 − 2·cosine_similarity).
 *
 * @param a  First embedding.
 * @param b  Second embedding.
 * @returns  L2 distance (>= 0).
 */
export function euclideanDistance(
  a: Float32Array,
  b: Float32Array,
): number {
  if (a.length !== b.length) {
    throw new Error(
      `[embeddingService] Length mismatch: a.length=${a.length}, b.length=${b.length}`,
    );
  }

  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }

  return Math.sqrt(sum);
}

// ─── Utility: Average embedding ─────────────────────────────────────────────

/**
 * Compute the element-wise average of multiple embeddings, then
 * L2-normalise the result.
 *
 * This is useful during enrolment when you capture several images of the
 * same face and want a single representative embedding.
 *
 * @param embeddings  Array of embeddings (must all be the same length).
 * @returns           A single L2-normalised average embedding.
 * @throws            If the array is empty or lengths don't match.
 */
export function averageEmbedding(
  embeddings: Float32Array[],
): Float32Array {
  if (embeddings.length === 0) {
    throw new Error('[embeddingService] Cannot average an empty array');
  }

  const dim = embeddings[0].length;
  const avg = new Float32Array(dim);

  for (const emb of embeddings) {
    if (emb.length !== dim) {
      throw new Error(
        `[embeddingService] Dimension mismatch: expected ${dim}, got ${emb.length}`,
      );
    }
    for (let i = 0; i < dim; i++) {
      avg[i] += emb[i];
    }
  }

  // Divide by count
  const count = embeddings.length;
  for (let i = 0; i < dim; i++) {
    avg[i] /= count;
  }

  // L2-normalise the average
  return normalizeEmbedding(avg);
}
