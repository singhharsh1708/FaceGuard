/**
 * FaceGuard – Root Layout
 *
 * Handles:
 * - Dark theme StatusBar
 * - Stack navigator with custom header styling
 * - Inter font loading via @expo-google-fonts/inter
 * - Splash screen management
 * - Background colour set to #0A0E1A
 */

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { colors } from '@/theme/colors';
import { initDatabase } from '@/services/database';
import { startSyncService, stopSyncService } from '@/services/syncService';

// Prevent splash screen from auto-hiding until fonts are loaded
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // ── Font loading ──────────────────────────────────────────
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  // Initialise SQLite database and sync service once at app startup
  useEffect(() => {
    initDatabase()
      .then(() => startSyncService())
      .catch((err) => console.error('[App] Startup error:', err));
    return () => stopSyncService();
  }, []);

  // Hide splash once fonts are ready (or failed – use system fallback)
  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  // Wait for fonts before rendering the navigator
  if (!fontsLoaded && !fontError) {
    return (
      <View style={styles.loading}>
        <StatusBar style="light" />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* Light-content status bar for dark background */}
      <StatusBar style="light" />

      <Stack
        screenOptions={{
          // ── Header styling ────────────────────────────────
          headerStyle: {
            backgroundColor: colors.background.primary,
          },
          headerTintColor: colors.text.primary,
          headerTitleStyle: {
            fontFamily: 'Inter_600SemiBold',
            fontSize: 18,
            color: colors.text.primary,
          },
          headerShadowVisible: false,

          // ── Content styling ───────────────────────────────
          contentStyle: {
            backgroundColor: colors.background.primary,
          },

          // ── Animation ─────────────────────────────────────
          animation: 'slide_from_right',
        }}
      >
        {/* Home / Dashboard */}
        <Stack.Screen
          name="index"
          options={{
            headerShown: false, // Dashboard has its own custom header
          }}
        />

        {/* Enroll Face */}
        <Stack.Screen
          name="enroll"
          options={{
            title: 'Enroll New User',
            headerBackTitle: 'Back',
          }}
        />

        {/* Verify Identity */}
        <Stack.Screen
          name="verify"
          options={{
            title: 'Verify Identity',
            headerBackTitle: 'Back',
            headerTransparent: true,
          }}
        />

        {/* Attendance History */}
        <Stack.Screen
          name="attendance"
          options={{
            title: 'Attendance',
            headerBackTitle: 'Back',
          }}
        />

        {/* Settings */}
        <Stack.Screen
          name="settings"
          options={{
            title: 'Settings',
            headerBackTitle: 'Back',
          }}
        />
      </Stack>
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  loading: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
});
