/**
 * FaceGuard Liveness Challenge Component
 * 
 * Displays liveness challenges (blink, smile, turn head) with
 * animated progress indicators and visual feedback.
 */

import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, Dimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
  FadeIn,
  FadeOut,
  SlideInDown,
} from 'react-native-reanimated';
import { colors, typography, spacing, borderRadius } from '@/theme/colors';
import type { LivenessChallenge, LivenessState } from '@/types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface LivenessChallengeProps {
  /** Current challenge type */
  challenge: LivenessChallenge | null;
  /** Current state */
  state: LivenessState;
  /** Progress through all challenges (0-1) */
  overallProgress: number;
  /** Time remaining for current challenge (0-1) */
  timeProgress: number;
  /** Current challenge index */
  currentIndex: number;
  /** Total challenges */
  totalChallenges: number;
}

/** Challenge display configuration */
const CHALLENGE_CONFIG: Record<
  LivenessChallenge,
  { icon: string; label: string; instruction: string; color: string }
> = {
  blink: {
    icon: '👁️',
    label: 'Blink',
    instruction: 'Please blink your eyes naturally',
    color: '#6C63FF',
  },
  smile: {
    icon: '😊',
    label: 'Smile',
    instruction: 'Please smile at the camera',
    color: '#00D4AA',
  },
  turn_left: {
    icon: '👈',
    label: 'Turn Left',
    instruction: 'Slowly turn your head to the left',
    color: '#F59E0B',
  },
  turn_right: {
    icon: '👉',
    label: 'Turn Right',
    instruction: 'Slowly turn your head to the right',
    color: '#3B82F6',
  },
  nod: {
    icon: '👆',
    label: 'Nod',
    instruction: 'Slowly nod your head up and down',
    color: '#EC4899',
  },
};

