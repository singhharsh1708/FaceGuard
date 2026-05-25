# ML Model Assets

## MobileFaceNet TFLite — `mobilefacenet.tflite`

This directory must contain the MobileFaceNet TFLite model before building.
The model is **not committed to the repository** because of its binary size (~5 MB).

### Download

```bash
npm run download-model
```

Or manually:

```bash
curl -L "https://raw.githubusercontent.com/MCarlomagno/FaceRecognitionAuth/master/assets/mobilefacenet.tflite" \
     -o assets/models/mobilefacenet.tflite
```

### Model Specification

| Property            | Value                      |
|---------------------|----------------------------|
| Architecture        | MobileFaceNet (INT8 quantized) |
| Input shape         | `[1, 112, 112, 3]` float32 |
| Input normalisation | `pixel / 127.5 - 1.0`      |
| Output shape        | `[1, 192]` float32         |
| Embedding dims      | 192                        |
| Similarity metric   | Cosine similarity          |
| Match threshold     | ≥ 0.60 (configurable)      |
| File size           | ~5 MB (INT8 quantized)     |

### Integration

The model is loaded in [`src/ml/useFaceRecognition.ts`](../../src/ml/useFaceRecognition.ts)
via `react-native-fast-tflite`:

```ts
const MODEL_ASSET = require('../../assets/models/mobilefacenet.tflite');
const tflite = useTensorflowModel(MODEL_ASSET, []);
```

Photo pre-processing (crop to face bounds → nearest-neighbour resize to 112×112 →
BGRA→RGB + normalise) is done in JS via `Photo.getPixelBuffer()` from VisionCamera v5.

### Offline Capability

The `.tflite` file is bundled into the app at build time by Metro.
No network connection is required for inference — the model runs entirely
on-device using Android NNAPI / iOS CoreML delegation when available,
falling back to the CPU TFLite runtime otherwise.
