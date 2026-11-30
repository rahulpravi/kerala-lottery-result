import React from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PrizeCard } from '../../components/PrizeCard';
import { UpdateBanner } from '../../components/UpdateBanner';
import { useDraws } from '../../services/DrawContext';
import { useTheme } from '../../theme/ThemeContext';
import { radius, spacing } from '../../theme/tokens';

export default function ResultsScreen() {
  const { colors } = useTheme();
  const {
    selectedDraw,
    history,
    loading,
    refreshing,
    error,
    updateInfo,
    dismissUpdate,
    refresh,
    selectDraw,
  } = useDraws();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.primary}
        />
      }
    >
      {updateInfo && (
        <UpdateBanner update={updateInfo} onDismiss={dismissUpdate} />
      )}

      {history.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.historyRow}
        >
          {history.map((item) => {
            const active = selectedDraw?.drawDate === item.drawDate;
            return (
              <Pressable
                key={item.drawDate}
                onPress={() => selectDraw(item)}
                style={[
                  styles.historyChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.historyDate,
                    { color: active ? colors.primaryText : colors.text },
                  ]}
                >
                  {item.drawDate}
                </Text>
                <Text
                  style={[
                    styles.historyCode,
                    {
                      color: active ? colors.primaryText : colors.textMuted,
                    },
                  ]}
                >
                  {item.drawCode}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {error && (
        <View
          style={[
            styles.errorBanner,
            { backgroundColor: colors.dangerSurface, borderColor: colors.danger },
          ]}
        >
          <Text style={[styles.errorText, { color: colors.danger }]}>
            {error}
          </Text>
        </View>
      )}

      {loading && !selectedDraw ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textMuted }]}>
            Loading latest draw...
          </Text>
        </View>
      ) : selectedDraw ? (
        <>
          <View
            style={[
              styles.drawHeaderCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.drawTitleRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.lotteryName, { color: colors.text }]}>
                  {selectedDraw.lotteryName}
                </Text>
                <Text style={[styles.drawMeta, { color: colors.textSecondary }]}>
                  Draw {selectedDraw.drawCode} • {selectedDraw.drawDate}
                </Text>
              </View>
              <Pressable
                onPress={() => Linking.openURL(selectedDraw.pdfUrl)}
                style={[styles.pdfBtn, { borderColor: colors.primary }]}
              >
                <Ionicons
                  name="document-text-outline"
                  size={16}
                  color={colors.primary}
                />
                <Text style={[styles.pdfBtnText, { color: colors.primary }]}>
                  Official PDF
                </Text>
              </Pressable>
            </View>
          </View>

          {selectedDraw.prizes.map((prize) => (
            <PrizeCard key={`${prize.tier}-${prize.amount}`} prize={prize} />
          ))}

          <Text style={[styles.footerNote, { color: colors.textMuted }]}>
            Unofficial result viewer. Always verify winning tickets against the
            official Kerala Government Gazette.
          </Text>
        </>
      ) : (
        <View style={styles.centerBox}>
          <Text style={[styles.loadingText, { color: colors.textMuted }]}>
            No results available yet. Pull down to retry.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl * 2,
  },
  historyRow: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  historyChip: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  historyDate: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  historyCode: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  drawHeaderCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  drawTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  lotteryName: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  drawMeta: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pdfBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: spacing.md,
  },
  loadingText: {
    fontSize: 14,
  },
  footerNote: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: spacing.md,
    lineHeight: 18,
  },
});
