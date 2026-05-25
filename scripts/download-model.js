#!/usr/bin/env node
/**
 * Downloads mobilefacenet.tflite into assets/models/ if not already present.
 * Run via: npm run download-model
 * Called automatically by prebuild (expo run:android / expo run:ios).
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// MobileFaceNet TFLite (192-D embeddings, 112×112 input, ~5 MB INT8-quantized).
// Replace MODEL_URL with your own hosted copy if the link moves.
const MODEL_URL =
  'https://raw.githubusercontent.com/MCarlomagno/FaceRecognitionAuth/master/assets/mobilefacenet.tflite';

const MODEL_PATH = path.join(
  __dirname,
  '..',
  'assets',
  'models',
  'mobilefacenet.tflite',
);

if (fs.existsSync(MODEL_PATH)) {
  console.log('[download-model] mobilefacenet.tflite already present — skipping.');
  process.exit(0);
}

console.log('[download-model] Downloading MobileFaceNet TFLite model (~5 MB)…');

function download(url, dest, redirects = 0) {
  if (redirects > 5) {
    console.error('[download-model] Too many redirects.');
    process.exit(1);
  }

  const file = fs.createWriteStream(dest);

  https
    .get(url, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        file.close();
        fs.unlinkSync(dest);
        return download(res.headers.location, dest, redirects + 1);
      }

      if (res.statusCode !== 200) {
        file.close();
        fs.unlinkSync(dest);
        console.error(`[download-model] HTTP ${res.statusCode} from ${url}`);
        process.exit(1);
      }

      const total = parseInt(res.headers['content-length'] ?? '0', 10);
      let received = 0;

      res.on('data', (chunk) => {
        received += chunk.length;
        if (total) {
          const pct = ((received / total) * 100).toFixed(0);
          process.stdout.write(`\r[download-model] ${pct}% (${(received / 1_048_576).toFixed(1)} MB)`);
        }
      });

      res.pipe(file);

      file.on('finish', () => {
        file.close();
        process.stdout.write('\n');
        console.log('[download-model] Saved to assets/models/mobilefacenet.tflite');
      });
    })
    .on('error', (err) => {
      fs.unlink(dest, () => {});
      console.error('[download-model] Download failed:', err.message);
      process.exit(1);
    });
}

download(MODEL_URL, MODEL_PATH);
