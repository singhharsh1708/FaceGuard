/**
 * FaceGuard Camera View Component
 * 
 * Wraps react-native-vision-camera with face detection overlay.
 * Shows a circular guide for face positioning and real-time detection feedback.
 */

import React, { useCallback, useRef, useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Dimensions,
  Platform,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  withSequence,
  Easing,
  interpolateColor,
  FadeIn,
  FadeOut,
} from 'react-native-reanimated';
import { colors, typography, spacing } from '@/theme/colors';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const GUIDE_SIZE = SCREEN_WIDTH * 0.7;

interface CameraViewProps {
  /** Whether to show the face guide overlay */
  showGuide?: boolean;
  /** Status text to display below the guide */
  statusText?: string;
  /** Color of the guide ring */
  guideColor?: string;
  /** Whether face is detected */
  faceDetected?: boolean;
  /** Whether the camera is active */
  isActive?: boolean;
  /** Children to render over the camera */
  children?: React.ReactNode;
}

/**
 * CameraView - Camera component with face detection overlay
 * 
 * For the prototype, this uses a simulated camera view.
 * In production, this wraps react-native-vision-camera with
 * frame processors for real-time face detection.
 */
export function CameraView({
  showGuide = true,
  statusText = 'Position your face in the circle',
  guideColor,
  faceDetected = false,
  isActive = true,
  children,
}: CameraViewProps) {
  // Animation values
  const pulseScale = useSharedValue(1);
  const rotateValue = useSharedValue(0);
  const scanLineY = useSharedValue(0);

  // Pulsing animation for the guide ring
  useEffect(() => {
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        withTiming(1.0, { duration: 1200, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, []);

  // Rotation animation for scanning effect
  useEffect(() => {
    rotateValue.value = withRepeat(
      withTiming(360, { duration: 4000, easing: Easing.linear }),
      -1,
      false
    );
  }, []);

  // Scan line animation
  useEffect(() => {
    scanLineY.value = withRepeat(
      withSequence(
        withTiming(GUIDE_SIZE * 0.8, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 2000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, []);

  const ringColor = guideColor || (faceDetected ? colors.scanner.ringActive : colors.scanner.ring);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
  }));

  const rotateStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotateValue.value}deg` }],
  }));

  const scanLineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanLineY.value }],
    opacity: faceDetected ? 0 : 0.6,
  }));

  return (
    <View style={styles.container}>
      {/* Camera Preview (simulated for prototype) */}
      <View style={styles.cameraPreview}>
        {/* Dark gradient overlay */}
        <View style={styles.darkOverlay} />

        {/* Corner markers */}
        <View style={[styles.cornerMarker, styles.topLeft]} />
        <View style={[styles.cornerMarker, styles.topRight]} />
        <View style={[styles.cornerMarker, styles.bottomLeft]} />
        <View style={[styles.cornerMarker, styles.bottomRight]} />

        {/* Face guide circle */}
        {showGuide && (
          <View style={styles.guideContainer}>
            {/* Outer pulsing ring */}
            <Animated.View
              style={[
                styles.outerRing,
                pulseStyle,
                {
                  borderColor: ringColor,
                  shadowColor: ringColor,
                },
              ]}
            />

            {/* Rotating scanner ring */}
            <Animated.View style={[styles.scannerRing, rotateStyle]}>
              <View
                style={[
                  styles.scannerArc,
                  { borderColor: ringColor },
                ]}
              />
            </Animated.View>

            {/* Inner guide circle */}
            <View
              style={[
                styles.innerRing,
                { borderColor: `${ringColor}40` },
              ]}
            >
              {/* Scan line */}
              <Animated.View
                style={[
                  styles.scanLine,
                  scanLineStyle,
                  { backgroundColor: `${ringColor}30` },
                ]}
              />

              {/* Face icon placeholder */}
              {!faceDetected && (
                <Animated.View
                  entering={FadeIn.duration(300)}
                  exiting={FadeOut.duration(300)}
                  style={styles.faceIconContainer}
                >
                  <Text style={styles.faceIcon}>👤</Text>
                </Animated.View>
              )}

              {/* Face detected indicator */}
              {faceDetected && (
                <Animated.View
                  entering={FadeIn.duration(300)}
                  style={styles.faceDetectedContainer}
                >
                  <View style={[styles.faceDetectedDot, { backgroundColor: ringColor }]} />
                </Animated.View>
              )}
            </View>
          </View>
        )}

        {/* Status text */}
        {statusText && (
          <View style={styles.statusContainer}>
            <View style={styles.statusBadge}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: faceDetected
                      ? colors.status.success
                      : colors.accent.primary,
                  },
                ]}
              />
              <Text style={styles.statusText}>{statusText}</Text>
            </View>
          </View>
        )}

        {/* Children overlay */}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  cameraPreview: {
    flex: 1,
    backgroundColor: '#0D1117',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  darkOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10, 14, 26, 0.3)',
  },

  // Corner markers
  cornerMarker: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: colors.accent.primary,
  },
  topLeft: {
    top: 60,
    left: 20,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 8,
  },
  topRight: {
    top: 60,
    right: 20,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 8,
  },
  bottomLeft: {
    bottom: 120,
    left: 20,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 8,
  },
  bottomRight: {
    bottom: 120,
    right: 20,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 8,
  },

  // Guide circle
  guideContainer: {
    width: GUIDE_SIZE,
    height: GUIDE_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  outerRing: {
    position: 'absolute',
    width: GUIDE_SIZE,
    height: GUIDE_SIZE,
    borderRadius: GUIDE_SIZE / 2,
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
  },
  scannerRing: {
    position: 'absolute',
    width: GUIDE_SIZE - 8,
    height: GUIDE_SIZE - 8,
    borderRadius: (GUIDE_SIZE - 8) / 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scannerArc: {
    position: 'absolute',
    top: 0,
    width: GUIDE_SIZE - 8,
    height: GUIDE_SIZE - 8,
    borderRadius: (GUIDE_SIZE - 8) / 2,
    borderWidth: 3,
    borderColor: 'transparent',
    borderTopColor: undefined, // Will be set by prop
    borderTopWidth: 3,
  },
  innerRing: {
    width: GUIDE_SIZE - 20,
    height: GUIDE_SIZE - 20,
    borderRadius: (GUIDE_SIZE - 20) / 2,
    borderWidth: 1,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  scanLine: {
    position: 'absolute',
    top: 0,
    left: '10%',
    right: '10%',
    height: 2,
    borderRadius: 1,
  },

  // Face icon
  faceIconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  faceIcon: {
    fontSize: 48,
    opacity: 0.3,
  },
  faceDetectedContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  faceDetectedDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },

  // Status
  statusContainer: {
    position: 'absolute',
    bottom: 140,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 20,
    backgroundColor: 'rgba(10, 14, 26, 0.8)',
    borderWidth: 1,
    borderColor: colors.border.primary,
    gap: spacing.sm,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    color: colors.text.secondary,
    fontSize: typography.fontSize.sm,
  },
});
