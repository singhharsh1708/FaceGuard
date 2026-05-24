/**
 * FaceGuard – Face Enrollment Screen
 *
 * Multi-step enrollment flow:
 *   Step 1  →  User Details (Name, Employee ID, Department)
 *   Step 2  →  Capture Face (camera placeholder)
 *   Step 3  →  Liveness Check (animated challenge)
 *   Step 4  →  Confirmation
 *
 * Features:
 * - Beautiful animated step progress bar
 * - Styled TextInputs with floating-label feel
 * - Camera preview placeholder with face icon
 * - Gradient "Start Enrollment" / navigation buttons
 * - Context-aware instruction text per step
 */

import React, { useState, useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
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

import { GlowButtonPressable } from '@/components/ui/GlowButton';
import { GradientCard } from '@/components/ui/GradientCard';
import { colors, borderRadius, shadows, spacing, typography } from '@/theme/colors';

// ═══════════════════════════════════════════════════════════════
// Step Configuration
// ═══════════════════════════════════════════════════════════════

const STEPS = [
  {
    key: 'details',
    label: 'Details',
    icon: '📝',
    instruction: "Enter the user's basic information to begin enrollment.",
  },
  {
    key: 'capture',
    label: 'Capture',
    icon: '📷',
    instruction:
      "Position the user's face within the frame and capture a clear photo.",
  },
  {
    key: 'liveness',
    label: 'Liveness',
    icon: '👁️',
    instruction:
      'Complete the liveness challenge to verify the person is physically present.',
  },
  {
    key: 'confirm',
    label: 'Confirm',
    icon: '✅',
    instruction: 'Review the details below and confirm enrollment.',
  },
] as const;

type StepKey = (typeof STEPS)[number]['key'];

// ═══════════════════════════════════════════════════════════════
// Component
// ═══════════════════════════════════════════════════════════════

export default function EnrollScreen() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(0);

  // Form state
  const [name, setName] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [department, setDepartment] = useState('');

  // Progress bar animation
  const progressWidth = useSharedValue(0);

  useEffect(() => {
    const target = ((currentStep + 1) / STEPS.length) * 100;
    progressWidth.value = withSpring(target, { damping: 18, stiffness: 120 });
  }, [currentStep, progressWidth]);

  const progressStyle = useAnimatedStyle(() => ({
    width: `${progressWidth.value}%` as `${number}%`,
  }));

  // Navigation helpers
  const canGoNext = () => {
    if (currentStep === 0) return name.trim().length > 0 && employeeId.trim().length > 0;
    return true; // Other steps are always "completable" in mock mode
  };

  const goNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep((s) => s + 1);
    } else {
      // Final confirm → go back to dashboard
      router.back();
    }
  };

  const goBack = () => {
    if (currentStep > 0) {
      setCurrentStep((s) => s - 1);
    } else {
      router.back();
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
            {/* ─── Step Indicator ──────────────────────────── */}
            <View style={styles.stepIndicator}>
              {STEPS.map((s, i) => {
                const isActive = i === currentStep;
                const isDone = i < currentStep;
                return (
                  <View key={s.key} style={styles.stepItem}>
                    <View
                      style={[
                        styles.stepDot,
                        isActive && styles.stepDotActive,
                        isDone && styles.stepDotDone,
                      ]}
                    >
                      <Text
                        style={[
                          styles.stepDotText,
                          (isActive || isDone) && styles.stepDotTextActive,
                        ]}
                      >
                        {isDone ? '✓' : i + 1}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.stepLabel,
                        isActive && styles.stepLabelActive,
                      ]}
                    >
                      {s.label}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* ─── Animated Progress Bar ──────────────────── */}
            <View style={styles.progressTrack}>
              <Animated.View style={[styles.progressFill, progressStyle]}>
                <LinearGradient
                  colors={[colors.accent.primary, colors.accent.secondary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
            </View>

            {/* ─── Instruction ─────────────────────────────── */}
            <Text style={styles.instruction}>{step.instruction}</Text>

            {/* ─── Step Content ─────────────────────────────── */}
            {currentStep === 0 && (
              <Animated.View entering={FadeInDown.duration(400)}>
                <StepDetails
                  name={name}
                  setName={setName}
                  employeeId={employeeId}
                  setEmployeeId={setEmployeeId}
                  department={department}
                  setDepartment={setDepartment}
                />
              </Animated.View>
            )}
            {currentStep === 1 && (
              <Animated.View entering={FadeInDown.duration(400)}>
                <StepCapture />
              </Animated.View>
            )}
            {currentStep === 2 && (
              <Animated.View entering={FadeInDown.duration(400)}>
                <StepLiveness />
              </Animated.View>
            )}
            {currentStep === 3 && (
              <Animated.View entering={FadeInDown.duration(400)}>
                <StepConfirm name={name} employeeId={employeeId} department={department} />
              </Animated.View>
            )}
          </ScrollView>

          {/* ─── Bottom Navigation Buttons ──────────────── */}
          <View style={styles.bottomBar}>
            <TouchableOpacity onPress={goBack} style={styles.backButton}>
              <Text style={styles.backButtonText}>
                {currentStep === 0 ? 'Cancel' : '← Back'}
              </Text>
            </TouchableOpacity>

            <GlowButtonPressable
              title={currentStep === STEPS.length - 1 ? 'Confirm Enrollment' : 'Next'}
              onPress={goNext}
              disabled={!canGoNext()}
              size="md"
              style={{ flex: 1 }}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
// Step 1 – User Details Form
// ═══════════════════════════════════════════════════════════════

interface StepDetailsProps {
  name: string;
  setName: (v: string) => void;
  employeeId: string;
  setEmployeeId: (v: string) => void;
  department: string;
  setDepartment: (v: string) => void;
}

function StepDetails({
  name,
  setName,
  employeeId,
  setEmployeeId,
  department,
  setDepartment,
}: StepDetailsProps) {
  return (
    <GradientCard padding="lg" radius="lg" style={styles.formCard}>
      <FormField label="Full Name" placeholder="e.g. Sarah Chen" value={name} onChangeText={setName} />
      <FormField
        label="Employee ID"
        placeholder="e.g. EMP-0042"
        value={employeeId}
        onChangeText={setEmployeeId}
      />
      <FormField
        label="Department (optional)"
        placeholder="e.g. Engineering"
        value={department}
        onChangeText={setDepartment}
      />
    </GradientCard>
  );
}

function FormField({
  label,
  placeholder,
  value,
  onChangeText,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (t: string) => void;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.fieldWrapper}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.text.tertiary}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.textInput,
          focused && styles.textInputFocused,
        ]}
      />
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
// Step 2 – Camera Capture (Placeholder)
// ═══════════════════════════════════════════════════════════════

function StepCapture() {
  // Subtle scan-line animation
  const scanY = useSharedValue(0);

  useEffect(() => {
    scanY.value = withRepeat(
      withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, [scanY]);

  const scanLineStyle = useAnimatedStyle(() => ({
    top: `${scanY.value * 80 + 10}%` as `${number}%`,
  }));

  return (
    <GradientCard padding="lg" radius="lg" style={styles.captureCard}>
      {/* Camera placeholder */}
      <View style={styles.cameraPlaceholder}>
        <View style={styles.cameraContent}>
          <Text style={styles.cameraIcon}>📷</Text>
          <Text style={styles.cameraText}>Camera Preview</Text>
          <Text style={styles.cameraSubtext}>
            Position face within the oval guide
          </Text>
        </View>

        {/* Animated scan line */}
        <Animated.View style={[styles.scanLine, scanLineStyle]}>
          <LinearGradient
            colors={['transparent', colors.accent.primary, 'transparent']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.scanLineGradient}
          />
        </Animated.View>

        {/* Corner markers */}
        <View style={[styles.corner, styles.cornerTL]} />
        <View style={[styles.corner, styles.cornerTR]} />
        <View style={[styles.corner, styles.cornerBL]} />
        <View style={[styles.corner, styles.cornerBR]} />
      </View>

      <Text style={styles.captureHint}>
        Ensure good lighting and a neutral expression
      </Text>
    </GradientCard>
  );
}

// ═══════════════════════════════════════════════════════════════
// Step 3 – Liveness Check (Placeholder)
// ═══════════════════════════════════════════════════════════════

function StepLiveness() {
  const pulseScale = useSharedValue(1);

  useEffect(() => {
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 800 }),
        withTiming(1, { duration: 800 })
      ),
      -1,
      true
    );
  }, [pulseScale]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
  }));

  return (
    <GradientCard padding="lg" radius="lg" style={styles.livenessCard}>
      <Animated.View style={[styles.livenessCircle, pulseStyle]}>
        <LinearGradient
          colors={[colors.accent.primary, colors.accent.secondary]}
          style={styles.livenessGradient}
        >
          <Text style={styles.livenessIcon}>👁️</Text>
        </LinearGradient>
      </Animated.View>

      <Text style={styles.livenessTitle}>Liveness Challenge</Text>
      <Text style={styles.livenessInstruction}>
        Please blink your eyes slowly
      </Text>

      {/* Challenge progress dots */}
      <View style={styles.challengeDots}>
        {['Blink', 'Smile', 'Turn Left'].map((c, i) => (
          <View key={c} style={styles.challengeDot}>
            <View
              style={[
                styles.challengeDotInner,
                i === 0 && styles.challengeDotActive,
              ]}
            />
            <Text style={styles.challengeDotLabel}>{c}</Text>
          </View>
        ))}
      </View>
    </GradientCard>
  );
}

