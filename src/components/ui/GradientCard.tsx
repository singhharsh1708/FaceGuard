/**
 * GradientCard – Premium glassmorphism card component
 *
 * Features:
 * - Optional linear gradient background
 * - Glass effect with semi-transparent background + subtle border
 * - Configurable rounded corners & shadow
 * - Works as a drop-in View replacement
 */

import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, borderRadius, shadows, spacing } from '@/theme/colors';

interface GradientCardProps extends ViewProps {
  /** Gradient color stops – omit for plain glass effect */
  gradientColors?: readonly [string, string, ...string[]];
  /** Gradient start (default: top-left) */
  gradientStart?: { x: number; y: number };
  /** Gradient end (default: bottom-right) */
  gradientEnd?: { x: number; y: number };
  /** Border radius preset (default: 'lg') */
  radius?: keyof typeof borderRadius;
  /** Padding preset (default: 'lg') */
  padding?: keyof typeof spacing;
  /** Apply glow shadow instead of standard shadow */
  glow?: boolean;
  children?: React.ReactNode;
}

export const GradientCard: React.FC<GradientCardProps> = ({
  gradientColors,
  gradientStart = { x: 0, y: 0 },
  gradientEnd = { x: 1, y: 1 },
  radius = 'lg',
  padding = 'lg',
  glow = false,
  style,
  children,
  ...rest
}) => {
  const containerStyle = [
    styles.base,
    {
      borderRadius: borderRadius[radius],
      padding: spacing[padding],
    },
    glow ? shadows.glow : shadows.md,
    style,
  ];

  // If gradient colors are provided, render with LinearGradient
  if (gradientColors) {
    return (
      <LinearGradient
        colors={gradientColors as any}
        start={gradientStart}
        end={gradientEnd}
        style={[containerStyle, styles.gradientOverlay]}
        {...rest}
      >
        {/* Inner glass layer on top of gradient */}
        <View style={styles.innerGlass}>{children}</View>
      </LinearGradient>
    );
  }

  // Default: plain glass effect
  return (
    <View style={[containerStyle, styles.glass]} {...rest}>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
  },
  glass: {
    backgroundColor: colors.background.card,
    borderWidth: 1,
    borderColor: colors.border.primary,
  },
  gradientOverlay: {
    borderWidth: 1,
    borderColor: colors.border.primary,
  },
  innerGlass: {
    flex: 1,
  },
});

export default GradientCard;
