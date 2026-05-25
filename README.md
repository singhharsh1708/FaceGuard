# FaceGuard

Offline-first facial recognition and liveness detection system for React Native (Android + iOS). Built for Hackathon 7.0.

## What's Implemented

### Face Detection & Recognition
- **Real-time face detection** via `react-native-vision-camera-face-detector` v2 with VisionCamera v5
- **MobileFaceNet TFLite** on-device inference — 192-D float32 embeddings, `[1, 112, 112, 3]` input
- **Cosine similarity** matching with configurable threshold (default 60%)
- **Fully offline** — model bundled at build time via Metro, no network required for inference
- Android NNAPI / iOS CoreML delegation with CPU fallback

### Liveness Detection
- **LivenessEngine** state machine — runs configurable challenge sequences
- Challenges: blink, smile, turn left, turn right
- Confidence scoring per challenge; session fails on timeout or wrong gesture
- Driven by live face landmark + classification data (eye-open probability, smile probability, yaw angle)

### Enrollment (`/enroll`)
- 4-step wizard: User Details → Face Capture → Liveness Check → Confirm
- Live camera with face guide overlay, corner markers, and real-time positioning guidance
- Face embedding captured and stored in SQLite on confirmation

### Verification (`/verify`)
- Full pipeline: positioning → liveness → matching → result
- Animated face guide ring changes colour with detection state
- Match result shows name, employee ID, department, and confidence bar
- Attendance log written to SQLite on successful match

### Attendance Log (`/attendance`)
- Full history with name, timestamp, check-in/out type, confidence %, sync status
- Pull-to-refresh triggers cloud sync
- Summary strip: total / synced / pending counts

### Offline-First Storage & Sync
- **SQLite** (`@op-engineering/op-sqlite`) for users, embeddings, and attendance records
- **Sync queue** with exponential back-off — records queued offline and pushed when connectivity returns
- **Auto-purge** — delete synced records older than configurable retention window
- Network monitoring via `@react-native-community/netinfo`

### Settings (`/settings`)
- Recognition threshold slider (40%–95%)
- Liveness challenge count (1–4)
- Toggle liveness requirement
- Auto-sync toggle + interval stepper
- Retention period stepper
- Live sync status (online/offline, pending count, last sync time)
- Haptic feedback + sound effects toggles
- Manual sync now / purge stale data / reset to defaults

---

## Tech Stack

| Layer | Library |
|---|---|
| Framework | Expo SDK 56, expo-router |
| Camera | react-native-vision-camera v5 |
| Face detection | react-native-vision-camera-face-detector v2 |
| ML inference | react-native-fast-tflite |
| Model | MobileFaceNet (TFLite INT8 quantized, 192-D, ~5 MB) |
| Frame resize | JS nearest-neighbour (in-process) |
| Storage | @op-engineering/op-sqlite |
| Settings | react-native-mmkv |
| State | Zustand |
| Animations | react-native-reanimated v4 |
| UI | expo-linear-gradient, react-native-safe-area-context |

---

## Requirements

- Android 8.0+ (API 26), 3 GB RAM
- iOS 12+
- Node 18+, Java 17+

---

## Setup

### 1. Install dependencies

```bash
npm install --legacy-peer-deps
```

### 2. Download the TFLite model

The model is not committed to the repo. Place it at `assets/models/mobilefacenet.tflite` before building:

```bash
npm run download-model
```

Or manually:

```bash
curl -L "https://raw.githubusercontent.com/MCarlomagno/FaceRecognitionAuth/master/assets/mobilefacenet.tflite" \
     -o assets/models/mobilefacenet.tflite
```

See [assets/models/README.md](assets/models/README.md) for full model spec.

### 3. Run (development build required — Expo Go not supported)

```bash
# Android
npx expo run:android

# iOS
npx expo run:ios
```

> A development build is required because the app uses native modules (TFLite, VisionCamera, SQLite) that Expo Go does not include.

---

## Project Structure

```
src/
  app/           # Expo Router screens (index, enroll, verify, attendance, settings)
  ml/            # useFaceDetection, useFaceRecognition, livenessEngine
  services/      # database (SQLite), syncService
  store/         # Zustand appStore (settings, sync stats)
  components/    # GlowButton, GradientCard, shared UI
  theme/         # colors, spacing, typography
  types/         # shared TypeScript types
assets/
  models/        # mobilefacenet.tflite (not in repo — download separately)
```

---

## Model Specification

| Property | Value |
|---|---|
| Input shape | `[1, 112, 112, 3]` float32 |
| Input normalisation | `pixel / 127.5 - 1.0` |
| Output shape | `[1, 192]` float32 |
| Similarity metric | Cosine similarity |
| Match threshold | ≥ 0.60 (configurable) |
| Size | ~5 MB (INT8 quantized) |
| Delegation | Android NNAPI / iOS CoreML |
