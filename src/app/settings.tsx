/**
 * FaceGuard – Settings Screen
 *
 * Lets the operator configure recognition thresholds, liveness options,
 * sync behaviour, and retention policy. All settings are persisted to
 * MMKV via the appStore and survive app restarts.
 */

import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useAppStore } from '@/store/appStore';
import { purgeStaleData, syncNow } from '@/services/syncService';
import { colors, borderRadius, spacing, typography } from '@/theme/colors';

// ─── Component ────────────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const { settings, updateSettings, resetSettings, syncStats } = useAppStore();
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const handleSyncNow = async () => {
    setSyncMessage('Syncing…');
    try {
      await syncNow();
      setSyncMessage('Sync complete');
    } catch {
      setSyncMessage('Sync failed');
    }
    setTimeout(() => setSyncMessage(null), 3000);
  };

  const handlePurge = () => {
    Alert.alert(
      'Purge Stale Data',
      `This will delete synced attendance records older than ${settings.retentionDays} days. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Purge',
          style: 'destructive',
          onPress: async () => {
            const deleted = await purgeStaleData();
            Alert.alert('Purge Complete', `Deleted ${deleted} records.`);
          },
        },
      ],
    );
  };

  const handleReset = () => {
    Alert.alert(
      'Reset Settings',
      'This will reset all settings to their defaults.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => resetSettings(),
        },
      ],
    );
  };

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* ─── Recognition ─────────────────────────────── */}
          <Animated.View entering={FadeInDown.delay(0).duration(350)}>
            <SectionHeader title="Recognition" />
            <SettingsCard>
              <SliderRow
                label="Confidence Threshold"
                description="Minimum match score to accept a verification"
                value={settings.recognitionThreshold}
                min={0.4} max={0.95} step={0.05}
                onValueChange={(v) => updateSettings({ recognitionThreshold: v })}
                displayValue={`${(settings.recognitionThreshold * 100).toFixed(0)}%`}
              />
              <Divider />
              <StepRow
                label="Liveness Challenges"
                description="Number of challenges per verification"
                value={settings.challengeCount}
                min={1} max={4}
                onDecrement={() => updateSettings({ challengeCount: Math.max(1, settings.challengeCount - 1) })}
                onIncrement={() => updateSettings({ challengeCount: Math.min(4, settings.challengeCount + 1) })}
              />
              <Divider />
              <ToggleRow
                label="Require Liveness"
                description="Skip liveness check for faster verification"
                value={settings.livenessRequired}
                onValueChange={(v) => updateSettings({ livenessRequired: v })}
              />
            </SettingsCard>
          </Animated.View>

          {/* ─── Sync ────────────────────────────────────── */}
          <Animated.View entering={FadeInDown.delay(100).duration(350)}>
            <SectionHeader title="Sync & Storage" />
            <SettingsCard>
              <ToggleRow
                label="Auto Sync"
                description="Automatically sync when network is available"
                value={settings.autoSync}
                onValueChange={(v) => updateSettings({ autoSync: v })}
              />
              <Divider />
              <StepRow
                label="Sync Interval"
                description="How often to sync when online (minutes)"
                value={settings.syncInterval}
                min={5} max={60}
                step={5}
                onDecrement={() => updateSettings({ syncInterval: Math.max(5, settings.syncInterval - 5) })}
                onIncrement={() => updateSettings({ syncInterval: Math.min(60, settings.syncInterval + 5) })}
              />
              <Divider />
              <StepRow
                label="Retention Period"
                description="Days to keep synced attendance records locally"
                value={settings.retentionDays}
                min={7} max={90}
                step={7}
                onDecrement={() => updateSettings({ retentionDays: Math.max(7, settings.retentionDays - 7) })}
                onIncrement={() => updateSettings({ retentionDays: Math.min(90, settings.retentionDays + 7) })}
              />
            </SettingsCard>
          </Animated.View>

          {/* ─── Sync Status ─────────────────────────────── */}
          <Animated.View entering={FadeInDown.delay(150).duration(350)}>
            <SectionHeader title="Sync Status" />
            <SettingsCard>
              <InfoRow label="Status" value={syncStats.isOnline ? '🟢 Online' : '🔴 Offline'} />
              <Divider />
              <InfoRow label="Pending Items" value={String(syncStats.pendingCount)} />
              <Divider />
              <InfoRow label="Failed Items" value={String(syncStats.errorCount)} />
              <Divider />
              <InfoRow
                label="Last Sync"
                value={syncStats.lastSyncAt ? formatRelativeTime(syncStats.lastSyncAt) : 'Never'}
              />
            </SettingsCard>
          </Animated.View>

          {/* ─── Feedback ────────────────────────────────── */}
          <Animated.View entering={FadeInDown.delay(200).duration(350)}>
            <SectionHeader title="Feedback" />
            <SettingsCard>
              <ToggleRow
                label="Haptic Feedback"
                description="Vibrate on successful match and challenges"
                value={settings.hapticFeedback}
                onValueChange={(v) => updateSettings({ hapticFeedback: v })}
              />
              <Divider />
              <ToggleRow
                label="Sound Effects"
                description="Play audio cues during verification"
                value={settings.soundEffects}
                onValueChange={(v) => updateSettings({ soundEffects: v })}
              />
            </SettingsCard>
          </Animated.View>

          {/* ─── Actions ─────────────────────────────────── */}
          <Animated.View entering={FadeInDown.delay(250).duration(350)}>
            <SectionHeader title="Actions" />
            <SettingsCard>
              <ActionRow
                label="Sync Now"
                description={syncMessage ?? 'Push pending records to the cloud'}
                color={colors.accent.primary}
                onPress={handleSyncNow}
                disabled={!syncStats.isOnline}
              />
              <Divider />
              <ActionRow
                label="Purge Stale Data"
                description={`Delete synced records older than ${settings.retentionDays} days`}
                color={colors.status.warning}
                onPress={handlePurge}
              />
              <Divider />
              <ActionRow
                label="Reset Settings"
                description="Restore all settings to factory defaults"
                color={colors.status.error}
                onPress={handleReset}
              />
            </SettingsCard>
          </Animated.View>

          {/* ─── About ───────────────────────────────────── */}
          <Animated.View entering={FadeInDown.delay(300).duration(350)}>
            <SectionHeader title="About" />
            <SettingsCard>
              <InfoRow label="App" value="FaceGuard v1.0.0" />
              <Divider />
              <InfoRow label="Model" value="MobileFaceNet (TFLite)" />
              <Divider />
              <InfoRow label="Embedding Dim" value="128-D Float32" />
              <Divider />
              <InfoRow label="Liveness" value="ML Kit Face Classifier" />
            </SettingsCard>
          </Animated.View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionHeader({ title }: { title: string }) {
  return <Text style={styles.sectionHeader}>{title}</Text>;
}

function SettingsCard({ children }: { children: React.ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

function Divider() {
  return <View style={styles.divider} />;
}

function ToggleRow({
  label, description, value, onValueChange,
}: { label: string; description: string; value: boolean; onValueChange: (v: boolean) => void }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowDescription}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.background.elevated, true: `${colors.accent.primary}80` }}
        thumbColor={value ? colors.accent.primary : colors.text.tertiary}
      />
    </View>
  );
}

function SliderRow({
  label, description, value, min, max, step = 0.05, onValueChange, displayValue,
}: {
  label: string; description: string; value: number;
  min: number; max: number; step?: number;
  onValueChange: (v: number) => void; displayValue: string;
}) {
  const steps = Math.round((max - min) / step);
  const currentStep = Math.round((value - min) / step);

  return (
    <View style={styles.sliderRow}>
      <View style={styles.sliderHeader}>
        <View>
          <Text style={styles.rowLabel}>{label}</Text>
          <Text style={styles.rowDescription}>{description}</Text>
        </View>
        <Text style={[styles.rowLabel, { color: colors.accent.primary }]}>{displayValue}</Text>
      </View>
      <View style={styles.sliderTrack}>
        <View style={[styles.sliderFill, { width: `${(currentStep / steps) * 100}%` }]} />
      </View>
      <View style={styles.sliderButtons}>
        <TouchableOpacity
          onPress={() => onValueChange(Math.max(min, parseFloat((value - step).toFixed(2))))}
          style={styles.sliderBtn}
        >
          <Text style={styles.sliderBtnText}>−</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onValueChange(Math.min(max, parseFloat((value + step).toFixed(2))))}
          style={styles.sliderBtn}
        >
          <Text style={styles.sliderBtnText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function StepRow({
  label, description, value, min, max, step = 1, onDecrement, onIncrement,
}: {
  label: string; description: string; value: number;
  min: number; max: number; step?: number;
  onDecrement: () => void; onIncrement: () => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowDescription}>{description}</Text>
      </View>
      <View style={styles.stepper}>
        <TouchableOpacity
          onPress={onDecrement}
          disabled={value <= min}
          style={[styles.stepperBtn, value <= min && styles.stepperBtnDisabled]}
        >
          <Text style={styles.stepperBtnText}>−</Text>
        </TouchableOpacity>
        <Text style={styles.stepperValue}>{value}</Text>
        <TouchableOpacity
          onPress={onIncrement}
          disabled={value >= max}
          style={[styles.stepperBtn, value >= max && styles.stepperBtnDisabled]}
        >
          <Text style={styles.stepperBtnText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

function ActionRow({
  label, description, color, onPress, disabled,
}: { label: string; description: string; color: string; onPress: () => void; disabled?: boolean }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      style={[styles.row, disabled && { opacity: 0.45 }]}
    >
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color }]}>{label}</Text>
        <Text style={styles.rowDescription}>{description}</Text>
      </View>
      <Text style={[styles.rowLabel, { color }]}>›</Text>
    </TouchableOpacity>
  );
}

// ─── Helper ───────────────────────────────────────────────────────────────────

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  return `${Math.floor(diff / 3_600_000)} hr ago`;
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background.primary },
  safeArea: { flex: 1 },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.md },

  sectionHeader: {
    fontSize: typography.fontSize.xs, color: colors.text.tertiary,
    fontFamily: 'Inter_600SemiBold', letterSpacing: 0.8,
    textTransform: 'uppercase', marginTop: spacing['2xl'],
    marginBottom: spacing.sm, paddingHorizontal: spacing.sm,
  },
  card: {
    backgroundColor: colors.background.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1, borderColor: colors.border.secondary,
    overflow: 'hidden',
  },
  divider: { height: 1, backgroundColor: colors.border.secondary },

  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md,
  },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontSize: typography.fontSize.base, color: colors.text.primary, fontFamily: 'Inter_500Medium' },
  rowDescription: { fontSize: typography.fontSize.xs, color: colors.text.tertiary, fontFamily: 'Inter_400Regular' },
  infoValue: { fontSize: typography.fontSize.sm, color: colors.text.secondary, fontFamily: 'Inter_400Regular', textAlign: 'right', flexShrink: 1 },

  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepperBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.background.elevated,
    alignItems: 'center', justifyContent: 'center',
  },
  stepperBtnDisabled: { opacity: 0.35 },
  stepperBtnText: { fontSize: 18, color: colors.text.primary, lineHeight: 22 },
  stepperValue: { fontSize: typography.fontSize.base, color: colors.text.primary, fontFamily: 'Inter_600SemiBold', minWidth: 28, textAlign: 'center' },

  sliderRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  sliderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  sliderTrack: { height: 4, backgroundColor: colors.background.elevated, borderRadius: 2, overflow: 'hidden' },
  sliderFill: { height: '100%', backgroundColor: colors.accent.primary, borderRadius: 2 },
  sliderButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  sliderBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.background.elevated,
    alignItems: 'center', justifyContent: 'center',
  },
  sliderBtnText: { fontSize: 18, color: colors.text.primary, lineHeight: 22 },
});
