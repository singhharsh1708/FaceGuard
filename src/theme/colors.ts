/**
 * FaceGuard Design System
 * Premium dark theme with vibrant accent colors
 */

export const colors = {
  // Core backgrounds
  background: {
    primary: '#0A0E1A',
    secondary: '#111827',
    tertiary: '#1A2236',
    card: '#1E2A3F',
    elevated: '#243044',
  },

  // Accent colors
  accent: {
    primary: '#6C63FF', // Vibrant purple
    primaryLight: '#8B83FF',
    primaryDark: '#4F46E5',
    secondary: '#00D4AA', // Teal/mint
    secondaryLight: '#34E0BF',
    secondaryDark: '#00B894',
    gradient: ['#6C63FF', '#00D4AA'] as const,
  },

  // Status colors
  status: {
    success: '#10B981',
    successLight: '#34D399',
    successBg: 'rgba(16, 185, 129, 0.12)',
    warning: '#F59E0B',
    warningLight: '#FBBF24',
    warningBg: 'rgba(245, 158, 11, 0.12)',
    error: '#EF4444',
    errorLight: '#F87171',
    errorBg: 'rgba(239, 68, 68, 0.12)',
    info: '#3B82F6',
    infoBg: 'rgba(59, 130, 246, 0.12)',
  },

  // Text colors
  text: {
    primary: '#F9FAFB',
    secondary: '#9CA3AF',
    tertiary: '#6B7280',
    inverse: '#0A0E1A',
    accent: '#6C63FF',
  },

  // Border colors
  border: {
    primary: 'rgba(255, 255, 255, 0.08)',
    secondary: 'rgba(255, 255, 255, 0.04)',
    accent: 'rgba(108, 99, 255, 0.3)',
    focus: 'rgba(108, 99, 255, 0.5)',
  },

  // Overlay colors
  overlay: {
    light: 'rgba(255, 255, 255, 0.05)',
    medium: 'rgba(255, 255, 255, 0.08)',
    dark: 'rgba(0, 0, 0, 0.5)',
    scanner: 'rgba(108, 99, 255, 0.15)',
  },

  // Face scanner specific
  scanner: {
    ring: '#6C63FF',
    ringActive: '#00D4AA',
    ringError: '#EF4444',
    ringSuccess: '#10B981',
    guide: 'rgba(108, 99, 255, 0.4)',
    overlay: 'rgba(10, 14, 26, 0.7)',
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
  '5xl': 48,
  '6xl': 64,
} as const;

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
} as const;

export const typography = {
  // Font families (will be loaded via expo-font)
  fontFamily: {
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semiBold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
  },
  // Font sizes
  fontSize: {
    xs: 11,
    sm: 13,
    base: 15,
    md: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 30,
    '4xl': 36,
    '5xl': 48,
  },
  lineHeight: {
    tight: 1.2,
    normal: 1.5,
    relaxed: 1.7,
  },
} as const;

export const shadows = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  glow: {
    shadowColor: '#6C63FF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
} as const;
