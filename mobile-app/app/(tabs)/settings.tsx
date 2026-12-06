import React, { useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { ThemeToggle } from '../../components/ThemeToggle';
import { checkForAppUpdate } from '../../services/updateChecker';
import { useTheme } from '../../theme/ThemeContext';
import { radius, spacing } from '../../theme/tokens';

async function openSafeUrl(url: string): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    // Ignore inability to open external URL
  }
}

export default function SettingsScreen() {
  const { colors } = useTheme();
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  const handleCheckUpdates = async () => {
    setUpdateStatus('Checking for updates...');
    const res = await checkForAppUpdate();
    if (!res) {
      setUpdateStatus('Could not reach update server. Please try again later.');
      return;
    }
    if (res.hasUpdate) {
      setUpdateStatus(`Update v${res.latestVersion} available on GitHub Releases.`);
      openSafeUrl(res.downloadUrl);
    } else {
      setUpdateStatus(`You are on the latest version (v${res.currentVersion}).`);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <View
        style={[
          styles.section,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Appearance
        </Text>
        <ThemeToggle />
      </View>

      <View
        style={[
          styles.section,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          App Updates
        </Text>
        <Text style={[styles.metaText, { color: colors.textSecondary }]}>
          Installed Version: v{appVersion}
        </Text>
        <Pressable
          onPress={handleCheckUpdates}
          style={[styles.actionBtn, { backgroundColor: colors.primary }]}
        >
          <Ionicons
            name="cloud-download-outline"
            size={18}
            color={colors.primaryText}
          />
          <Text style={[styles.actionBtnText, { color: colors.primaryText }]}>
            Check for Updates
          </Text>
        </Pressable>
        {updateStatus && (
          <Text style={[styles.statusNote, { color: colors.textMuted }]}>
            {updateStatus}
          </Text>
        )}
      </View>

      <View
        style={[
          styles.section,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Official Data Sources
        </Text>
        <Pressable
          onPress={() => openSafeUrl('https://www.lotteryagent.kerala.gov.in/')}
          style={[styles.linkRow, { borderColor: colors.border }]}
        >
          <Text style={[styles.linkText, { color: colors.primary }]}>
            Kerala Lottery Official Portal
          </Text>
          <Ionicons name="open-outline" size={16} color={colors.primary} />
        </Pressable>
        <Pressable
          onPress={() =>
            openSafeUrl('https://www.lotteryagent.kerala.gov.in/result/public/')
          }
          style={[styles.linkRow, { borderColor: colors.border }]}
        >
          <Text style={[styles.linkText, { color: colors.primary }]}>
            Official Public Results
          </Text>
          <Ionicons name="open-outline" size={16} color={colors.primary} />
        </Pressable>

        <Text style={[styles.disclaimer, { color: colors.textSecondary }]}>
          K Lottery is an independent, ad-free app and is not affiliated with
          the Government of Kerala or the Directorate of Kerala State Lotteries.
          Always cross-check winning tickets with the official Kerala State
          Lotteries portal or Government Gazette.
        </Text>
        <Text style={[styles.disclaimer, { color: colors.textMuted }]}>
          Zero ads • Zero analytics • Camera barcode scanning runs 100%
          on-device.
        </Text>
      </View>

      <View
        style={[
          styles.section,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Developer & Support
        </Text>
        <Pressable
          onPress={() => openSafeUrl('https://t.me/drdevil143')}
          style={[styles.linkRow, { borderColor: colors.border }]}
        >
          <View style={styles.contactLeft}>
            <Ionicons
              name="paper-plane-outline"
              size={18}
              color={colors.primary}
            />
            <View>
              <Text style={[styles.contactLabel, { color: colors.text }]}>
                Telegram
              </Text>
              <Text style={[styles.contactHandle, { color: colors.primary }]}>
                @drdevil143
              </Text>
            </View>
          </View>
          <Ionicons name="open-outline" size={16} color={colors.primary} />
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xl * 2,
  },
  section: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  metaText: {
    fontSize: 14,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: radius.md,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusNote: {
    fontSize: 13,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    marginRight: spacing.sm,
  },
  contactLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  contactLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  contactHandle: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 1,
  },
  disclaimer: {
    fontSize: 13,
    lineHeight: 20,
  },
});