// ═══════════════════════════════════════════════════════════════
// Step 4 – Confirmation
// ═══════════════════════════════════════════════════════════════

function StepConfirm({
  name,
  employeeId,
  department,
}: {
  name: string;
  employeeId: string;
  department: string;
}) {
  return (
    <GradientCard
      padding="lg"
      radius="lg"
      gradientColors={[`${colors.accent.primary}15`, `${colors.accent.secondary}10`]}
      style={styles.confirmCard}
    >
      <Animated.View entering={FadeInUp.delay(200).duration(400)} style={styles.confirmCheck}>
        <Text style={styles.confirmCheckIcon}>✅</Text>
      </Animated.View>

      <Text style={styles.confirmTitle}>Ready to Enroll</Text>
      <Text style={styles.confirmSubtitle}>Please review the details below</Text>

      <View style={styles.confirmDetails}>
        <ConfirmRow label="Name" value={name || '—'} />
        <ConfirmRow label="Employee ID" value={employeeId || '—'} />
        <ConfirmRow label="Department" value={department || 'Not specified'} />
        <ConfirmRow label="Face Captured" value="✓ 1 sample" />
        <ConfirmRow label="Liveness" value="✓ Passed" />
      </View>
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

// ═══════════════════════════════════════════════════════════════
// Styles
// ═══════════════════════════════════════════════════════════════

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  safeArea: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing['3xl'],
  },

  // ── Step Indicator ─────────────────────────────────────
  stepIndicator: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  stepItem: {
    alignItems: 'center',
    flex: 1,
    gap: spacing.xs,
  },
  stepDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.background.card,
    borderWidth: 2,
    borderColor: colors.border.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: {
    borderColor: colors.accent.primary,
    backgroundColor: `${colors.accent.primary}20`,
  },
  stepDotDone: {
    borderColor: colors.status.success,
    backgroundColor: colors.status.success,
  },
  stepDotText: {
    fontSize: typography.fontSize.xs,
    fontWeight: '700',
    color: colors.text.tertiary,
  },
  stepDotTextActive: {
    color: colors.text.primary,
  },
  stepLabel: {
    fontSize: typography.fontSize.xs,
    color: colors.text.tertiary,
    fontFamily: 'Inter_500Medium',
  },
  stepLabelActive: {
    color: colors.accent.primary,
  },

  // ── Progress Bar ───────────────────────────────────────
  progressTrack: {
    height: 4,
    backgroundColor: colors.background.card,
    borderRadius: 2,
    marginBottom: spacing.lg,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    overflow: 'hidden',
  },

  // ── Instruction ────────────────────────────────────────
  instruction: {
    fontSize: typography.fontSize.base,
    color: colors.text.secondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
    lineHeight: typography.fontSize.base * typography.lineHeight.relaxed,
    fontFamily: 'Inter_400Regular',
  },

  // ── Form (Step 1) ─────────────────────────────────────
  formCard: {
    gap: spacing.lg,
  },
  fieldWrapper: {
    gap: spacing.xs,
  },
  fieldLabel: {
    fontSize: typography.fontSize.sm,
    color: colors.text.secondary,
    fontFamily: 'Inter_500Medium',
    marginBottom: 2,
  },
  textInput: {
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: typography.fontSize.base,
    color: colors.text.primary,
    fontFamily: 'Inter_400Regular',
  },
  textInputFocused: {
    borderColor: colors.accent.primary,
    backgroundColor: colors.background.tertiary,
  },

  // ── Capture (Step 2) ──────────────────────────────────
  captureCard: {
    alignItems: 'center',
  },
  cameraPlaceholder: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  cameraContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  cameraIcon: {
    fontSize: 48,
    marginBottom: spacing.sm,
  },
  cameraText: {
    fontSize: typography.fontSize.lg,
    color: colors.text.secondary,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  cameraSubtext: {
    fontSize: typography.fontSize.sm,
    color: colors.text.tertiary,
    fontFamily: 'Inter_400Regular',
  },
  scanLine: {
    position: 'absolute',
    left: spacing.xl,
    right: spacing.xl,
    height: 2,
  },
  scanLineGradient: {
    flex: 1,
  },

  // Corner bracket markers
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: colors.accent.primary,
  },
  cornerTL: {
    top: spacing.md,
    left: spacing.md,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 8,
  },
  cornerTR: {
    top: spacing.md,
    right: spacing.md,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 8,
  },
  cornerBL: {
    bottom: spacing.md,
    left: spacing.md,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 8,
  },
  cornerBR: {
    bottom: spacing.md,
    right: spacing.md,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 8,
  },
  captureHint: {
    marginTop: spacing.lg,
    fontSize: typography.fontSize.sm,
    color: colors.text.tertiary,
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
  },

  // ── Liveness (Step 3) ─────────────────────────────────
  livenessCard: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  livenessCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    overflow: 'hidden',
    ...shadows.glow,
  },
  livenessGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  livenessIcon: {
    fontSize: 40,
  },
  livenessTitle: {
    fontSize: typography.fontSize.xl,
    fontWeight: '700',
    color: colors.text.primary,
    fontFamily: 'Inter_700Bold',
  },
  livenessInstruction: {
    fontSize: typography.fontSize.base,
    color: colors.text.secondary,
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
  },
  challengeDots: {
    flexDirection: 'row',
    gap: spacing['2xl'],
    marginTop: spacing.md,
  },
  challengeDot: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  challengeDotInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.background.elevated,
    borderWidth: 2,
    borderColor: colors.border.primary,
  },
  challengeDotActive: {
    borderColor: colors.accent.primary,
    backgroundColor: colors.accent.primary,
  },
  challengeDotLabel: {
    fontSize: typography.fontSize.xs,
    color: colors.text.tertiary,
    fontFamily: 'Inter_400Regular',
  },

  // ── Confirm (Step 4) ──────────────────────────────────
  confirmCard: {
    alignItems: 'center',
  },
  confirmCheck: {
    marginBottom: spacing.md,
  },
  confirmCheckIcon: {
    fontSize: 48,
  },
  confirmTitle: {
    fontSize: typography.fontSize.xl,
    fontWeight: '700',
    color: colors.text.primary,
    fontFamily: 'Inter_700Bold',
  },
  confirmSubtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.text.secondary,
    marginBottom: spacing.xl,
    fontFamily: 'Inter_400Regular',
  },
  confirmDetails: {
    width: '100%',
    gap: spacing.md,
  },
  confirmRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.secondary,
  },
  confirmLabel: {
    fontSize: typography.fontSize.sm,
    color: colors.text.tertiary,
    fontFamily: 'Inter_400Regular',
  },
  confirmValue: {
    fontSize: typography.fontSize.sm,
    color: colors.text.primary,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },

  // ── Bottom Bar ─────────────────────────────────────────
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border.secondary,
    backgroundColor: colors.background.primary,
  },
  backButton: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  backButtonText: {
    fontSize: typography.fontSize.base,
    color: colors.text.secondary,
    fontFamily: 'Inter_500Medium',
  },
});