export function LivenessChallengeView({
  challenge,
  state,
  overallProgress,
  timeProgress,
  currentIndex,
  totalChallenges,
}: LivenessChallengeProps) {
  const config = challenge ? CHALLENGE_CONFIG[challenge] : null;
  const bounceValue = useSharedValue(0);

  // Bounce animation for the challenge icon
  useEffect(() => {
    if (state === 'challenge_active') {
      bounceValue.value = withRepeat(
        withSequence(
          withTiming(-8, { duration: 600, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 600, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
    }
  }, [state]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bounceValue.value }],
  }));

  // State-based messages
  const stateMessage = useMemo(() => {
    switch (state) {
      case 'idle':
        return { text: 'Ready to verify', color: colors.text.tertiary };
      case 'detecting_face':
        return { text: 'Looking for face...', color: colors.text.secondary };
      case 'face_detected':
        return { text: 'Face detected! Starting verification...', color: colors.accent.secondary };
      case 'challenge_active':
        return { text: config?.instruction || '', color: colors.text.primary };
      case 'challenge_passed':
        return { text: 'Challenge passed! ✓', color: colors.status.success };
      case 'challenge_failed':
        return { text: 'Challenge failed. Try again.', color: colors.status.error };
      case 'liveness_confirmed':
        return { text: 'Identity verified! ✓', color: colors.status.success };
      case 'liveness_failed':
        return { text: 'Verification failed', color: colors.status.error };
      default:
        return { text: '', color: colors.text.secondary };
    }
  }, [state, config]);

  if (state === 'idle') return null;

  return (
    <Animated.View
      entering={SlideInDown.duration(400).springify()}
      style={styles.container}
    >
      {/* Challenge progress dots */}
      <View style={styles.progressDots}>
        {Array.from({ length: totalChallenges }, (_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              i < currentIndex
                ? styles.dotCompleted
                : i === currentIndex && state === 'challenge_active'
                ? styles.dotActive
                : styles.dotPending,
            ]}
          />
        ))}
      </View>

      {/* Challenge card */}
      {state === 'challenge_active' && config && (
        <Animated.View
          entering={FadeIn.duration(300)}
          exiting={FadeOut.duration(200)}
          style={styles.challengeCard}
        >
          {/* Timer bar */}
          <View style={styles.timerBarContainer}>
            <Animated.View
              style={[
                styles.timerBar,
                {
                  width: `${timeProgress * 100}%`,
                  backgroundColor:
                    timeProgress > 0.5
                      ? colors.accent.primary
                      : timeProgress > 0.25
                      ? colors.status.warning
                      : colors.status.error,
                },
              ]}
            />
          </View>

          {/* Challenge icon */}
          <Animated.View style={[styles.iconContainer, iconStyle]}>
            <Text style={styles.challengeIcon}>{config.icon}</Text>
          </Animated.View>

          {/* Challenge label */}
          <Text style={[styles.challengeLabel, { color: config.color }]}>
            {config.label}
          </Text>

          {/* Instruction */}
          <Text style={styles.instruction}>{config.instruction}</Text>

          {/* Counter */}
          <Text style={styles.counter}>
            {currentIndex + 1} of {totalChallenges}
          </Text>
        </Animated.View>
      )}

      {/* State message */}
      {state !== 'challenge_active' && (
        <Animated.View
          entering={FadeIn.duration(300)}
          exiting={FadeOut.duration(200)}
          style={styles.messageContainer}
        >
          {state === 'challenge_passed' && (
            <Text style={styles.successIcon}>✅</Text>
          )}
          {state === 'liveness_confirmed' && (
            <Text style={styles.successIcon}>🎉</Text>
          )}
          {(state === 'challenge_failed' || state === 'liveness_failed') && (
            <Text style={styles.successIcon}>❌</Text>
          )}
          <Text style={[styles.stateMessage, { color: stateMessage.color }]}>
            {stateMessage.text}
          </Text>
        </Animated.View>
      )}

      {/* Overall progress bar */}
      <View style={styles.overallProgressContainer}>
        <View style={styles.overallProgressTrack}>
          <Animated.View
            style={[
              styles.overallProgressFill,
              { width: `${overallProgress * 100}%` },
            ]}
          />
        </View>
        <Text style={styles.progressLabel}>
          {Math.round(overallProgress * 100)}% Complete
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing['5xl'],
    paddingTop: spacing.lg,
    backgroundColor: 'rgba(10, 14, 26, 0.85)',
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    borderTopWidth: 1,
    borderColor: colors.border.primary,
  },

  // Progress dots
  progressDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotCompleted: {
    backgroundColor: colors.status.success,
  },
  dotActive: {
    backgroundColor: colors.accent.primary,
    shadowColor: colors.accent.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 6,
  },
  dotPending: {
    backgroundColor: colors.background.elevated,
    borderWidth: 1,
    borderColor: colors.border.primary,
  },

  // Challenge card
  challengeCard: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },

  // Timer bar
  timerBarContainer: {
    width: '100%',
    height: 3,
    backgroundColor: colors.background.elevated,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  timerBar: {
    height: '100%',
    borderRadius: 2,
  },

  // Icon
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.background.elevated,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border.primary,
  },
  challengeIcon: {
    fontSize: 32,
  },

  // Labels
  challengeLabel: {
    fontSize: typography.fontSize.lg,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  instruction: {
    color: colors.text.secondary,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
  },
  counter: {
    color: colors.text.tertiary,
    fontSize: typography.fontSize.xs,
    marginTop: spacing.xs,
  },

  // State message
  messageContainer: {
    alignItems: 'center',
    paddingVertical: spacing['2xl'],
    gap: spacing.md,
  },
  successIcon: {
    fontSize: 40,
  },
  stateMessage: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    textAlign: 'center',
  },

  // Overall progress
  overallProgressContainer: {
    marginTop: spacing.lg,
    gap: spacing.xs,
  },
  overallProgressTrack: {
    width: '100%',
    height: 4,
    backgroundColor: colors.background.elevated,
    borderRadius: 2,
    overflow: 'hidden',
  },
  overallProgressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: colors.accent.primary,
  },
  progressLabel: {
    color: colors.text.tertiary,
    fontSize: typography.fontSize.xs,
    textAlign: 'center',
  },
});
