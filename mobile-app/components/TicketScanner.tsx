import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  BarcodeScanningResult,
  CameraView,
  useCameraPermissions,
} from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { parseBarcodePayload } from '../services/matcher';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';

interface TicketScannerProps {
  onTicketDetected: (ticket: string) => void;
  onManualFallback: () => void;
  resetTrigger?: number;
}

const FRAME_HEIGHT = 92;

export function TicketScanner({
  onTicketDetected,
  onManualFallback,
  resetTrigger = 0,
}: TicketScannerProps) {
  const { colors } = useTheme();
  const [isFocused, setIsFocused] = useState(true);
  const [appState, setAppState] = useState<string>(AppState.currentState ?? 'active');
  const [permission, requestPermission] = useCameraPermissions();
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [locked, setLocked] = useState(false);
  const [qrHintVisible, setQrHintVisible] = useState(false);
  const [lastRawScan, setLastRawScan] = useState<{
    type: string;
    data: string;
    unrecognized: boolean;
  } | null>(null);

  const scanLockRef = useRef(false);
  const qrUnlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const laserAnim = useRef(new Animated.Value(0)).current;
  const isCameraActive = isFocused && appState === 'active';

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, [])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', setAppState);
    return () => sub.remove();
  }, []);

  // Reset scan lock when parent modal closes
  useEffect(() => {
    if (resetTrigger > 0) {
      scanLockRef.current = false;
      setLocked(false);
      setQrHintVisible(false);
    }
  }, [resetTrigger]);

  // Animated laser line loop when camera is active and unlocked
  useEffect(() => {
    if (!isCameraActive || locked) {
      laserAnim.stopAnimation();
      return;
    }

    laserAnim.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, {
          toValue: FRAME_HEIGHT - 12,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(laserAnim, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();

    return () => loop.stop();
  }, [isCameraActive, locked, laserAnim]);

  // Automatically turn off torch when leaving the tab or backgrounding the app
  useEffect(() => {
    if (!isCameraActive && torchEnabled) {
      setTorchEnabled(false);
    }
  }, [isCameraActive, torchEnabled]);

  useEffect(() => {
    return () => {
      setTorchEnabled(false);
      if (qrUnlockTimerRef.current) {
        clearTimeout(qrUnlockTimerRef.current);
      }
    };
  }, []);

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (scanLockRef.current) return;
    scanLockRef.current = true;
    setLocked(true);

    const isQr = result.type?.toLowerCase() === 'qr';
    const trimmedData = result.data.trim();
    const parsed = isQr ? null : parseBarcodePayload(trimmedData);
    const looksEncrypted =
      !parsed &&
      (trimmedData.length > 24 || /^[A-Fa-f0-9+/=]{16,}$/.test(trimmedData));

    if (isQr || looksEncrypted) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
        () => {}
      );
      setQrHintVisible(true);
      setLastRawScan({
        type: result.type,
        data: result.data,
        unrecognized: false,
      });

      if (qrUnlockTimerRef.current) {
        clearTimeout(qrUnlockTimerRef.current);
      }
      qrUnlockTimerRef.current = setTimeout(() => {
        scanLockRef.current = false;
        setLocked(false);
      }, 2500);
      return;
    }

    setQrHintVisible(false);
    Haptics.notificationAsync(
      parsed
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Warning
    ).catch(() => {});

    setLastRawScan({
      type: result.type,
      data: result.data,
      unrecognized: parsed === null,
    });

    if (parsed) {
      onTicketDetected(parsed);
    }
  };

  const handleScanAgain = () => {
    if (qrUnlockTimerRef.current) {
      clearTimeout(qrUnlockTimerRef.current);
    }
    scanLockRef.current = false;
    setLocked(false);
    setQrHintVisible(false);
    setLastRawScan(null);
  };

  if (!permission) {
    return (
      <View
        style={[
          styles.permissionBox,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.permissionText, { color: colors.textSecondary }]}>
          Checking camera permission...
        </Text>
      </View>
    );
  }

  if (!permission.granted) {
    const permanentlyDenied = !permission.canAskAgain;
    return (
      <View
        style={[
          styles.permissionBox,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Ionicons name="camera-outline" size={36} color={colors.primary} />
        <Text style={[styles.permissionTitle, { color: colors.text }]}>
          Camera Access Required
        </Text>
        <Text style={[styles.permissionText, { color: colors.textSecondary }]}>
          K Lottery uses your camera strictly on-device to scan Kerala Lottery
          ticket barcodes.
        </Text>
        <View style={styles.permissionActions}>
          {permanentlyDenied ? (
            <Pressable
              onPress={() => Linking.openSettings()}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text
                style={[styles.primaryBtnText, { color: colors.primaryText }]}
              >
                Open Settings
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={requestPermission}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text
                style={[styles.primaryBtnText, { color: colors.primaryText }]}
              >
                Grant Permission
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={onManualFallback}
            style={[styles.secondaryBtn, { borderColor: colors.border }]}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
              Type Manually
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const bracketColor = qrHintVisible
    ? colors.warning
    : locked
      ? colors.success
      : colors.accent;

  return (
    <View style={styles.wrapper}>
      <View style={styles.cameraContainer}>
        {isCameraActive ? (
          <CameraView
            style={styles.camera}
            facing="back"
            enableTorch={torchEnabled}
            barcodeScannerSettings={{
              barcodeTypes: [
                'code128',
                'code39',
                'codabar',
                'itf14',
                'ean13',
                'ean8',
                'qr',
              ],
            }}
            onBarcodeScanned={locked ? undefined : handleBarcodeScanned}
          />
        ) : (
          <View style={styles.pausedCamera}>
            <Ionicons name="camera-outline" size={32} color="#94A3B8" />
            <Text style={styles.pausedText}>Camera paused</Text>
          </View>
        )}

        <View style={styles.overlay} pointerEvents="none">
          <View style={styles.scanFrame}>
            {/* Glowing corner brackets */}
            <View
              style={[
                styles.corner,
                styles.cornerTL,
                { borderColor: bracketColor },
              ]}
            />
            <View
              style={[
                styles.corner,
                styles.cornerTR,
                { borderColor: bracketColor },
              ]}
            />
            <View
              style={[
                styles.corner,
                styles.cornerBL,
                { borderColor: bracketColor },
              ]}
            />
            <View
              style={[
                styles.corner,
                styles.cornerBR,
                { borderColor: bracketColor },
              ]}
            />

            {/* Animated scanning laser line */}
            {isCameraActive && !locked && (
              <Animated.View
                style={[
                  styles.laserLine,
                  {
                    backgroundColor: colors.accent,
                    transform: [{ translateY: laserAnim }],
                  },
                ]}
              />
            )}
          </View>

          <Text style={styles.overlayHint}>
            {qrHintVisible
              ? 'Flip ticket to scan front barcode'
              : locked
                ? 'Scan captured'
                : 'Align the front-side barcode inside the frame'}
          </Text>
        </View>

        {isCameraActive && (
          <View style={styles.topControls}>
            <Pressable
              onPress={() => setTorchEnabled((prev) => !prev)}
              style={styles.iconPill}
            >
              <Ionicons
                name={torchEnabled ? 'flash' : 'flash-off'}
                size={18}
                color="#FFFFFF"
              />
              <Text style={styles.pillText}>
                {torchEnabled ? 'Torch On' : 'Torch Off'}
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Visual Front-Ticket Placement Guide */}
      <View
        style={[
          styles.guideCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View
          style={[
            styles.miniTicket,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={[styles.miniTicketHeader, { backgroundColor: colors.border }]} />
          <View style={[styles.miniTicketLine, { backgroundColor: colors.border }]} />
          <View
            style={[
              styles.miniBarcodeHighlight,
              {
                borderColor: colors.primary,
                backgroundColor: colors.background,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="barcode"
              size={22}
              color={colors.primary}
            />
          </View>
        </View>

        <View style={styles.guideTextWrap}>
          <Text style={[styles.guideTitle, { color: colors.text }]}>
            Front-Side Barcode
          </Text>
          <Text style={[styles.guideSubtitle, { color: colors.textSecondary }]}>
            Point camera at the front-side barcode (bottom of ticket)
          </Text>
        </View>
      </View>

      {qrHintVisible && (
        <View
          style={[
            styles.qrHintBox,
            {
              backgroundColor: colors.warningSurface,
              borderColor: colors.warning,
            },
          ]}
        >
          <Ionicons
            name="information-circle-outline"
            size={20}
            color={colors.warning}
          />
          <Text style={[styles.qrHintText, { color: colors.warning }]}>
            Back-side QR is encrypted for official verification. Please flip the
            ticket and scan the front Barcode.
          </Text>
        </View>
      )}

      <View style={styles.bottomControls}>
        {locked && (
          <Pressable
            onPress={handleScanAgain}
            style={[
              styles.primaryBtn,
              { backgroundColor: colors.primary, flex: 1 },
            ]}
          >
            <Ionicons name="refresh" size={16} color={colors.primaryText} />
            <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
              Scan Again
            </Text>
          </Pressable>
        )}
        <Pressable
          onPress={onManualFallback}
          style={[styles.secondaryBtn, { borderColor: colors.border, flex: 1 }]}
        >
          <Ionicons name="keypad-outline" size={16} color={colors.text} />
          <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
            Type Manually
          </Text>
        </Pressable>
      </View>

      <View
        style={[
          styles.debugRow,
          { borderColor: colors.border, backgroundColor: colors.surface },
        ]}
      >
        <Text style={[styles.debugLabel, { color: colors.textSecondary }]}>
          Barcode Debug Mode
        </Text>
        <Switch
          value={debugMode}
          onValueChange={setDebugMode}
          trackColor={{ false: colors.border, true: colors.primary }}
        />
      </View>

      {lastRawScan && (debugMode || lastRawScan.unrecognized) && (
        <View
          style={[
            styles.debugBox,
            {
              backgroundColor: lastRawScan.unrecognized
                ? colors.warningSurface
                : colors.surfaceElevated,
              borderColor: lastRawScan.unrecognized
                ? colors.warning
                : colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.debugTitle,
              { color: lastRawScan.unrecognized ? colors.warning : colors.text },
            ]}
          >
            {lastRawScan.unrecognized
              ? 'Unrecognized Barcode Format — Raw Payload'
              : 'Raw Barcode Debug Output'}
          </Text>
          <Text
            style={[styles.debugMono, { color: colors.textSecondary }]}
            selectable
          >
            Type: {lastRawScan.type}
            {'\n'}
            Data: {lastRawScan.data}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  cameraContainer: {
    height: 260,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000000',
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  pausedCamera: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
  },
  pausedText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  scanFrame: {
    width: '88%',
    height: FRAME_HEIGHT,
    position: 'relative',
    padding: 4,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  corner: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderWidth: 3,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderTopLeftRadius: 6,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
    borderTopRightRadius: 6,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderRightWidth: 0,
    borderTopWidth: 0,
    borderBottomLeftRadius: 6,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderBottomRightRadius: 6,
  },
  laserLine: {
    height: 2,
    width: '100%',
    borderRadius: 2,
    opacity: 0.9,
  },
  overlayHint: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  topControls: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  pillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  guideCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  miniTicket: {
    width: 48,
    height: 58,
    borderWidth: 1,
    borderRadius: 6,
    padding: 4,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  miniTicketHeader: {
    width: '80%',
    height: 5,
    borderRadius: 2,
  },
  miniTicketLine: {
    width: '60%',
    height: 4,
    borderRadius: 2,
  },
  miniBarcodeHighlight: {
    width: '100%',
    height: 24,
    borderWidth: 1.5,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideTextWrap: {
    flex: 1,
    gap: 2,
  },
  guideTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  guideSubtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  bottomControls: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radius.md,
  },
  primaryBtnText: {
    fontWeight: '700',
    fontSize: 14,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontWeight: '600',
    fontSize: 14,
  },
  permissionBox: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  permissionTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 4,
  },
  permissionText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  permissionActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  debugRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  debugLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  debugBox: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  debugTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  debugMono: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  qrHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  qrHintText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
});
