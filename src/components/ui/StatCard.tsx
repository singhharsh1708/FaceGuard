/**
 * StatCard – Dashboard statistics card
 *
 * Features:
 * - Icon with tinted circle background
 * - Large numeric value + descriptive label
 * - Optional trend indicator (↑ / ↓ / →)
 * - Subtle gradient background with glassmorphism
 * - Entrance animation via Reanimated
 */

import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { colors, borderRadius, shadows, spacing, typography } from '@/theme/colors';

type TrendDirection = 'up' | 'down' | 'neutral';

interface StatCardProps {
  /** Icon character / emoji rendered in the tinted circle */
  icon: string;
  /** Main value string (e.g. "48") */
  value: string;
  /** Descriptive label (e.g. "Users Enrolled") */
  label: string;
  /** Trend direction indicator */
  trend?: TrendDirection;
  /** Trend text (e.g. "+12%") */
  trendText?: string;
  /** Icon background colour (default: accent primary) */
  iconBg?: string;
  /** Stagger delay for entrance animation (ms) */
  delay?: number;
}

const TREND_COLORS: Record<TrendDirection, string> = {
  up: colors.status.success,
  down: colors.status.error,
  neutral: colors.text.tertiary,
};

const TREND_ARROWS: Record<TrendDirection, string> = {
  up: '↑',
  down: '↓',
  neutral: '→',
};

export const StatCard: React.FC<StatCardProps> = ({
  icon,
  value,
  label,
  trend,
  trendText,
  iconBg = colors.accent.primary,
  delay = 0,
}) => {
  // Entrance animation
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(20);

  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: 500 }));
    translateY.value = withDelay(
      delay,
      withSpring(0, { damping: 14, stiffness: 100 })
    );
  }, [delay, opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[styles.wrapper, animatedStyle]}>
      <LinearGradient
        colors={[colors.background.card, colors.background.tertiary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.container}
      >
        {/* Icon */}
        <View style={[styles.iconCircle, { backgroundColor: `${iconBg}20` }]}>
          <Text style={[styles.iconText, { color: iconBg }]}>{icon}</Text>
        </View>

        {/* Value */}
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>

        {/* Label */}
        <Text style={styles.label} numberOfLines={2}>
          {label}
        </Text>

        {/* Trend */}
        {trend && (
          <View style={styles.trendRow}>
            <Text style={[styles.trendArrow, { color: TREND_COLORS[trend] }]}>
              {TREND_ARROWS[trend]}
            </Text>
            {trendText && (
              <Text style={[styles.trendText, { color: TREND_COLORS[trend] }]}>
                {trendText}
              </Text>
            )}
          </View>
        )}
      </LinearGradient>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    minWidth: 100,
    ...shadows.sm,
  },
  container: {
    flex: 1,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border.primary,
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  iconText: {
    fontSize: 18,
  },
  value: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: '700',
    color: colors.text.primary,
    letterSpacing: -0.5,
  },
  label: {
    fontSize: typography.fontSize.xs,
    color: colors.text.secondary,
    lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
  },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: spacing.xs,
  },
  trendArrow: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
  },
  trendText: {
    fontSize: typography.fontSize.xs,
    fontWeight: '600',
  },
});

export default StatCard;
