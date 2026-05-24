/**
 * FaceGuard – Face Verification Screen
 *
 * Features:
 * - Full-screen camera view placeholder (dark tinted)
 * - Circular face guide overlay with animated dashed border
 * - Dynamic status text: "Position your face in the circle"
 * - Liveness challenge display area
 * - Result overlay: green ✓ (match) or red ✗ (no match) with user info
 * - Confidence score display
 * - "Try Again" button
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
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
import { colors, borderRadius, shadows, spacing, typography } from '@/theme/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GUIDE_SIZE = SCREEN_WIDTH * 0.65;

// ═══════════════════════════════════════════════════════════════
// State machine for verification flow
// ═══════════════════════════════════════════════════════════════

type VerifyPhase =
  | 'positioning'    // User is positioning face
  | 'detecting'      // Face detected, analysing
  | 'liveness'       // Liveness challenge active
  | 'result_match'   // Matched user
  | 'result_nomatch'; // No match found

const PHASE_MESSAGES: Record<VerifyPhase, string> = {
  positioning: 'Position your face in the circle',
  detecting: 'Detecting face…',
  liveness: 'Complete the liveness challenge',
  result_match: 'Identity Verified',
  result_nomatch: 'No Match Found',
};

// ═══════════════════════════════════════════════════════════════
// Component
// ═══════════════════════════════════════════════════════════════

export default function VerifyScreen() {
  const router = useRouter();
  const [phase, setPhase] = useState<VerifyPhase>('positioning');

  // ── Ring rotation animation ──────────────────────────────
  const rotation = useSharedValue(0);
  const ringPulse = useSharedValue(1);

  useEffect(() => {
    // Continuous slow rotation
    rotation.value = withRepeat(
      withTiming(360, { duration: 8000, easing: Easing.linear }),
      -1,
      false
    );
    // Pulse effect
    ringPulse.value = withRepeat(
      withSequence(
        withTiming(1.04, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [rotation, ringPulse]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${rotation.value}deg` },
      { scale: ringPulse.value },
    ],
  }));

  // ── Mock auto-progression for demo ──────────────────────
  useEffect(() => {
    if (phase === 'positioning') {
      const t = setTimeout(() => setPhase('detecting'), 3000);
      return () => clearTimeout(t);
    }
    if (phase === 'detecting') {
      const t = setTimeout(() => setPhase('liveness'), 2000);
      return () => clearTimeout(t);
    }
    if (phase === 'liveness') {
      const t = setTimeout(() => setPhase('result_match'), 3000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [phase]);

  // ── Result animation values ─────────────────────────────
  const resultScale = useSharedValue(0);

  useEffect(() => {
    if (phase === 'result_match' || phase === 'result_nomatch') {
      resultScale.value = withSpring(1, { damping: 12, stiffness: 120 });
    } else {
      resultScale.value = 0;
    }
  }, [phase, resultScale]);

  const resultStyle = useAnimatedStyle(() => ({
    transform: [{ scale: resultScale.value }],
  }));

  // ── Ring color based on phase ──────────────────────────
  const ringColor =
    phase === 'result_match'
      ? colors.scanner.ringSuccess
      : phase === 'result_nomatch'
        ? colors.scanner.ringError
        : phase === 'liveness'
          ? colors.scanner.ringActive
          : colors.scanner.ring;

  const tryAgain = useCallback(() => {
    setPhase('positioning');
  }, []);

  const isResult = phase === 'result_match' || phase === 'result_nomatch';

  return (
    <View style={styles.screen}>
      {/* ─── Camera Placeholder Background ────────────────── */}
      <View style={styles.cameraBackground}>
        <Text style={styles.cameraPlaceholderText}>Camera Feed</Text>
      </View>

      {/* ─── Dark Overlay ─────────────────────────────────── */}
      <View style={styles.overlay} />

      <SafeAreaView style={styles.safeArea}>
        {/* ─── Top Status Bar ─────────────────────────────── */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
            <Text style={styles.closeIcon}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.topTitle}>Verify Identity</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* ─── Center Guide ───────────────────────────────── */}
        <View style={styles.guideContainer}>
          {/* Animated ring */}
          <Animated.View
            style={[
              styles.guideRing,
              ringStyle,
              {
                borderColor: ringColor,
                shadowColor: ringColor,
              },
            ]}
          />

          {/* Inner dashed circle */}
          <View
            style={[
              styles.guideDashed,
              { borderColor: `${ringColor}60` },
            ]}
          />

          {/* Face icon placeholder */}
          {!isResult && (
            <Animated.View entering={FadeIn} exiting={FadeOut}>
              <Text style={styles.faceIcon}>
                {phase === 'liveness' ? '👁️' : '👤'}
              </Text>
            </Animated.View>
          )}

          {/* Result icon */}
          {isResult && (
            <Animated.View style={[styles.resultIcon, resultStyle]}>
              <Text style={styles.resultEmoji}>
                {phase === 'result_match' ? '✓' : '✗'}
              </Text>
            </Animated.View>
          )}
        </View>

        {/* ─── Status Text ────────────────────────────────── */}
        <Animated.View
          key={phase}
          entering={FadeInDown.duration(300)}
          style={styles.statusSection}
        >
          <Text style={styles.statusText}>{PHASE_MESSAGES[phase]}</Text>

          {/* Liveness challenge indicator */}
          {phase === 'liveness' && (
            <View style={styles.livenessChallenge}>
              <Text style={styles.challengeLabel}>Challenge: Blink your eyes</Text>
              <View style={styles.challengeProgress}>
                <Animated.View
                  style={[styles.challengeBar]}
                >
                  <LinearGradient
                    colors={[colors.accent.primary, colors.accent.secondary]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[StyleSheet.absoluteFill, { width: '60%' }]}
                  />
                </Animated.View>
              </View>
            </View>
          )}

          {/* Match result details */}
          {phase === 'result_match' && (
            <Animated.View
              entering={FadeInDown.delay(300).duration(400)}
              style={styles.matchInfo}
            >
              <View style={styles.matchAvatar}>
                <Text style={styles.matchAvatarText}>SC</Text>
              </View>
              <Text style={styles.matchName}>Sarah Chen</Text>
              <Text style={styles.matchId}>EMP-0042 · Engineering</Text>

              {/* Confidence score */}
              <View style={styles.confidenceContainer}>
                <Text style={styles.confidenceLabel}>Confidence</Text>
                <LinearGradient
                  colors={[colors.accent.primary, colors.status.success]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.confidenceBar}
                >
                  <View style={[styles.confidenceFill, { width: '97%' }]} />
                </LinearGradient>
                <Text style={styles.confidenceValue}>97%</Text>
              </View>
            </Animated.View>
          )}

          {/* No match details */}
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

        {/* ─── Bottom Actions ─────────────────────────────── */}
        <View style={styles.bottomSection}>
          {isResult && (
            <Animated.View
              entering={FadeInDown.delay(500).duration(400)}
              style={styles.bottomButtons}
            >
              <TouchableOpacity
                onPress={tryAgain}
                style={styles.tryAgainButton}
              >
                <LinearGradient
                  colors={[colors.accent.primary, colors.accent.primaryDark]}
                  style={styles.tryAgainGradient}
                >
                  <Text style={styles.tryAgainText}>Try Again</Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.back()}
                style={styles.doneButton}
              >
                <Text style={styles.doneText}>Done</Text>
              </TouchableOpacity>
            </Animated.View>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
// Styles
// ═══════════════════════════════════════════════════════════════

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000',
  },

  // Camera placeholder
  cameraBackground: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraPlaceholderText: {
    fontSize: typography.fontSize.lg,
    color: colors.text.tertiary,
    fontFamily: 'Inter_400Regular',
  },

  // Dark overlay on top of camera
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scanner.overlay,
  },

  safeArea: {
    flex: 1,
  },

  // ── Top Bar ────────────────────────────────────────────
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.md,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: {
    color: colors.text.primary,
    fontSize: 18,
    fontWeight: '700',
  },
  topTitle: {
    fontSize: typography.fontSize.lg,
    color: colors.text.primary,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },

  // ── Guide Circle ───────────────────────────────────────
  guideContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideRing: {
    position: 'absolute',
    width: GUIDE_SIZE,
    height: GUIDE_SIZE,
    borderRadius: GUIDE_SIZE / 2,
    borderWidth: 3,
    shadowOpacity: 0.6,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  guideDashed: {
    position: 'absolute',
    width: GUIDE_SIZE - 20,
    height: GUIDE_SIZE - 20,
    borderRadius: (GUIDE_SIZE - 20) / 2,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  faceIcon: {
    fontSize: 64,
    opacity: 0.5,
  },

  // ── Result Icon ────────────────────────────────────────
  resultIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultEmoji: {
    fontSize: 42,
    fontWeight: '700',
    color: colors.status.success,
  },

  // ── Status Section ─────────────────────────────────────
  statusSection: {
    alignItems: 'center',
    paddingHorizontal: spacing['2xl'],
    gap: spacing.md,
  },
  statusText: {
    fontSize: typography.fontSize.xl,
    fontWeight: '600',
    color: colors.text.primary,
    textAlign: 'center',
    fontFamily: 'Inter_600SemiBold',
  },

  // ── Liveness Challenge ─────────────────────────────────
  livenessChallenge: {
    alignItems: 'center',
    gap: spacing.sm,
    width: '100%',
  },
  challengeLabel: {
    fontSize: typography.fontSize.base,
    color: colors.accent.secondary,
    fontFamily: 'Inter_500Medium',
  },
  challengeProgress: {
    width: '60%',
    height: 6,
    backgroundColor: colors.background.card,
    borderRadius: 3,
    overflow: 'hidden',
  },
  challengeBar: {
    height: '100%',
    overflow: 'hidden',
    borderRadius: 3,
  },

  // ── Match Info ─────────────────────────────────────────
  matchInfo: {
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  matchAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${colors.accent.primary}30`,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.accent.primary,
  },
  matchAvatarText: {
    fontSize: typography.fontSize.lg,
    fontWeight: '700',
    color: colors.accent.primary,
    fontFamily: 'Inter_700Bold',
  },
  matchName: {
    fontSize: typography.fontSize.xl,
    fontWeight: '700',
    color: colors.text.primary,
    fontFamily: 'Inter_700Bold',
  },
  matchId: {
    fontSize: typography.fontSize.sm,
    color: colors.text.secondary,
    fontFamily: 'Inter_400Regular',
  },

  // ── Confidence ─────────────────────────────────────────
  confidenceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    width: '70%',
  },
  confidenceLabel: {
    fontSize: typography.fontSize.xs,
    color: colors.text.tertiary,
    fontFamily: 'Inter_400Regular',
    width: 72,
  },
  confidenceBar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  confidenceFill: {
    height: '100%',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 3,
  },
  confidenceValue: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: colors.status.success,
    fontFamily: 'Inter_700Bold',
    width: 36,
    textAlign: 'right',
  },

  // ── No Match ───────────────────────────────────────────
  noMatchInfo: {
    marginTop: spacing.md,
  },
  noMatchText: {
    fontSize: typography.fontSize.base,
    color: colors.text.secondary,
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
    lineHeight: typography.fontSize.base * typography.lineHeight.relaxed,
  },

  // ── Bottom Section ─────────────────────────────────────
  bottomSection: {
    paddingHorizontal: spacing['2xl'],
    paddingBottom: spacing['2xl'],
    paddingTop: spacing.xl,
  },
  bottomButtons: {
    gap: spacing.md,
  },
  tryAgainButton: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    ...shadows.glow,
  },
  tryAgainGradient: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.lg,
  },
  tryAgainText: {
    fontSize: typography.fontSize.lg,
    fontWeight: '600',
    color: colors.text.primary,
    fontFamily: 'Inter_600SemiBold',
  },
  doneButton: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  doneText: {
    fontSize: typography.fontSize.base,
    color: colors.text.secondary,
    fontFamily: 'Inter_500Medium',
  },
});
