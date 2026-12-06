import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  ListRenderItem,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { PrizeCard } from '../../components/PrizeCard';
import { fetchDrawByDate } from '../../services/api';
import { formatFullDate } from '../../services/dateFormat';
import { useDraws } from '../../services/DrawContext';
import { useTheme } from '../../theme/ThemeContext';
import { radius, spacing } from '../../theme/tokens';
import { DrawResult, PrizeTier } from '../../types/lottery';

export default function ResultDetailScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { selectedDraw, history, selectDraw } = useDraws();

  const [draw, setDraw] = useState<DrawResult | null>(() =>
    selectedDraw?.drawDate === date ? selectedDraw : null
  );
  const [loading, setLoading] = useState(!draw);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!date) return;
    if (selectedDraw?.drawDate === date) {
      setDraw(selectedDraw);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    const historyItem = history.find((h) => h.drawDate === date);

    fetchDrawByDate(date, historyItem?.file)
      .then((res) => {
        if (!cancelled) {
          setDraw(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : `Unable to load draw for ${date}.`
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [date, selectedDraw, history]);

  const handleScanLottery = useCallback(async () => {
    if (!draw) return;
    const historyItem = history.find((h) => h.drawDate === draw.drawDate) ?? {
      drawDate: draw.drawDate,
      drawCode: draw.drawCode,
      lotteryName: draw.lotteryName,
      file: `results/${draw.drawDate}.json`,
    };
    await selectDraw(historyItem);
    router.navigate({
      pathname: '/(tabs)/check',
      params: { mode: 'scan', date: draw.drawDate },
    });
  }, [draw, history, selectDraw, router]);

  const handleOpenPdf = useCallback(() => {
    if (draw?.pdfUrl) {
      Linking.openURL(draw.pdfUrl);
    }
  }, [draw?.pdfUrl]);

  const renderPrizeItem = useCallback<ListRenderItem<PrizeTier>>(
    ({ item }) => <PrizeCard prize={item} />,
    []
  );

  const prizeKeyExtractor = useCallback(
    (item: PrizeTier) => `${item.tier}-${item.amount}`,
    []
  );

  const listHeader = useMemo(() => {
    if (!draw) return undefined;
    return (
      <View style={styles.headerWrapper}>
        <View
          style={[
            styles.drawHeaderCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.drawTitleRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.lotteryName, { color: colors.text }]}>
                {draw.lotteryName}
              </Text>
              <Text style={[styles.drawMeta, { color: colors.textSecondary }]}>
                Draw {draw.drawCode} • {formatFullDate(draw.drawDate)}
              </Text>
            </View>
            <Pressable
              onPress={handleOpenPdf}
              style={[styles.pdfBtn, { borderColor: colors.border }]}
            >
              <Ionicons
                name="document-text-outline"
                size={16}
                color={colors.textSecondary}
              />
              <Text style={[styles.pdfBtnText, { color: colors.textSecondary }]}>
                Official PDF
              </Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={handleScanLottery}
          style={[styles.scanCtaBtn, { backgroundColor: colors.primary }]}
        >
          <MaterialCommunityIcons
            name="barcode-scan"
            size={20}
            color={colors.primaryText}
          />
          <Text style={[styles.scanCtaText, { color: colors.primaryText }]}>
            Scan Lottery
          </Text>
        </Pressable>
      </View>
    );
  }, [draw, colors, handleOpenPdf, handleScanLottery]);

  const listFooter = useMemo(
    () =>
      draw ? (
        <Text style={[styles.footerNote, { color: colors.textMuted }]}>
          Unofficial result viewer. Always verify winning tickets against the
          official Kerala Government Gazette.
        </Text>
      ) : undefined,
    [draw, colors.textMuted]
  );

  if (loading) {
    return (
      <View style={[styles.centerBox, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textMuted }]}>
          Loading draw results...
        </Text>
      </View>
    );
  }

  if (error || !draw) {
    return (
      <View style={[styles.centerBox, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.danger }]}>
          {error ?? 'Draw result not found.'}
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      data={draw.prizes}
      renderItem={renderPrizeItem}
      keyExtractor={prizeKeyExtractor}
      ListHeaderComponent={listHeader}
      ListFooterComponent={listFooter}
      initialNumToRender={5}
      maxToRenderPerBatch={4}
      windowSize={5}
      removeClippedSubviews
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
  headerWrapper: {
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  drawHeaderCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  drawTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  lotteryName: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  drawMeta: {
    fontSize: 13,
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
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  pdfBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scanCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.md,
    paddingVertical: 14,
  },
  scanCtaText: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  loadingText: {
    fontSize: 14,
  },
  errorText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  footerNote: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: spacing.md,
    lineHeight: 18,
  },
});
