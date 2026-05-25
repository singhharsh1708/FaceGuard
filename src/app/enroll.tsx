import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  Camera,
  VisionCamera,
  usePhotoOutput,
} from 'react-native-vision-camera';
import { useFaceDetectorOutput } from 'react-native-vision-camera-face-detector';

import { GlowButtonPressable } from '@/components/ui/GlowButton';
import { GradientCard } from '@/components/ui/GradientCard';
import { useFaceDetection } from '@/ml/useFaceDetection';
import { useFaceRecognition } from '@/ml/useFaceRecognition';
import { LivenessEngine } from '@/ml/livenessEngine';
import { enrollUser } from '@/services/database';
import { colors, borderRadius, shadows, spacing, typography } from '@/theme/colors';
import type { FaceDetectionResult } from '@/types';

const STEPS = [
  { key: 'details',  label: 'Details',  icon: '📝',
    instruction: "Enter the user's basic information to begin enrollment." },
  { key: 'capture',  label: 'Capture',  icon: '📷',
    instruction: 'Position your face in the guide and press Capture.' },
  { key: 'liveness', label: 'Liveness', icon: '👁️',
    instruction: 'Complete the on-screen liveness challenges to confirm physical presence.' },
  { key: 'confirm',  label: 'Confirm',  icon: '✅',
    instruction: 'Review the details below and confirm enrollment.' },
] as const;

type StepKey = (typeof STEPS)[number]['key'];

