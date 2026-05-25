/**
 * FaceGuard – Attendance Log Screen
 *
 * Shows all attendance records from SQLite, ordered newest-first.
 * Pull-to-refresh reloads from the database and triggers a sync.
 */

import React, { useState, useCallback } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { getAttendanceLogs } from '@/services/database';
import { syncNow } from '@/services/syncService';
import { useSyncStats } from '@/store/appStore';
import { colors, borderRadius, spacing, typography } from '@/theme/colors';
import type { AttendanceRecord } from '@/types';

// ─── Component ────────────────────────────────────────────────────────────────

export default function AttendanceScreen() {
  const [logs, setLogs] = useState<AttendanceRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const syncStats = useSyncStats();

  const loadLogs = useCallback(async () => {
    try {
      const records = await getAttendanceLogs(100);
      setLogs(records);
    } catch (err) {
      console.error('[Attendance] Load error:', err);
    }
  }, []);

  useFocusEffect(useCallback(() => { loadLogs(); }, [loadLogs]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadLogs(), syncNow()]);
    setRefreshing(false);
  }, [loadLogs]);

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        {/* ─── Summary strip ─────────────────────────────── */}
        <View style={styles.summaryStrip}>
          <SummaryItem label="Total" value={String(logs.length)} color={colors.accent.primary} />
          <SummaryItem
            label="Synced"
            value={String(logs.filter((l) => l.syncStatus === 'synced').length)}
            color={colors.status.success}
          />
          <SummaryItem
            label="Pending"
            value={String(syncStats.pendingCount)}
            color={colors.status.warning}
          />
        </View>

        <FlatList
          data={logs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent.primary}
            />
          }
          ListEmptyComponent={<EmptyState />}
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(index * 40).duration(300)}>
              <AttendanceRow record={item} />
            </Animated.View>
          )}
        />
      </SafeAreaView>
    </View>
  );
}

// ─── Summary item ─────────────────────────────────────────────────────────────

function SummaryItem({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.summaryItem}>
      <Text style={[styles.summaryValue, { color }]}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

// ─── Attendance row ───────────────────────────────────────────────────────────

function AttendanceRow({ record }: { record: AttendanceRecord }) {
  const isCheckIn = record.type === 'check_in';
  const accentColor = isCheckIn ? colors.accent.primary : colors.accent.secondary;

  return (
    <View style={styles.row}>
      {/* Left indicator bar */}
      <View style={[styles.rowBar, { backgroundColor: accentColor }]} />

      {/* Avatar */}
      <View style={[styles.avatar, { backgroundColor: `${accentColor}25` }]}>
        <Text style={[styles.avatarText, { color: accentColor }]}>
          {getInitials(record.userName)}
        </Text>
      </View>

      {/* Details */}
      <View style={styles.rowInfo}>
        <Text style={styles.rowName}>{record.userName}</Text>
        <Text style={styles.rowMeta}>
          {formatDateTime(record.timestamp)} · {isCheckIn ? 'Check In' : 'Check Out'}
        </Text>
      </View>

      {/* Right side: confidence + sync */}
      <View style={styles.rowRight}>
        <View style={[styles.confidenceBadge, { backgroundColor: `${colors.status.success}20` }]}>
          <Text style={styles.confidenceText}>
            {(record.confidence * 100).toFixed(0)}%
          </Text>
        </View>
        <View style={[styles.syncBadge, {
          backgroundColor: record.syncStatus === 'synced'
            ? `${colors.status.success}20`
            : `${colors.status.warning}20`,
        }]}>
          <Text style={[styles.syncBadgeText, {
            color: record.syncStatus === 'synced' ? colors.status.success : colors.status.warning,
          }]}>
            {record.syncStatus === 'synced' ? 'Synced' : 'Pending'}
          </Text>
        </View>
      </View>
    </View>
  );
}

// ─── Empty state ─────────────────────────────────────────────────────────────

function EmptyState() {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyIcon}>📋</Text>
      <Text style={styles.emptyTitle}>No attendance records yet</Text>
      <Text style={styles.emptySubtext}>
        Records will appear here after identity verifications.
      </Text>
    </View>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getInitials(name: string): string {
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2);
}

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString([], {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background.primary },
  safeArea: { flex: 1 },

  summaryStrip: {
    flexDirection: 'row',
    backgroundColor: colors.background.card,
    marginHorizontal: spacing.xl,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.md,
  },
  summaryItem: { flex: 1, alignItems: 'center', gap: 2 },
  summaryValue: { fontSize: typography.fontSize['2xl'], fontWeight: '700', fontFamily: 'Inter_700Bold' },
  summaryLabel: { fontSize: typography.fontSize.xs, color: colors.text.tertiary, fontFamily: 'Inter_400Regular' },

  listContent: { paddingHorizontal: spacing.xl, paddingBottom: spacing['3xl'] },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background.card,
    borderRadius: borderRadius.lg,
    marginVertical: spacing.xs,
    overflow: 'hidden',
    gap: spacing.md,
    paddingRight: spacing.md,
  },
  rowBar: { width: 4, alignSelf: 'stretch' },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginVertical: spacing.md },
  avatarText: { fontSize: typography.fontSize.sm, fontWeight: '700', fontFamily: 'Inter_700Bold' },
  rowInfo: { flex: 1, paddingVertical: spacing.md, gap: 2 },
  rowName: { fontSize: typography.fontSize.base, fontWeight: '600', color: colors.text.primary, fontFamily: 'Inter_600SemiBold' },
  rowMeta: { fontSize: typography.fontSize.xs, color: colors.text.tertiary, fontFamily: 'Inter_400Regular' },
  rowRight: { alignItems: 'flex-end', gap: spacing.xs },
  confidenceBadge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: borderRadius.sm },
  confidenceText: { fontSize: typography.fontSize.xs, color: colors.status.success, fontFamily: 'Inter_600SemiBold' },
  syncBadge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: borderRadius.sm },
  syncBadgeText: { fontSize: typography.fontSize.xs, fontFamily: 'Inter_500Medium' },

  empty: { alignItems: 'center', paddingTop: 80, gap: spacing.md, paddingHorizontal: spacing['3xl'] },
  emptyIcon: { fontSize: 48, opacity: 0.5 },
  emptyTitle: { fontSize: typography.fontSize.xl, fontWeight: '600', color: colors.text.secondary, fontFamily: 'Inter_600SemiBold' },
  emptySubtext: { fontSize: typography.fontSize.base, color: colors.text.tertiary, textAlign: 'center', fontFamily: 'Inter_400Regular', lineHeight: 22 },
});
