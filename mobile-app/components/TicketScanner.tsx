import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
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
import { Ionicons } from '@expo/vector-icons';
import { parseBarcodePayload } from '../services/matcher';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';

interface TicketScannerProps {
  onTicketDetected: (ticket: string) => void;
  onManualFallback: () => void;
}

export function TicketScanner({
  onTicketDetected,
  onManualFallback,
}: TicketScannerProps) {
  const { colors } = useTheme();
  const [isFocused, setIsFocused] = useState(true);
  const [appState, setAppState] = useState<string>(AppState.currentState ?? 'active');
  const [permission, requestPermission] = useCameraPermissions();
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [locked, setLocked] = useState(false);
  const [lastRawScan, setLastRawScan] = useState<{
    type: string;
    data: string;
    unrecognized: boolean;
  } | null>(null);

  const scanLockRef = useRef(false);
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

  // Automatically turn off torch when leaving the tab or backgrounding the app
  useEffect(() => {
    if (!isCameraActive && torchEnabled) {
      setTorchEnabled(false);
    }
  }, [isCameraActive, torchEnabled]);

  useEffect(() => {
    return () => {
      setTorchEnabled(false);
    };
  }, []);

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (scanLockRef.current) return;
    scanLockRef.current = true;
    setLocked(true);

    const parsed = parseBarcodePayload(result.data);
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
    scanLockRef.current = false;
    setLocked(false);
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
                'itf14',
                'ean13',
                'qr',
                'pdf417',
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
          <View
            style={[
              styles.scanFrame,
              { borderColor: locked ? colors.success : '#FFFFFF' },
            ]}
          />
          <Text style={styles.overlayHint}>
            {locked ? 'Scan captured' : 'Align ticket barcode inside the frame'}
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
    gap: spacing.md,
  },
  cameraContainer: {
    height: 290,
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
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  scanFrame: {
    width: '78%',
    height: 120,
    borderWidth: 2,
    borderRadius: radius.md,
    backgroundColor: 'transparent',
  },
  overlayHint: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
    backgroundColor: 'rgba(0,0,0,0.55)',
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
});