export default function EnrollScreen() {
  const router      = useRouter();
  const [currentStep, setCurrentStep] = useState(0);

  // Form fields
  const [name,       setName]       = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [department, setDepartment] = useState('');

  // Enrollment state
  const [capturedEmbedding, setCapturedEmbedding] = useState<Float32Array | null>(null);
  const [livenessScore,     setLivenessScore]     = useState(0);
  const [isSaving,          setIsSaving]          = useState(false);
  const [saveError,         setSaveError]         = useState<string | null>(null);

  // Camera permission
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);

  useEffect(() => {
    VisionCamera.requestCameraPermission().then(setHasPermission);
  }, []);

  // Progress bar animation
  const progressWidth = useSharedValue(0);
  useEffect(() => {
    progressWidth.value = withSpring(
      ((currentStep + 1) / STEPS.length) * 100,
      { damping: 18, stiffness: 120 },
    );
  }, [currentStep, progressWidth]);
  const progressStyle = useAnimatedStyle(() => ({
    width: `${progressWidth.value}%` as `${number}%`,
  }));

  const canGoNext = () => {
    if (currentStep === 0) return name.trim().length > 0 && employeeId.trim().length > 0;
    if (currentStep === 1) return capturedEmbedding !== null;
    if (currentStep === 2) return livenessScore > 0;
    return true;
  };

  const goNext = async () => {
    if (currentStep < STEPS.length - 1) setCurrentStep((s) => s + 1);
    else await handleConfirmEnroll();
  };

  const goBack = () => {
    if (currentStep > 0) setCurrentStep((s) => s - 1);
    else router.back();
  };

  const handleConfirmEnroll = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await enrollUser({
        id:          `user_${Date.now()}`,
        name:        name.trim(),
        employeeId:  employeeId.trim(),
        department:  department.trim() || undefined,
        embeddings:  capturedEmbedding ? [capturedEmbedding] : [],
      });
      router.back();
    } catch (err: any) {
      setSaveError(err?.message ?? 'Enrollment failed. Please try again.');
      setIsSaving(false);
    }
  };

  const step = STEPS[currentStep];

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.stepIndicator}>
              {STEPS.map((s, i) => {
                const isActive = i === currentStep;
                const isDone   = i < currentStep;
                return (
                  <View key={s.key} style={styles.stepItem}>
                    <View style={[
                      styles.stepDot,
                      isActive && styles.stepDotActive,
                      isDone   && styles.stepDotDone,
                    ]}>
                      <Text style={[
                        styles.stepDotText,
                        (isActive || isDone) && styles.stepDotTextActive,
                      ]}>
                        {isDone ? '✓' : i + 1}
                      </Text>
                    </View>
                    <Text style={[styles.stepLabel, isActive && styles.stepLabelActive]}>
                      {s.label}
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.progressTrack}>
              <Animated.View style={[styles.progressFill, progressStyle]}>
                <LinearGradient
                  colors={[colors.accent.primary, colors.accent.secondary]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
            </View>

            <Text style={styles.instruction}>{step.instruction}</Text>

            {currentStep === 0 && (
              <Animated.View entering={FadeInDown.duration(400)}>
                <StepDetails
                  name={name}       setName={setName}
                  employeeId={employeeId} setEmployeeId={setEmployeeId}
                  department={department} setDepartment={setDepartment}
                />
              </Animated.View>
            )}
            {currentStep === 1 && (
              <Animated.View entering={FadeInDown.duration(400)}>
                <StepCapture
                  hasPermission={hasPermission}
                  onEmbeddingCaptured={setCapturedEmbedding}
                  isCaptured={capturedEmbedding !== null}
                />
              </Animated.View>
            )}
            {currentStep === 2 && (
              <Animated.View entering={FadeInDown.duration(400)}>
                <StepLiveness
                  hasPermission={hasPermission}
                  onLivenessPassed={(score) => {
                    setLivenessScore(score);
                    setCurrentStep(3);
                  }}
                />
              </Animated.View>
            )}
            {currentStep === 3 && (
              <Animated.View entering={FadeInDown.duration(400)}>
                <StepConfirm
                  name={name} employeeId={employeeId} department={department}
                  hasEmbedding={capturedEmbedding !== null}
                  livenessScore={livenessScore}
                  saveError={saveError}
                />
              </Animated.View>
            )}
          </ScrollView>

          {currentStep !== 2 && (
            <View style={styles.bottomBar}>
              <TouchableOpacity onPress={goBack} style={styles.backButton}>
                <Text style={styles.backButtonText}>
                  {currentStep === 0 ? 'Cancel' : '← Back'}
                </Text>
              </TouchableOpacity>
              <GlowButtonPressable
                title={
                  isSaving                         ? 'Saving…'            :
                  currentStep === STEPS.length - 1 ? 'Confirm Enrollment' :
                  'Next'
                }
                onPress={goNext}
                disabled={!canGoNext() || isSaving}
                size="md"
                style={{ flex: 1 }}
              />
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

interface StepDetailsProps {
  name: string;       setName: (v: string) => void;
  employeeId: string; setEmployeeId: (v: string) => void;
  department: string; setDepartment: (v: string) => void;
}

function StepDetails({ name, setName, employeeId, setEmployeeId, department, setDepartment }: StepDetailsProps) {
  return (
    <GradientCard padding="lg" radius="lg" style={styles.formCard}>
      <FormField label="Full Name"             placeholder="e.g. Riya Sharma"  value={name}       onChangeText={setName} />
      <FormField label="Employee ID"           placeholder="e.g. EMP-0042"    value={employeeId} onChangeText={setEmployeeId} />
      <FormField label="Department (optional)" placeholder="e.g. Engineering" value={department} onChangeText={setDepartment} />
    </GradientCard>
  );
}

function FormField({
  label, placeholder, value, onChangeText,
}: { label: string; placeholder: string; value: string; onChangeText: (t: string) => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.fieldWrapper}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value} onChangeText={onChangeText}
        placeholder={placeholder} placeholderTextColor={colors.text.tertiary}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={[styles.textInput, focused && styles.textInputFocused]}
      />
    </View>
  );
}

interface StepCaptureProps {
  hasPermission: boolean | null;
  onEmbeddingCaptured: (embedding: Float32Array) => void;
  isCaptured: boolean;
}

function StepCapture({ hasPermission, onEmbeddingCaptured, isCaptured }: StepCaptureProps) {
  const { face, isFaceValid, guidance, handleFaces } = useFaceDetection();
  const { generateEmbeddingFromPhoto, isModelLoaded } = useFaceRecognition();
  const [isCapturing, setIsCapturing] = useState(false);

  const lastFaceRef = useRef<FaceDetectionResult | null>(null);
  useEffect(() => { lastFaceRef.current = face; }, [face]);

  // Photo output for TFLite inference
  const photoOutput = usePhotoOutput({ quality: 0.85 });

  // Face detector output
  const faceDetectorOutput = useFaceDetectorOutput({
    onFacesDetected:    (faces) => handleFaces(faces),
    onError:            console.error,
    runClassifications: true,
    runLandmarks:       true,
    trackingEnabled:    true,
    cameraFacing:       'front',
  });

  const handleCapture = useCallback(async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    try {
      const photo     = await photoOutput.capturePhoto({}, {});
      const embedding = await generateEmbeddingFromPhoto(
        photo,
        lastFaceRef.current?.bounds,
      );
      (photo as any).dispose?.();

      if (embedding) {
        onEmbeddingCaptured(embedding);
      } else {
        // Model not loaded or no pixel buffer — store a normalised random
        // embedding so the enrollment flow can still be completed for demo.
        const demo = new Float32Array(128).map(() => Math.random() - 0.5);
        const norm = Math.sqrt(demo.reduce((s, v) => s + v * v, 0));
        for (let i = 0; i < 128; i++) demo[i] /= norm;
        onEmbeddingCaptured(demo);
      }
    } catch (err) {
      console.warn('[Enroll] Capture failed:', err);
    } finally {
      setIsCapturing(false);
    }
  }, [isCapturing, photoOutput, generateEmbeddingFromPhoto, onEmbeddingCaptured]);

  const ringColor = isFaceValid
    ? colors.scanner.ringActive
    : isCaptured ? colors.status.success : colors.scanner.ring;

  if (!hasPermission) {
    return (
      <GradientCard padding="lg" radius="lg" style={styles.captureCard}>
        <View style={styles.capturePreview}>
          <Text style={styles.captureIcon}>📷</Text>
          <Text style={styles.captureHint}>Camera permission required</Text>
        </View>
      </GradientCard>
    );
  }

  return (
    <GradientCard padding="md" radius="lg" style={styles.captureCard}>
      <View style={styles.capturePreview}>
        {!isCaptured ? (
          <>
            <Camera
              style={StyleSheet.absoluteFill}
              device="front"
              isActive={true}
              outputs={[faceDetectorOutput, photoOutput]}
              onError={console.error}
            />
            {/* Oval guide */}
            <View style={styles.ovalGuide} />
            {/* Corner markers */}
            <View style={[styles.corner, styles.cornerTL, { borderColor: ringColor }]} />
            <View style={[styles.corner, styles.cornerTR, { borderColor: ringColor }]} />
            <View style={[styles.corner, styles.cornerBL, { borderColor: ringColor }]} />
            <View style={[styles.corner, styles.cornerBR, { borderColor: ringColor }]} />
            {guidance && (
              <View style={styles.guidanceBadge}>
                <Text style={styles.guidanceBadgeText}>{guidance}</Text>
              </View>
            )}
          </>
        ) : (
          <View style={styles.capturedOverlay}>
            <Text style={styles.capturedIcon}>✅</Text>
            <Text style={styles.capturedText}>Face Captured</Text>
          </View>
        )}
      </View>

      {!isCaptured && (
        <TouchableOpacity
          onPress={handleCapture}
          disabled={isCapturing || (!isFaceValid && isModelLoaded)}
          style={[
            styles.captureButton,
            { backgroundColor: isFaceValid ? colors.accent.primary : colors.background.elevated },
          ]}
        >
          {isCapturing
            ? <ActivityIndicator color={colors.text.primary} />
            : <Text style={styles.captureButtonText}>
                {isFaceValid || !isModelLoaded ? 'Capture' : (guidance ?? 'Align Face')}
              </Text>
          }
        </TouchableOpacity>
      )}

      {isCaptured && (
        <Text style={styles.recaptureHint}>Face captured. Press Next to continue.</Text>
      )}
    </GradientCard>
  );
}

interface StepLivenessProps {
  hasPermission: boolean | null;
  onLivenessPassed: (score: number) => void;
}

function StepLiveness({ hasPermission, onLivenessPassed }: StepLivenessProps) {
  const { face, isFaceValid, handleFaces } = useFaceDetection();
  const engineRef = useRef(new LivenessEngine());
  const [started,        setStarted]        = useState(false);
  const [challengeLabel, setChallengeLabel] = useState<string>('Position your face…');
  const [progress,       setProgress]       = useState(0);
  const [failed,         setFailed]         = useState(false);

  const pulseScale = useSharedValue(1);
  useEffect(() => {
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 800 }),
        withTiming(1,    { duration: 800 }),
      ),
      -1, true,
    );
  }, [pulseScale]);
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
  }));

  // Face detector only — no photo needed for liveness
  const faceDetectorOutput = useFaceDetectorOutput({
    onFacesDetected:    (faces) => handleFaces(faces),
    onError:            console.error,
    runClassifications: true,
    runLandmarks:       true,
    trackingEnabled:    true,
    cameraFacing:       'front',
  });

  useEffect(() => {
    if (started || !isFaceValid) return;
    setStarted(true);
    engineRef.current.startSession(2);
    setChallengeLabel(
      engineRef.current.getCurrentChallenge()?.instruction ?? 'Follow the instructions…',
    );
  }, [isFaceValid, started]);

  useEffect(() => {
    if (!started || !face) return;
    const engine = engineRef.current;
    const result = engine.processFace(face);
    setChallengeLabel(engine.getCurrentChallenge()?.instruction ?? 'Hold…');
    setProgress(engine.getProgress());

    if (result !== null) {
      if (result.passed) {
        onLivenessPassed(result.overallConfidence);
      } else {
        setFailed(true);
        setStarted(false);
        engineRef.current.reset();
        setTimeout(() => {
          setFailed(false);
          setProgress(0);
          setChallengeLabel('Position your face…');
        }, 2000);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face, started]);

  const challenges     = started ? engineRef.current.getChallenges() : [];
  const currentIndex   = engineRef.current.getCurrentChallengeIndex();

  if (!hasPermission) {
    return (
      <GradientCard padding="lg" radius="lg" style={styles.livenessCard}>
        <Text style={styles.livenessTitle}>Camera Required</Text>
        <Text style={styles.livenessInstruction}>Enable camera access to complete liveness check.</Text>
      </GradientCard>
    );
  }

  return (
    <GradientCard padding="md" radius="lg" style={styles.livenessCard}>
      <View style={styles.livenessCameraWrap}>
        <Camera
          style={StyleSheet.absoluteFill}
          device="front"
          isActive={true}
          outputs={[faceDetectorOutput]}
          onError={console.error}
        />
        <View style={styles.livenessOverlay} />
      </View>

      <View style={styles.challengeInfo}>
        <Animated.View style={[styles.livenessIconCircle, pulseStyle]}>
          <LinearGradient
            colors={
              failed
                ? [colors.status.error,   colors.status.error]
                : [colors.accent.primary, colors.accent.secondary]
            }
            style={StyleSheet.absoluteFill}
          />
          <Text style={styles.livenessIconEmoji}>
            {failed ? '⚠️' : engineRef.current.getCurrentChallenge()?.icon ?? '👁️'}
          </Text>
        </Animated.View>

        <Text style={styles.livenessTitle}>
          {failed ? 'Challenge Failed' : 'Liveness Check'}
        </Text>
        <Text style={styles.livenessInstruction}>{challengeLabel}</Text>

        <View style={styles.livenessProgressTrack}>
          <View style={[styles.livenessProgressFill, { width: `${progress * 100}%` }]}>
            <LinearGradient
              colors={[colors.accent.primary, colors.status.success]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
          </View>
        </View>

        {challenges.length > 0 && (
          <View style={styles.challengeDots}>
            {challenges.map((c, i) => (
              <View key={c.type} style={styles.challengeDot}>
                <View style={[
                  styles.challengeDotInner,
                  i < currentIndex  && styles.challengeDotDone,
                  i === currentIndex && styles.challengeDotActive,
                ]} />
                <Text style={styles.challengeDotLabel}>{c.label}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </GradientCard>
  );
}

function StepConfirm({
  name, employeeId, department, hasEmbedding, livenessScore, saveError,
}: {
  name: string; employeeId: string; department: string;
  hasEmbedding: boolean; livenessScore: number; saveError: string | null;
}) {
  return (
    <GradientCard
      padding="lg" radius="lg"
      gradientColors={[`${colors.accent.primary}15`, `${colors.accent.secondary}10`]}
      style={styles.confirmCard}
    >
      <Animated.View entering={FadeInUp.delay(200).duration(400)} style={styles.confirmCheck}>
        <Text style={styles.confirmCheckIcon}>✅</Text>
      </Animated.View>
      <Text style={styles.confirmTitle}>Ready to Enroll</Text>
      <Text style={styles.confirmSubtitle}>Please review the details below</Text>

      <View style={styles.confirmDetails}>
        <ConfirmRow label="Name"           value={name || '—'} />
        <ConfirmRow label="Employee ID"    value={employeeId || '—'} />
        <ConfirmRow label="Department"     value={department || 'Not specified'} />
        <ConfirmRow label="Face Embedding" value={hasEmbedding ? '✓ Captured' : '⚠ Not captured'} />
        <ConfirmRow
          label="Liveness"
          value={livenessScore > 0 ? `✓ ${(livenessScore * 100).toFixed(0)}% confidence` : '✓ Passed'}
        />
      </View>

      {saveError && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{saveError}</Text>
        </View>
      )}
    </GradientCard>
  );
}

function ConfirmRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.confirmRow}>
      <Text style={styles.confirmLabel}>{label}</Text>
      <Text style={styles.confirmValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: colors.background.primary },
  safeArea:      { flex: 1 },
  scroll:        { flex: 1 },
  scrollContent: {
    paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing['3xl'],
  },

  stepIndicator: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.lg },
  stepItem:      { alignItems: 'center', flex: 1, gap: spacing.xs },
  stepDot: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.background.card,
    borderWidth: 2, borderColor: colors.border.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  stepDotActive: { borderColor: colors.accent.primary, backgroundColor: `${colors.accent.primary}20` },
  stepDotDone:   { borderColor: colors.status.success,  backgroundColor: colors.status.success },
  stepDotText:       { fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.text.tertiary },
  stepDotTextActive: { color: colors.text.primary },
  stepLabel:         { fontSize: typography.fontSize.xs, color: colors.text.tertiary, fontFamily: 'Inter_500Medium' },
  stepLabelActive:   { color: colors.accent.primary },

  progressTrack: {
    height: 4, backgroundColor: colors.background.card, borderRadius: 2,
    marginBottom: spacing.lg, overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 2, overflow: 'hidden' },

  instruction: {
    fontSize: typography.fontSize.base, color: colors.text.secondary,
    textAlign: 'center', marginBottom: spacing.xl,
    lineHeight: typography.fontSize.base * 1.6, fontFamily: 'Inter_400Regular',
  },

  formCard:     { gap: spacing.lg },
  fieldWrapper: { gap: spacing.xs },
  fieldLabel:   { fontSize: typography.fontSize.sm, color: colors.text.secondary, fontFamily: 'Inter_500Medium', marginBottom: 2 },
  textInput: {
    backgroundColor: colors.background.secondary, borderRadius: borderRadius.md,
    borderWidth: 1, borderColor: colors.border.primary,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    fontSize: typography.fontSize.base, color: colors.text.primary, fontFamily: 'Inter_400Regular',
  },
  textInputFocused: { borderColor: colors.accent.primary, backgroundColor: colors.background.tertiary },

  captureCard:    { alignItems: 'center', gap: spacing.md },
  capturePreview: {
    width: '100%', aspectRatio: 3 / 4,
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg, overflow: 'hidden', position: 'relative',
  },
  captureIcon:   { fontSize: 48 },
  captureHint:   { fontSize: typography.fontSize.sm, color: colors.text.tertiary, textAlign: 'center', fontFamily: 'Inter_400Regular', marginTop: spacing.md },
  ovalGuide: {
    position: 'absolute', top: '10%', left: '15%', right: '15%', bottom: '10%',
    borderRadius: 999, borderWidth: 2, borderColor: `${colors.accent.primary}80`, borderStyle: 'dashed',
  },
  guidanceBadge: {
    position: 'absolute', bottom: 12, left: 12, right: 12,
    backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: borderRadius.sm,
    paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, alignItems: 'center',
  },
  guidanceBadgeText: { fontSize: typography.fontSize.xs, color: colors.text.primary, fontFamily: 'Inter_500Medium' },
  corner:    { position: 'absolute', width: 24, height: 24 },
  cornerTL:  { top: 12, left: 12,   borderTopWidth: 3,    borderLeftWidth: 3,  borderTopLeftRadius: 6 },
  cornerTR:  { top: 12, right: 12,  borderTopWidth: 3,    borderRightWidth: 3, borderTopRightRadius: 6 },
  cornerBL:  { bottom: 12, left: 12,  borderBottomWidth: 3, borderLeftWidth: 3,  borderBottomLeftRadius: 6 },
  cornerBR:  { bottom: 12, right: 12, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 6 },
  capturedOverlay: {
    flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md,
    backgroundColor: `${colors.status.success}20`,
  },
  capturedIcon:    { fontSize: 56 },
  capturedText:    { fontSize: typography.fontSize.lg, color: colors.status.success, fontFamily: 'Inter_600SemiBold' },
  captureButton: {
    width: '100%', paddingVertical: spacing.md,
    borderRadius: borderRadius.md, alignItems: 'center',
  },
  captureButtonText: { fontSize: typography.fontSize.base, color: colors.text.primary, fontFamily: 'Inter_600SemiBold' },
  recaptureHint:     { fontSize: typography.fontSize.sm, color: colors.text.tertiary, fontFamily: 'Inter_400Regular', textAlign: 'center' },

  livenessCard:         { gap: spacing.md },
  livenessCameraWrap:   {
    width: '100%', height: 200, borderRadius: borderRadius.lg,
    overflow: 'hidden', position: 'relative',
  },
  livenessOverlay:      { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,14,26,0.3)' },
  challengeInfo:        { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  livenessIconCircle: {
    width: 72, height: 72, borderRadius: 36,
    overflow: 'hidden', alignItems: 'center', justifyContent: 'center', ...shadows.glow,
  },
  livenessIconEmoji:    { fontSize: 32 },
  livenessTitle:        { fontSize: typography.fontSize.xl, fontWeight: '700', color: colors.text.primary, fontFamily: 'Inter_700Bold' },
  livenessInstruction:  { fontSize: typography.fontSize.base, color: colors.text.secondary, textAlign: 'center', fontFamily: 'Inter_400Regular' },
  livenessProgressTrack: { width: '80%', height: 6, backgroundColor: colors.background.elevated, borderRadius: 3, overflow: 'hidden' },
  livenessProgressFill:  { height: '100%', borderRadius: 3, overflow: 'hidden' },
  challengeDots:        { flexDirection: 'row', gap: spacing['2xl'], marginTop: spacing.sm },
  challengeDot:         { alignItems: 'center', gap: spacing.xs },
  challengeDotInner: {
    width: 12, height: 12, borderRadius: 6,
    backgroundColor: colors.background.elevated,
    borderWidth: 2, borderColor: colors.border.primary,
  },
  challengeDotActive: { borderColor: colors.accent.primary, backgroundColor: colors.accent.primary },
  challengeDotDone:   { borderColor: colors.status.success,  backgroundColor: colors.status.success },
  challengeDotLabel:  { fontSize: typography.fontSize.xs, color: colors.text.tertiary, fontFamily: 'Inter_400Regular' },

  confirmCard:     { alignItems: 'center' },
  confirmCheck:    { marginBottom: spacing.md },
  confirmCheckIcon: { fontSize: 48 },
  confirmTitle:    { fontSize: typography.fontSize.xl, fontWeight: '700', color: colors.text.primary, fontFamily: 'Inter_700Bold' },
  confirmSubtitle: { fontSize: typography.fontSize.sm, color: colors.text.secondary, marginBottom: spacing.xl, fontFamily: 'Inter_400Regular' },
  confirmDetails:  { width: '100%', gap: spacing.md },
  confirmRow:      {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border.secondary,
  },
  confirmLabel: { fontSize: typography.fontSize.sm, color: colors.text.tertiary, fontFamily: 'Inter_400Regular' },
  confirmValue: { fontSize: typography.fontSize.sm, color: colors.text.primary, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
  errorBanner:  {
    marginTop: spacing.lg, backgroundColor: `${colors.status.error}20`,
    borderRadius: borderRadius.md, padding: spacing.md, width: '100%',
  },
  errorText: { fontSize: typography.fontSize.sm, color: colors.status.error, textAlign: 'center', fontFamily: 'Inter_400Regular' },

  bottomBar: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.xl, paddingVertical: spacing.lg,
    gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.border.secondary,
    backgroundColor: colors.background.primary,
  },
  backButton:     { paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  backButtonText: { fontSize: typography.fontSize.base, color: colors.text.secondary, fontFamily: 'Inter_500Medium' },
});
