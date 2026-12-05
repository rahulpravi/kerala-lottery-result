import React, { useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  ListRenderItem,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PrizeCard } from '../../components/PrizeCard';
import { UpdateBanner } from '../../components/UpdateBanner';
import { MAX_RETENTION_DRAWS } from '../../services/api';
import { useDraws } from '../../services/DrawContext';
import { useTheme } from '../../theme/ThemeContext';
import { radius, spacing, ThemeColors } from '../../theme/tokens';
import { DrawHistoryItem, PrizeTier } from '../../types/lottery';

interface HistoryChipProps {
  item: DrawHistoryItem;
  active: boolean;
  colors: ThemeColors;
  onSelect: (item: DrawHistoryItem) => void;
}

const HistoryChip = React.memo(function HistoryChip({
  item,
  active,
  colors,
  onSelect,
}: HistoryChipProps) {
  return (
    <Pressable
      onPress={() => onSelect(item)}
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
});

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

  const handleOpenPdf = useCallback(() => {
    if (selectedDraw?.pdfUrl) {
      Linking.openURL(selectedDraw.pdfUrl);
    }
  }, [selectedDraw?.pdfUrl]);

  const renderHistoryItem = useCallback<ListRenderItem<DrawHistoryItem>>(
    ({ item }) => (
      <HistoryChip
        item={item}
        active={selectedDraw?.drawDate === item.drawDate}
        colors={colors}
        onSelect={selectDraw}
      />
    ),
    [selectedDraw?.drawDate, colors, selectDraw]
  );

  const historyKeyExtractor = useCallback(
    (item: DrawHistoryItem) => item.drawDate,
    []
  );

  const renderPrizeItem = useCallback<ListRenderItem<PrizeTier>>(
    ({ item }) => <PrizeCard prize={item} />,
    []
  );

  const prizeKeyExtractor = useCallback(
    (item: PrizeTier) => `${item.tier}-${item.amount}`,
    []
  );

  const visibleHistory = useMemo(
    () => history.slice(0, MAX_RETENTION_DRAWS),
    [history]
  );

  const listHeader = useMemo(
    () => (
      <View>
        {updateInfo && (
          <UpdateBanner update={updateInfo} onDismiss={dismissUpdate} />
        )}

        {visibleHistory.length > 0 && (
          <FlatList
            horizontal
            data={visibleHistory}
            renderItem={renderHistoryItem}
            keyExtractor={historyKeyExtractor}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.historyRow}
            initialNumToRender={7}
            maxToRenderPerBatch={7}
            removeClippedSubviews
          />
        )}

        {error && (
          <View
            style={[
              styles.errorBanner,
              {
                backgroundColor: colors.dangerSurface,
                borderColor: colors.danger,
              },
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
                onPress={handleOpenPdf}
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
        ) : (
          <View style={styles.centerBox}>
            <Text style={[styles.loadingText, { color: colors.textMuted }]}>
              No results available yet. Pull down to retry.
            </Text>
          </View>
        )}
      </View>
    ),
    [
      updateInfo,
      dismissUpdate,
      visibleHistory,
      renderHistoryItem,
      historyKeyExtractor,
      error,
      colors,
      loading,
      selectedDraw,
      handleOpenPdf,
    ]
  );

  const listFooter = useMemo(
    () =>
      selectedDraw ? (
        <Text style={[styles.footerNote, { color: colors.textMuted }]}>
          Unofficial result viewer. Always verify winning tickets against the
          official Kerala Government Gazette.
        </Text>
      ) : undefined,
    [selectedDraw, colors.textMuted]
  );

  return (
    <FlatList
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      data={selectedDraw?.prizes ?? []}
      renderItem={renderPrizeItem}
      keyExtractor={prizeKeyExtractor}
      ListHeaderComponent={listHeader}
      ListFooterComponent={listFooter}
      initialNumToRender={5}
      maxToRenderPerBatch={4}
      windowSize={5}
      removeClippedSubviews
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.primary}
        />
      }
    />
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
