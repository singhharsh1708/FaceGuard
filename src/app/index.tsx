/**
 * FaceGuard – Home / Dashboard Screen
 *
 * Data is loaded from the SQLite database on every focus event so stats
 * stay up-to-date after enrollments and verifications.
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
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
import { useSyncStats } from '@/store/appStore';
import {
  getUserCount,
  getAttendanceLogs,
  getAttendanceCount,
} from '@/services/database';
import { syncNow } from '@/services/syncService';
import { colors, borderRadius, shadows, spacing, typography } from '@/theme/colors';
import type { AttendanceRecord } from '@/types';

// ─── Component ────────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const router = useRouter();
  const syncStats = useSyncStats();

  const [totalUsers, setTotalUsers] = useState(0);
  const [totalAttendance, setTotalAttendance] = useState(0);
  const [recentActivity, setRecentActivity] = useState<AttendanceRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [users, attendance, logs] = await Promise.all([
        getUserCount(),
        getAttendanceCount(),
        getAttendanceLogs(5),
      ]);
      setTotalUsers(users);
      setTotalAttendance(attendance);
      setRecentActivity(logs);
    } catch (err) {
      console.error('[Home] Failed to load dashboard data:', err);
    }
  }, []);

  // Reload whenever the screen comes into focus (after enroll / verify)
  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadData(), syncNow()]);
    setRefreshing(false);
  }, [loadData]);

  // ── Pulse animation ───────────────────────────────────────
  const ringScale = useSharedValue(1);
  const ringOpacity = useSharedValue(0.6);

  useEffect(() => {
    ringScale.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
    ringOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.6, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
  }, [ringScale, ringOpacity]);

  const ringAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
    opacity: ringOpacity.value,
  }));

  // ── Header entrance animation ─────────────────────────────
  const headerOpacity = useSharedValue(0);
  const headerTranslate = useSharedValue(-20);
  useEffect(() => {
    headerOpacity.value = withDelay(100, withTiming(1, { duration: 600 }));
    headerTranslate.value = withDelay(100, withSpring(0, { damping: 14, stiffness: 100 }));
  }, [headerOpacity, headerTranslate]);
  const headerStyle = useAnimatedStyle(() => ({
    opacity: headerOpacity.value,
    transform: [{ translateY: headerTranslate.value }],
  }));

  // ── Scan button press animation ───────────────────────────
  const scanBtnScale = useSharedValue(1);
  const scanBtnStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scanBtnScale.value }],
  }));

  const syncDotColor = syncStats.isOnline ? colors.status.success : colors.status.warning;
  const syncLabel = syncStats.isOnline
    ? syncStats.lastSyncAt
      ? `Last synced ${formatRelativeTime(syncStats.lastSyncAt)}`
      : 'Online – not yet synced'
    : 'Offline mode';

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent.primary}
            />
          }
        >
          {/* ─── Header ──────────────────────────────────── */}
          <Animated.View style={[styles.headerSection, headerStyle]}>
            <View style={styles.headerRow}>
              <View>
                <Text style={styles.greeting}>Welcome back</Text>
                <LinearGradient
                  colors={[colors.accent.primary, colors.accent.secondary]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={styles.gradientTextMask}
                >
                  <Text style={styles.title}>FaceGuard</Text>
                </LinearGradient>
              </View>
              <TouchableOpacity
                onPress={() => router.push('/settings')}
                style={styles.settingsBtn}
              >
                <Text style={styles.settingsBtnIcon}>⚙️</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.subtitle}>
              Offline facial recognition &amp; liveness detection
            </Text>
          </Animated.View>

          {/* ─── Scan Button ─────────────────────────────── */}
          <View style={styles.scanSection}>
            <Animated.View style={[styles.scanRingOuter, ringAnimatedStyle]} />
            <Animated.View style={scanBtnStyle}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPressIn={() => { scanBtnScale.value = withSpring(0.95, { damping: 15 }); }}
                onPressOut={() => { scanBtnScale.value = withSpring(1, { damping: 15 }); }}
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

          {/* ─── Stats ───────────────────────────────────── */}
          <View style={styles.statsRow}>
            <StatCard icon="👥" value={String(totalUsers)} label="Users Enrolled" iconBg={colors.accent.primary} delay={200} />
            <StatCard icon="📋" value={String(totalAttendance)} label="Total Check-ins" iconBg={colors.accent.secondary} delay={350} />
            <StatCard
              icon={syncStats.isOnline ? '🟢' : '🔴'}
              value={String(syncStats.pendingCount)}
              label="Pending Sync"
              iconBg={syncStats.pendingCount > 0 ? colors.status.warning : colors.status.success}
              delay={500}
            />
          </View>

          {/* ─── Quick Actions ────────────────────────────── */}
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsRow}>
            <QuickActionButton icon="➕" label="Enroll Face" color={colors.accent.primary} onPress={() => router.push('/enroll')} delay={400} />
            <QuickActionButton icon="🔍" label="Verify ID" color={colors.accent.secondary} onPress={() => router.push('/verify')} delay={500} />
            <QuickActionButton icon="📊" label="Attendance" color={colors.status.info} onPress={() => router.push('/attendance')} delay={600} />
          </View>

          {/* ─── Recent Activity ─────────────────────────── */}
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <GradientCard padding="md" radius="lg" style={styles.activityCard}>
            {recentActivity.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyIcon}>📋</Text>
                <Text style={styles.emptyText}>No activity yet</Text>
                <Text style={styles.emptySubtext}>
                  Enroll users and start verifying identities to see activity here.
                </Text>
              </View>
            ) : (
              recentActivity.map((item, index) => (
                <View
                  key={item.id}
                  style={[
                    styles.activityRow,
                    index < recentActivity.length - 1 && styles.activityRowBorder,
                  ]}
                >
                  <View style={[styles.avatar, {
                    backgroundColor: item.type === 'check_in'
                      ? `${colors.accent.primary}30`
                      : `${colors.accent.secondary}30`,
                  }]}>
                    <Text style={[styles.avatarText, {
                      color: item.type === 'check_in' ? colors.accent.primary : colors.accent.secondary,
                    }]}>
                      {getInitials(item.userName)}
                    </Text>
                  </View>
                  <View style={styles.activityInfo}>
                    <Text style={styles.activityName}>{item.userName}</Text>
                    <Text style={styles.activityType}>
                      {item.type === 'check_in' ? 'Checked In' : 'Checked Out'} · {formatTime(item.timestamp)}
                    </Text>
                  </View>
                  <View style={styles.confidenceBadge}>
                    <Text style={styles.confidenceText}>
                      {(item.confidence * 100).toFixed(0)}%
                    </Text>
                  </View>
                  <View style={[styles.syncDot, {
                    backgroundColor: item.syncStatus === 'synced'
                      ? colors.status.success
                      : colors.status.warning,
                  }]} />
                </View>
              ))
            )}
          </GradientCard>

          {/* ─── Sync status bar ─────────────────────────── */}
          <View style={styles.syncStatusBar}>
            <View style={[styles.syncStatusDot, { backgroundColor: syncDotColor }]} />
            <Text style={styles.syncStatusText}>{syncLabel}</Text>
          </View>

          <View style={{ height: 32 }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function QuickActionButton({
  icon, label, color, onPress, delay = 0,
}: { icon: string; label: string; color: string; onPress: () => void; delay?: number }) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(16);
  const scale = useSharedValue(1);

  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: 400 }));
    translateY.value = withDelay(delay, withSpring(0, { damping: 14, stiffness: 100 }));
  }, [delay, opacity, translateY]);

  return (
    <Animated.View style={useAnimatedStyle(() => ({
      opacity: opacity.value,
      transform: [{ translateY: translateY.value }, { scale: scale.value }],
    }))}>
      <TouchableOpacity
        onPress={onPress}
        onPressIn={() => { scale.value = withSpring(0.95, { damping: 15 }); }}
        onPressOut={() => { scale.value = withSpring(1, { damping: 15 }); }}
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

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getInitials(name: string): string {
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2);
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} hr ago`;
  return `${Math.floor(diff / 86_400_000)} days ago`;
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const SCAN_BUTTON_SIZE = 140;
const SCAN_RING_SIZE = 170;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background.primary },
  safeArea: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg },

  headerSection: { marginBottom: spacing['2xl'] },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.xs },
  greeting: { fontSize: typography.fontSize.base, color: colors.text.secondary, fontFamily: 'Inter_400Regular' },
  gradientTextMask: { borderRadius: borderRadius.sm, paddingVertical: 2, alignSelf: 'flex-start' },
  title: { fontSize: typography.fontSize['4xl'], fontWeight: '700', fontFamily: 'Inter_700Bold', color: colors.text.primary, letterSpacing: -1 },
  subtitle: { fontSize: typography.fontSize.sm, color: colors.text.tertiary, marginTop: spacing.xs, fontFamily: 'Inter_400Regular' },
  settingsBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.background.card, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  settingsBtnIcon: { fontSize: 20 },

  scanSection: { alignItems: 'center', justifyContent: 'center', marginBottom: spacing['3xl'], height: SCAN_RING_SIZE + 20 },
  scanRingOuter: { position: 'absolute', width: SCAN_RING_SIZE, height: SCAN_RING_SIZE, borderRadius: SCAN_RING_SIZE / 2, borderWidth: 2, borderColor: colors.accent.primary, ...shadows.glow },
  scanButton: { width: SCAN_BUTTON_SIZE, height: SCAN_BUTTON_SIZE, borderRadius: SCAN_BUTTON_SIZE / 2, overflow: 'hidden', ...shadows.lg },
  scanGradient: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  scanIcon: { fontSize: 40 },
  scanLabel: { color: colors.text.primary, fontSize: typography.fontSize.sm, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },

  statsRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing['2xl'] },

  sectionTitle: { fontSize: typography.fontSize.lg, fontWeight: '600', fontFamily: 'Inter_600SemiBold', color: colors.text.primary, marginBottom: spacing.md },
  actionsRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing['2xl'] },
  quickAction: { flex: 1, backgroundColor: colors.background.card, borderRadius: borderRadius.lg, borderWidth: 1, padding: spacing.md, alignItems: 'center', gap: spacing.sm, ...shadows.sm },
  quickActionIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  quickActionLabel: { fontSize: typography.fontSize.xs, color: colors.text.secondary, fontFamily: 'Inter_500Medium', textAlign: 'center' },

  activityCard: { marginBottom: spacing.xl },
  emptyState: { alignItems: 'center', paddingVertical: spacing['2xl'], gap: spacing.sm },
  emptyIcon: { fontSize: 36, opacity: 0.5 },
  emptyText: { fontSize: typography.fontSize.base, color: colors.text.secondary, fontFamily: 'Inter_600SemiBold' },
  emptySubtext: { fontSize: typography.fontSize.sm, color: colors.text.tertiary, textAlign: 'center', fontFamily: 'Inter_400Regular', lineHeight: 20 },

  activityRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.md },
  activityRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border.secondary },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: typography.fontSize.sm, fontWeight: '700', fontFamily: 'Inter_700Bold' },
  activityInfo: { flex: 1, gap: 2 },
  activityName: { fontSize: typography.fontSize.base, fontWeight: '600', color: colors.text.primary, fontFamily: 'Inter_600SemiBold' },
  activityType: { fontSize: typography.fontSize.xs, color: colors.text.tertiary, fontFamily: 'Inter_400Regular' },
  confidenceBadge: { backgroundColor: `${colors.status.success}20`, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.sm },
  confidenceText: { fontSize: typography.fontSize.xs, fontWeight: '600', color: colors.status.success, fontFamily: 'Inter_600SemiBold' },
  syncDot: { width: 8, height: 8, borderRadius: 4 },

  syncStatusBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.md, gap: spacing.sm },
  syncStatusDot: { width: 6, height: 6, borderRadius: 3 },
  syncStatusText: { fontSize: typography.fontSize.xs, color: colors.text.tertiary, fontFamily: 'Inter_400Regular' },
});
