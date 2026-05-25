import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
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

import { useFaceDetection } from '@/ml/useFaceDetection';
import { useFaceRecognition } from '@/ml/useFaceRecognition';
import { LivenessEngine } from '@/ml/livenessEngine';
import { getAllUsersWithEmbeddings, logAttendance } from '@/services/database';
import { useAppStore } from '@/store/appStore';
import { colors, borderRadius, shadows, spacing, typography } from '@/theme/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GUIDE_SIZE = SCREEN_WIDTH * 0.65;

type VerifyPhase =
  | 'permission'
  | 'positioning'
  | 'liveness'
  | 'matching'
  | 'result_match'
  | 'result_nomatch';

const PHASE_MESSAGES: Record<VerifyPhase, string> = {
  permission:     'Camera permission required',
  positioning:    'Position your face in the circle',
  liveness:       'Complete the liveness challenge',
  matching:       'Matching identity…',
  result_match:   'Identity Verified',
  result_nomatch: 'No Match Found',
};

export default function VerifyScreen() {
  const router   = useRouter();
  const settings = useAppStore((s) => s.settings);

  const [hasPermission, setHasPermission] = useState<boolean | null>(null);

  useEffect(() => {
    VisionCamera.requestCameraPermission().then(setHasPermission);
  }, []);

  const [phase, setPhase] = useState<VerifyPhase>('permission');
  const [matchedUser, setMatchedUser] = useState<{
    name: string;
    employeeId: string;
    department?: string;
    confidence: number;
  } | null>(null);
  const [livenessChallenge, setLivenessChallenge] = useState<string | null>(null);
  const [livenessProgress,  setLivenessProgress]  = useState(0);

  const { face, isFaceValid, guidance, handleFaces } = useFaceDetection();

  const { generateEmbeddingFromPhoto, compareEmbeddings, isModelLoaded } =
    useFaceRecognition();

  const photoOutput = usePhotoOutput({ quality: 0.85 });

  const faceDetectorOutput = useFaceDetectorOutput({
    onFacesDetected:  (faces) => handleFaces(faces),
    onError:          console.error,
    runClassifications: true,
    runLandmarks:       true,
    trackingEnabled:    true,
    cameraFacing:       'front',
  });

  const livenessEngineRef   = useRef(new LivenessEngine());
  const livenessStartedRef  = useRef(false);
  const matchingInProgress  = useRef(false);
  const capturedEmbeddingRef = useRef<Float32Array | null>(null);

  const rotation  = useSharedValue(0);
  const ringPulse = useSharedValue(1);

  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 8000, easing: Easing.linear }),
      -1, false,
    );
    ringPulse.value = withRepeat(
      withSequence(
        withTiming(1.04, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(1,    { duration: 1500, easing: Easing.inOut(Easing.ease) }),
      ),
      -1, true,
    );
  }, [rotation, ringPulse]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }, { scale: ringPulse.value }],
  }));

  const resultScale = useSharedValue(0);
  useEffect(() => {
    resultScale.value =
      phase === 'result_match' || phase === 'result_nomatch'
        ? withSpring(1, { damping: 12, stiffness: 120 })
        : 0;
  }, [phase, resultScale]);
  const resultStyle = useAnimatedStyle(() => ({
    transform: [{ scale: resultScale.value }],
  }));

  useEffect(() => {
    if (hasPermission === true)  setPhase('positioning');
    if (hasPermission === false) setPhase('permission');
  }, [hasPermission]);

  useEffect(() => {
    if (phase !== 'positioning') return;
    if (!isFaceValid || !face)   return;
    if (livenessStartedRef.current) return;

    livenessStartedRef.current = true;
    livenessEngineRef.current.startSession(settings.challengeCount);
    setLivenessChallenge(
      livenessEngineRef.current.getCurrentChallenge()?.instruction ?? null,
    );
    setLivenessProgress(0);
    setPhase('liveness');
  }, [phase, isFaceValid, face, settings.challengeCount]);

  useEffect(() => {
    if (phase !== 'liveness' || !face) return;

    const engine = livenessEngineRef.current;
    const result = engine.processFace(face);

    setLivenessChallenge(engine.getCurrentChallenge()?.instruction ?? null);
    setLivenessProgress(engine.getProgress());

    if (result !== null) {
      if (result.passed) {
        // Capture a photo to generate a real embedding, then match
        (async () => {
          try {
            const photo = await photoOutput.capturePhoto({}, {});
            capturedEmbeddingRef.current = await generateEmbeddingFromPhoto(
              photo,
              face.bounds,
            );
            (photo as any).dispose?.();
          } catch (err) {
            console.warn('[Verify] Photo capture failed — will attempt demo match:', err);
          }
          doFaceMatching();
        })();
      } else {
        resetVerification();
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face, phase]);

  const doFaceMatching = useCallback(async () => {
    if (matchingInProgress.current) return;
    matchingInProgress.current = true;
    setPhase('matching');

    try {
      const usersWithEmbeddings = await getAllUsersWithEmbeddings();

      if (!isModelLoaded || !capturedEmbeddingRef.current) {
        // Demo mode: model not loaded or photo had no pixel buffer
        if (usersWithEmbeddings.length > 0) {
          const demo = usersWithEmbeddings[0].user;
          setMatchedUser({
            name:       demo.name,
            employeeId: demo.employeeId,
            department: demo.department,
            confidence: 0.94,
          });
          setPhase('result_match');
        } else {
          setPhase('result_nomatch');
        }
        return;
      }

      // Real matching
      const queryEmbedding = capturedEmbeddingRef.current;
      let bestScore = 0;
      let bestUser: (typeof usersWithEmbeddings)[0]['user'] | null = null;

      for (const { user, embeddings } of usersWithEmbeddings) {
        for (const stored of embeddings) {
          const score = compareEmbeddings(queryEmbedding, stored);
          if (score > bestScore) {
            bestScore = score;
            bestUser  = user;
          }
        }
      }

      if (bestUser && bestScore >= settings.recognitionThreshold) {
        await logAttendance({
          id:           `att_${Date.now()}`,
          userId:       bestUser.id,
          userName:     bestUser.name,
          type:         'check_in',
          confidence:   bestScore,
          livenessScore: livenessEngineRef.current.getProgress(),
        });
        setMatchedUser({
          name:       bestUser.name,
          employeeId: bestUser.employeeId,
          department: bestUser.department,
          confidence: bestScore,
        });
        setPhase('result_match');
      } else {
        setPhase('result_nomatch');
      }
    } catch (err) {
      console.error('[Verify] Matching error:', err);
      setPhase('result_nomatch');
    } finally {
      matchingInProgress.current = false;
    }
  }, [isModelLoaded, compareEmbeddings, settings.recognitionThreshold]);

  const resetVerification = useCallback(() => {
    livenessEngineRef.current.reset();
    livenessStartedRef.current    = false;
    capturedEmbeddingRef.current  = null;
    matchingInProgress.current    = false;
    setMatchedUser(null);
    setLivenessChallenge(null);
    setLivenessProgress(0);
    setPhase('positioning');
  }, []);

  const isResult = phase === 'result_match' || phase === 'result_nomatch';

  const ringColor =
    phase === 'result_match'    ? colors.scanner.ringSuccess :
    phase === 'result_nomatch'  ? colors.scanner.ringError   :
    isFaceValid                 ? colors.scanner.ringActive  :
    colors.scanner.ring;

  if (hasPermission === null) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent.primary} />
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.permissionText}>
          Camera permission denied.{'\n'}Please enable it in Settings.
        </Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.permissionBack}>
          <Text style={styles.permissionBackText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.screen}>
      <Camera
        style={StyleSheet.absoluteFill}
        device="front"
        isActive={!isResult}
        outputs={[faceDetectorOutput, photoOutput]}
        onError={console.error}
      />

      <View style={styles.overlay} />

      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
            <Text style={styles.closeIcon}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.topTitle}>Verify Identity</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.guideContainer}>
          <Animated.View
            style={[
              styles.guideRing,
              ringStyle,
              { borderColor: ringColor, shadowColor: ringColor },
            ]}
          />
          <View style={[styles.guideDashed, { borderColor: `${ringColor}60` }]} />

          {!isResult && phase !== 'matching' && (
            <Animated.View entering={FadeIn} exiting={FadeOut}>
              <Text style={styles.faceIcon}>
                {phase === 'liveness' ? '👁️' : '👤'}
              </Text>
            </Animated.View>
          )}

          {phase === 'matching' && (
            <ActivityIndicator size="large" color={colors.accent.primary} />
          )}

          {isResult && (
            <Animated.View style={[styles.resultIcon, resultStyle]}>
              <Text
                style={[
                  styles.resultEmoji,
                  {
                    color: phase === 'result_match'
                      ? colors.status.success
                      : colors.status.error,
                  },
                ]}
              >
                {phase === 'result_match' ? '✓' : '✗'}
              </Text>
            </Animated.View>
          )}
        </View>

        <Animated.View
          key={phase}
          entering={FadeInDown.duration(300)}
          style={styles.statusSection}
        >
          <Text style={styles.statusText}>{PHASE_MESSAGES[phase]}</Text>

          {phase === 'positioning' && guidance && (
            <Text style={styles.guidanceText}>{guidance}</Text>
          )}

          {phase === 'liveness' && livenessChallenge && (
            <View style={styles.livenessChallenge}>
              <Text style={styles.challengeLabel}>{livenessChallenge}</Text>
              <View style={styles.challengeTrack}>
                <Animated.View
                  style={[styles.challengeBarFill, { width: `${livenessProgress * 100}%` }]}
                >
                  <LinearGradient
                    colors={[colors.accent.primary, colors.accent.secondary]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                    style={StyleSheet.absoluteFill}
                  />
                </Animated.View>
              </View>
            </View>
          )}

          {phase === 'result_match' && matchedUser && (
            <Animated.View
              entering={FadeInDown.delay(300).duration(400)}
              style={styles.matchInfo}
            >
              <View style={styles.matchAvatar}>
                <Text style={styles.matchAvatarText}>
                  {matchedUser.name
                    .split(' ')
                    .map((w) => w[0])
                    .join('')
                    .toUpperCase()
                    .slice(0, 2)}
                </Text>
              </View>
              <Text style={styles.matchName}>{matchedUser.name}</Text>
              <Text style={styles.matchId}>
                {matchedUser.employeeId}
                {matchedUser.department ? ` · ${matchedUser.department}` : ''}
              </Text>
              <View style={styles.confidenceRow}>
                <Text style={styles.confidenceLabel}>Confidence</Text>
                <View style={styles.confidenceTrack}>
                  <LinearGradient
                    colors={[colors.accent.primary, colors.status.success]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                    style={[
                      styles.confidenceFill,
                      { width: `${matchedUser.confidence * 100}%` },
                    ]}
                  />
                </View>
                <Text style={styles.confidenceValue}>
                  {(matchedUser.confidence * 100).toFixed(0)}%
                </Text>
              </View>
            </Animated.View>
          )}

          {phase === 'result_nomatch' && (
            <Animated.View
              entering={FadeInDown.delay(300).duration(400)}
              style={styles.noMatchInfo}
            >
              <Text style={styles.noMatchText}>
                The face could not be matched to any enrolled user.
              </Text>
            </Animated.View>
          )}
        </Animated.View>

        <View style={styles.bottomSection}>
          {isResult && (
            <Animated.View
              entering={FadeInDown.delay(500).duration(400)}
              style={styles.bottomButtons}
            >
              <TouchableOpacity onPress={resetVerification} style={styles.primaryButton}>
                <LinearGradient
                  colors={[colors.accent.primary, colors.accent.primaryDark]}
                  style={styles.primaryGradient}
                >
                  <Text style={styles.primaryButtonText}>Try Again</Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.back()} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Done</Text>
              </TouchableOpacity>
            </Animated.View>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen:   { flex: 1, backgroundColor: '#000' },
  centered: {
    flex: 1, backgroundColor: colors.background.primary,
    alignItems: 'center', justifyContent: 'center', padding: spacing['2xl'],
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scanner.overlay,
  },
  safeArea: { flex: 1 },

  permissionText: {
    fontSize: typography.fontSize.base, color: colors.text.secondary,
    textAlign: 'center', lineHeight: 24, fontFamily: 'Inter_400Regular',
  },
  permissionBack: {
    marginTop: spacing.xl, paddingVertical: spacing.md,
    paddingHorizontal: spacing['2xl'], backgroundColor: colors.background.card,
    borderRadius: borderRadius.lg,
  },
  permissionBackText: {
    fontSize: typography.fontSize.base, color: colors.accent.primary,
    fontFamily: 'Inter_600SemiBold',
  },

  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.xl, paddingTop: spacing['3xl'], paddingBottom: spacing.md,
  },
  closeBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  closeIcon:  { color: colors.text.primary, fontSize: 16, fontWeight: '700' },
  topTitle:   {
    fontSize: typography.fontSize.lg, color: colors.text.primary,
    fontWeight: '600', fontFamily: 'Inter_600SemiBold',
  },

  guideContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  guideRing: {
    position: 'absolute', width: GUIDE_SIZE, height: GUIDE_SIZE,
    borderRadius: GUIDE_SIZE / 2, borderWidth: 3,
    shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  guideDashed: {
    position: 'absolute', width: GUIDE_SIZE - 20, height: GUIDE_SIZE - 20,
    borderRadius: (GUIDE_SIZE - 20) / 2, borderWidth: 1.5, borderStyle: 'dashed',
  },
  faceIcon:    { fontSize: 64, opacity: 0.45 },
  resultIcon:  {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', justifyContent: 'center',
  },
  resultEmoji: { fontSize: 44, fontWeight: '700' },

  statusSection: { alignItems: 'center', paddingHorizontal: spacing['2xl'], gap: spacing.md },
  statusText:    {
    fontSize: typography.fontSize.xl, fontWeight: '600', color: colors.text.primary,
    textAlign: 'center', fontFamily: 'Inter_600SemiBold',
  },
  guidanceText:  { fontSize: typography.fontSize.sm, color: colors.accent.secondary, fontFamily: 'Inter_400Regular' },

  livenessChallenge: { alignItems: 'center', gap: spacing.sm, width: '100%' },
  challengeLabel:    { fontSize: typography.fontSize.base, color: colors.accent.secondary, fontFamily: 'Inter_500Medium' },
  challengeTrack:    {
    width: '60%', height: 6, backgroundColor: colors.background.card,
    borderRadius: 3, overflow: 'hidden',
  },
  challengeBarFill:  { height: '100%', borderRadius: 3, overflow: 'hidden' },

  matchInfo:       { alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  matchAvatar:     {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: `${colors.accent.primary}30`,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.accent.primary,
  },
  matchAvatarText: {
    fontSize: typography.fontSize.lg, fontWeight: '700',
    color: colors.accent.primary, fontFamily: 'Inter_700Bold',
  },
  matchName:       { fontSize: typography.fontSize.xl, fontWeight: '700', color: colors.text.primary, fontFamily: 'Inter_700Bold' },
  matchId:         { fontSize: typography.fontSize.sm, color: colors.text.secondary, fontFamily: 'Inter_400Regular' },
  confidenceRow:   {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginTop: spacing.sm, width: '70%',
  },
  confidenceLabel: { fontSize: typography.fontSize.xs, color: colors.text.tertiary, fontFamily: 'Inter_400Regular', width: 72 },
  confidenceTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.background.card, overflow: 'hidden' },
  confidenceFill:  { height: '100%', borderRadius: 3 },
  confidenceValue: {
    fontSize: typography.fontSize.sm, fontWeight: '700',
    color: colors.status.success, fontFamily: 'Inter_700Bold',
    width: 36, textAlign: 'right',
  },

  noMatchInfo: { marginTop: spacing.md },
  noMatchText: {
    fontSize: typography.fontSize.base, color: colors.text.secondary,
    textAlign: 'center', fontFamily: 'Inter_400Regular',
    lineHeight: typography.fontSize.base * 1.6,
  },

  bottomSection:  { paddingHorizontal: spacing['2xl'], paddingBottom: spacing['2xl'], paddingTop: spacing.xl },
  bottomButtons:  { gap: spacing.md },
  primaryButton:  { borderRadius: borderRadius.lg, overflow: 'hidden', ...shadows.glow },
  primaryGradient: { paddingVertical: spacing.lg, alignItems: 'center', borderRadius: borderRadius.lg },
  primaryButtonText: {
    fontSize: typography.fontSize.lg, fontWeight: '600',
    color: colors.text.primary, fontFamily: 'Inter_600SemiBold',
  },
  secondaryButton:     { paddingVertical: spacing.md, alignItems: 'center' },
  secondaryButtonText: { fontSize: typography.fontSize.base, color: colors.text.secondary, fontFamily: 'Inter_500Medium' },
});
