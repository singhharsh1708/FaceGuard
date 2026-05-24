/**
 * FaceGuard – Home / Dashboard Screen
 *
 * Premium dark-themed dashboard featuring:
 * - Welcome header with gradient text effect
 * - Large animated face-scan button (pulsating purple glow ring)
 * - Stats cards row (Total Users, Today's Attendance, Sync Status)
 * - Quick-action buttons (Enroll, Verify, Attendance)
 * - Recent activity list (last 5 attendance records)
 * - Sync status indicator at the bottom
 *
 * All data is mock until the database layer is wired up.
 */

import React, { useEffect } from 'react';
import {
  ScrollView,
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
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { StatCard } from '@/components/ui/StatCard';
import { GradientCard } from '@/components/ui/GradientCard';
import { colors, borderRadius, shadows, spacing, typography } from '@/theme/colors';

// ═══════════════════════════════════════════════════════════════
// Mock Data
// ═══════════════════════════════════════════════════════════════

const mockData = {
  stats: {
    totalUsers: 48,
    todayAttendance: 32,
    syncPending: 3,
  },
  recentActivity: [
    {
      id: '1',
      userName: 'Sarah Chen',
      type: 'check_in' as const,
      time: '09:02 AM',
      confidence: 0.97,
      synced: true,
    },
    {
      id: '2',
      userName: 'James Wilson',
      type: 'check_in' as const,
      time: '09:15 AM',
      confidence: 0.94,
      synced: true,
    },
    {
      id: '3',
      userName: 'Aisha Patel',
      type: 'check_out' as const,
      time: '12:30 PM',
      confidence: 0.99,
      synced: false,
    },
    {
      id: '4',
      userName: 'Marcus Lee',
      type: 'check_in' as const,
      time: '01:45 PM',
      confidence: 0.91,
      synced: true,
    },
    {
      id: '5',
      userName: 'Elena Rossi',
      type: 'check_out' as const,
      time: '05:00 PM',
      confidence: 0.96,
      synced: false,
    },
  ],
};

// ═══════════════════════════════════════════════════════════════
// Component
// ═══════════════════════════════════════════════════════════════

export default function HomeScreen() {
  const router = useRouter();

  // ── Pulse animation for the face-scan ring ──────────────
  const ringScale = useSharedValue(1);
  const ringOpacity = useSharedValue(0.6);

  useEffect(() => {
    // Continuous pulsing
    ringScale.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    ringOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.6, { duration: 1200, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [ringScale, ringOpacity]);

  const ringAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
    opacity: ringOpacity.value,
  }));

  // ── Entrance animations for sections ───────────────────
  const headerOpacity = useSharedValue(0);
  const headerTranslate = useSharedValue(-20);

  useEffect(() => {
    headerOpacity.value = withDelay(100, withTiming(1, { duration: 600 }));
    headerTranslate.value = withDelay(
      100,
      withSpring(0, { damping: 14, stiffness: 100 })
    );
  }, [headerOpacity, headerTranslate]);

  const headerStyle = useAnimatedStyle(() => ({
    opacity: headerOpacity.value,
    transform: [{ translateY: headerTranslate.value }],
  }));

  // ── Quick-action button press animation ─────────────────
  const scanBtnScale = useSharedValue(1);
  const scanBtnStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scanBtnScale.value }],
  }));

  const onScanPressIn = () => {
    scanBtnScale.value = withSpring(0.95, { damping: 15 });
  };
  const onScanPressOut = () => {
    scanBtnScale.value = withSpring(1, { damping: 15 });
  };

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* ─── Welcome Header ─────────────────────────── */}
          <Animated.View style={[styles.headerSection, headerStyle]}>
            <Text style={styles.greeting}>Welcome back</Text>
            <LinearGradient
              colors={[colors.accent.primary, colors.accent.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.gradientTextMask}
            >
              <Text style={styles.title}>FaceGuard</Text>
            </LinearGradient>
            <Text style={styles.subtitle}>
              Offline facial recognition &amp; liveness detection
            </Text>
          </Animated.View>

          {/* ─── Face Scan Button ───────────────────────── */}
          <View style={styles.scanSection}>
            {/* Outer glowing ring */}
            <Animated.View style={[styles.scanRingOuter, ringAnimatedStyle]} />

            <Animated.View style={scanBtnStyle}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPressIn={onScanPressIn}
                onPressOut={onScanPressOut}
                onPress={() => router.push('/verify')}
                style={styles.scanButton}
              >
                <LinearGradient
                  colors={[colors.accent.primary, colors.accent.primaryDark]}
                  style={styles.scanGradient}
                >
                  <Text style={styles.scanIcon}>👤</Text>
                  <Text style={styles.scanLabel}>Scan Face</Text>
                </LinearGradient>
              </TouchableOpacity>
            </Animated.View>
          </View>

          {/* ─── Stats Cards ────────────────────────────── */}
          <View style={styles.statsRow}>
            <StatCard
              icon="👥"
              value={String(mockData.stats.totalUsers)}
              label="Users Enrolled"
              trend="up"
              trendText="+5"
              iconBg={colors.accent.primary}
              delay={200}
            />
            <StatCard
              icon="📋"
              value={String(mockData.stats.todayAttendance)}
              label="Today's Check-ins"
              trend="up"
              trendText="+8"
              iconBg={colors.accent.secondary}
              delay={350}
            />
            <StatCard
              icon="🔄"
              value={String(mockData.stats.syncPending)}
              label="Pending Sync"
              trend="neutral"
              iconBg={colors.status.warning}
              delay={500}
            />
          </View>

          {/* ─── Quick Actions ──────────────────────────── */}
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsRow}>
            <QuickActionButton
              icon="➕"
              label="Enroll Face"
              color={colors.accent.primary}
              onPress={() => router.push('/enroll')}
              delay={400}
            />
            <QuickActionButton
              icon="🔍"
              label="Verify ID"
              color={colors.accent.secondary}
              onPress={() => router.push('/verify')}
              delay={500}
            />
            <QuickActionButton
              icon="📊"
              label="Attendance"
              color={colors.status.info}
              onPress={() => router.push('/attendance')}
              delay={600}
            />
          </View>

          {/* ─── Recent Activity ────────────────────────── */}
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <GradientCard padding="md" radius="lg" style={styles.activityCard}>
            {mockData.recentActivity.map((item, index) => (
              <View
                key={item.id}
                style={[
                  styles.activityRow,
                  index < mockData.recentActivity.length - 1 && styles.activityRowBorder,
                ]}
              >
                {/* Avatar circle with initials */}
                <View
                  style={[
                    styles.avatar,
                    {
                      backgroundColor:
                        item.type === 'check_in'
                          ? `${colors.accent.primary}30`
                          : `${colors.accent.secondary}30`,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.avatarText,
                      {
                        color:
                          item.type === 'check_in'
                            ? colors.accent.primary
                            : colors.accent.secondary,
                      },
                    ]}
                  >
                    {getInitials(item.userName)}
                  </Text>
                </View>

                {/* Name + type */}
                <View style={styles.activityInfo}>
                  <Text style={styles.activityName}>{item.userName}</Text>
                  <Text style={styles.activityType}>
                    {item.type === 'check_in' ? 'Checked In' : 'Checked Out'} ·{' '}
                    {item.time}
                  </Text>
                </View>

                {/* Confidence badge */}
                <View style={styles.confidenceBadge}>
                  <Text style={styles.confidenceText}>
                    {(item.confidence * 100).toFixed(0)}%
                  </Text>
                </View>

                {/* Sync dot */}
                <View
                  style={[
                    styles.syncDot,
                    {
                      backgroundColor: item.synced
                        ? colors.status.success
                        : colors.status.warning,
                    },
                  ]}
                />
              </View>
            ))}
          </GradientCard>

          {/* ─── Sync Status Indicator ──────────────────── */}
          <View style={styles.syncStatusBar}>
            <View style={styles.syncStatusDot} />
            <Text style={styles.syncStatusText}>
              Last synced 5 min ago · {mockData.stats.syncPending} pending
            </Text>
          </View>

          {/* Bottom spacing for scroll */}
          <View style={{ height: 32 }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
// Quick Action Button Sub-component
// ═══════════════════════════════════════════════════════════════

interface QuickActionButtonProps {
  icon: string;
  label: string;
  color: string;
  onPress: () => void;
  delay?: number;
}

function QuickActionButton({
  icon,
  label,
  color,
  onPress,
  delay = 0,
}: QuickActionButtonProps) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(16);
  const scale = useSharedValue(1);

  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: 400 }));
    translateY.value = withDelay(
      delay,
      withSpring(0, { damping: 14, stiffness: 100 })
    );
  }, [delay, opacity, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  return (
    <Animated.View style={animStyle}>
      <TouchableOpacity
        onPress={onPress}
        onPressIn={() => {
          scale.value = withSpring(0.95, { damping: 15 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 15 });
        }}
        activeOpacity={0.8}
        style={[styles.quickAction, { borderColor: `${color}40` }]}
      >
        <View style={[styles.quickActionIcon, { backgroundColor: `${color}20` }]}>
          <Text style={{ fontSize: 22 }}>{icon}</Text>
        </View>
        <Text style={styles.quickActionLabel}>{label}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ═══════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

// ═══════════════════════════════════════════════════════════════
// Styles
// ═══════════════════════════════════════════════════════════════

const SCAN_BUTTON_SIZE = 140;
const SCAN_RING_SIZE = 170;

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
  },

  // ── Header ───────────────────────────────────────────────
  headerSection: {
    marginBottom: spacing['2xl'],
  },
  greeting: {
    fontSize: typography.fontSize.base,
    color: colors.text.secondary,
    fontFamily: 'Inter_400Regular',
  },
  gradientTextMask: {
    borderRadius: borderRadius.sm,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  title: {
    fontSize: typography.fontSize['4xl'],
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
    color: colors.text.primary,
    letterSpacing: -1,
  },
  subtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.text.tertiary,
    marginTop: spacing.xs,
    fontFamily: 'Inter_400Regular',
  },

  // ── Scan Button ──────────────────────────────────────────
  scanSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing['3xl'],
    height: SCAN_RING_SIZE + 20,
  },
  scanRingOuter: {
    position: 'absolute',
    width: SCAN_RING_SIZE,
    height: SCAN_RING_SIZE,
    borderRadius: SCAN_RING_SIZE / 2,
    borderWidth: 2,
    borderColor: colors.accent.primary,
    ...shadows.glow,
  },
  scanButton: {
    width: SCAN_BUTTON_SIZE,
    height: SCAN_BUTTON_SIZE,
    borderRadius: SCAN_BUTTON_SIZE / 2,
    overflow: 'hidden',
    ...shadows.lg,
  },
  scanGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  scanIcon: {
    fontSize: 40,
  },
  scanLabel: {
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },

  // ── Stats ────────────────────────────────────────────────
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing['2xl'],
  },

  // ── Quick Actions ────────────────────────────────────────
  sectionTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
    color: colors.text.primary,
    marginBottom: spacing.md,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing['2xl'],
  },
  quickAction: {
    flex: 1,
    backgroundColor: colors.background.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.sm,
    ...shadows.sm,
  },
  quickActionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionLabel: {
    fontSize: typography.fontSize.xs,
    color: colors.text.secondary,
    fontFamily: 'Inter_500Medium',
    textAlign: 'center',
  },

  // ── Recent Activity ──────────────────────────────────────
  activityCard: {
    marginBottom: spacing.xl,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  activityRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border.secondary,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  activityInfo: {
    flex: 1,
    gap: 2,
  },
  activityName: {
    fontSize: typography.fontSize.base,
    fontWeight: '600',
    color: colors.text.primary,
    fontFamily: 'Inter_600SemiBold',
  },
  activityType: {
    fontSize: typography.fontSize.xs,
    color: colors.text.tertiary,
    fontFamily: 'Inter_400Regular',
  },
  confidenceBadge: {
    backgroundColor: `${colors.status.success}20`,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  confidenceText: {
    fontSize: typography.fontSize.xs,
    fontWeight: '600',
    color: colors.status.success,
    fontFamily: 'Inter_600SemiBold',
  },
  syncDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },

  // ── Sync Status Bar ──────────────────────────────────────
  syncStatusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  syncStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.status.success,
  },
  syncStatusText: {
    fontSize: typography.fontSize.xs,
    color: colors.text.tertiary,
    fontFamily: 'Inter_400Regular',
  },
});
