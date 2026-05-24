/**
 * GlowButton – Premium animated button with gradient & glow
 *
 * Features:
 * - Linear gradient background
 * - Animated glow shadow that pulses on press
 * - Smooth scale-down press animation via Reanimated
 * - Loading state with ActivityIndicator
 * - Disabled state with reduced opacity
 */

import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  type ViewStyle,
  type TextStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { colors, borderRadius, shadows, typography, spacing } from '@/theme/colors';

interface GlowButtonProps {
  /** Button label text */
  title: string;
  /** Press handler */
  onPress?: () => void;
  /** Gradient colour pair (default: accent gradient) */
  gradientColors?: readonly [string, string, ...string[]];
  /** Show loading spinner instead of text */
  loading?: boolean;
  /** Disable interaction */
  disabled?: boolean;
  /** Icon element rendered before the label */
  icon?: React.ReactNode;
  /** Size variant */
  size?: 'sm' | 'md' | 'lg';
  /** Additional outer style */
  style?: ViewStyle;
  /** Additional label style */
  labelStyle?: TextStyle;
  /** Variant style */
  variant?: 'primary' | 'outline' | 'danger';
}

const AnimatedLinearGradient = Animated.createAnimatedComponent(LinearGradient);

export const GlowButton: React.FC<GlowButtonProps> = ({
  title,
  onPress,
  gradientColors,
  loading = false,
  disabled = false,
  icon,
  size = 'md',
  style,
  labelStyle,
  variant = 'primary',
}) => {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = useCallback(() => {
    'worklet';
    scale.value = withSpring(0.96, { damping: 15, stiffness: 300 });
  }, [scale]);

  const handlePressOut = useCallback(() => {
    'worklet';
    scale.value = withSpring(1, { damping: 15, stiffness: 300 });
  }, [scale]);

  const sizeStyles = SIZE_MAP[size];

  // Determine gradient based on variant
  const resolvedGradient =
    gradientColors ??
    (variant === 'danger'
      ? [colors.status.error, colors.status.errorLight] as const
      : variant === 'outline'
        ? [colors.background.tertiary, colors.background.card] as const
        : colors.accent.gradient);

  const isDisabled = disabled || loading;

  return (
    <Animated.View
      style={[
        animatedStyle,
        variant === 'primary' ? shadows.glow : shadows.md,
        { opacity: isDisabled ? 0.5 : 1 },
        style,
      ]}
    >
      <AnimatedLinearGradient
        colors={resolvedGradient as any}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[
          styles.base,
          sizeStyles.container,
          variant === 'outline' && styles.outline,
        ]}
      >
        <Animated.View
          style={styles.touchable}
          onTouchStart={isDisabled ? undefined : handlePressIn}
          onTouchEnd={isDisabled ? undefined : handlePressOut}
          onTouchCancel={isDisabled ? undefined : handlePressOut}
        >
          <Animated.View
            style={styles.inner}
            // Use accessibility tap handler for actual press
          >
            {loading ? (
              <ActivityIndicator color={colors.text.primary} size="small" />
            ) : (
              <>
                {icon && <>{icon}</>}
                <Text
                  style={[
                    styles.label,
                    sizeStyles.label,
                    variant === 'outline' && styles.outlineLabel,
                    labelStyle,
                  ]}
                >
                  {title}
                </Text>
              </>
            )}
          </Animated.View>
        </Animated.View>
      </AnimatedLinearGradient>
    </Animated.View>
  );
};

/**
 * Wrapper that uses Pressable for proper onPress handling.
 * We separate the animated wrapper from the press target so
 * the scale animation doesn't interfere with the hit area.
 */
export const GlowButtonPressable: React.FC<GlowButtonProps> = (props) => {
  const { onPress, disabled, loading, style, ...rest } = props;
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.96, { damping: 15, stiffness: 300 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 300 });
  };

  const isDisabled = disabled || loading;
  const variant = rest.variant ?? 'primary';

  const resolvedGradient =
    rest.gradientColors ??
    (variant === 'danger'
      ? [colors.status.error, colors.status.errorLight] as const
      : variant === 'outline'
        ? [colors.background.tertiary, colors.background.card] as const
        : colors.accent.gradient);

  const sizeStyles = SIZE_MAP[rest.size ?? 'md'];

  return (
    <Animated.View
      style={[
        animatedStyle,
        variant === 'primary' ? shadows.glow : shadows.md,
        { opacity: isDisabled ? 0.5 : 1 },
        style,
      ]}
    >
      <LinearGradient
        colors={resolvedGradient as any}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[
          styles.base,
          sizeStyles.container,
          variant === 'outline' && styles.outline,
        ]}
      >
        <Animated.View
          style={styles.inner}
          onTouchStart={isDisabled ? undefined : handlePressIn}
          onTouchEnd={() => {
            handlePressOut();
            if (!isDisabled && onPress) onPress();
          }}
          onTouchCancel={isDisabled ? undefined : handlePressOut}
        >
          {loading ? (
            <ActivityIndicator color={colors.text.primary} size="small" />
          ) : (
            <>
              {rest.icon && <>{rest.icon}</>}
              <Text
                style={[
                  styles.label,
                  sizeStyles.label,
                  variant === 'outline' && styles.outlineLabel,
                  rest.labelStyle,
                ]}
              >
                {rest.title}
              </Text>
            </>
          )}
        </Animated.View>
      </LinearGradient>
    </Animated.View>
  );
};

// ── Size presets ──────────────────────────────────────────────

const SIZE_MAP: Record<
  'sm' | 'md' | 'lg',
  { container: ViewStyle; label: TextStyle }
> = {
  sm: {
    container: {
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
      borderRadius: borderRadius.sm,
    },
    label: { fontSize: typography.fontSize.sm },
  },
  md: {
    container: {
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.xl,
      borderRadius: borderRadius.md,
    },
    label: { fontSize: typography.fontSize.base },
  },
  lg: {
    container: {
      paddingVertical: spacing.lg,
      paddingHorizontal: spacing['2xl'],
      borderRadius: borderRadius.lg,
    },
    label: { fontSize: typography.fontSize.lg },
  },
};

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
  },
  touchable: {
    flex: 1,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  label: {
    color: colors.text.primary,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  outline: {
    borderWidth: 1,
    borderColor: colors.border.accent,
  },
  outlineLabel: {
    color: colors.accent.primary,
  },
});

export default GlowButton;
