import React, { useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ListRenderItem,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { UpdateBanner } from '../../components/UpdateBanner';
import { MAX_RETENTION_DRAWS } from '../../services/api';
import { formatFullDate } from '../../services/dateFormat';
import { useDraws } from '../../services/DrawContext';
import { useTheme } from '../../theme/ThemeContext';
import { radius, spacing, ThemeColors } from '../../theme/tokens';
import { DrawHistoryItem } from '../../types/lottery';

interface DrawListCardProps {
  item: DrawHistoryItem;
  isLatest: boolean;
  colors: ThemeColors;
  onPress: (drawDate: string) => void;
}

const DrawListCard = React.memo(function DrawListCard({
  item,
  isLatest,
  colors,
  onPress,
}: DrawListCardProps) {
  return (
    <Pressable
      onPress={() => onPress(item.drawDate)}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: isLatest ? colors.primary : colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.cardBody}>
        <View style={styles.titleRow}>
          <Text style={[styles.lotteryName, { color: colors.text }]} numberOfLines={1}>
            {item.lotteryName}
          </Text>
          {isLatest && (
            <View
              style={[
                styles.latestPill,
                { backgroundColor: colors.successSurface },
              ]}
            >
              <Text style={[styles.latestText, { color: colors.success }]}>
                Latest
              </Text>
            </View>
          )}
        </View>

        <View style={styles.metaRow}>
          <View
            style={[
              styles.codeBadge,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.codeText, { color: colors.primary }]}>
              {item.drawCode}
            </Text>
          </View>
          <Text style={[styles.dateText, { color: colors.textSecondary }]}>
            {formatFullDate(item.drawDate)}
          </Text>
        </View>
      </View>

      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
});

export default function ResultsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const {
    history,
    selectedDraw,
    loading,
    refreshing,
    error,
    updateInfo,
    dismissUpdate,
    refresh,
  } = useDraws();

  const recentDraws = useMemo(() => {
    if (history.length > 0) {
      return history.slice(0, MAX_RETENTION_DRAWS);
    }
    if (selectedDraw) {
      return [
        {
          drawDate: selectedDraw.drawDate,
          drawCode: selectedDraw.drawCode,
          lotteryName: selectedDraw.lotteryName,
          file: `results/${selectedDraw.drawDate}.json`,
        },
      ];
    }
    return [];
  }, [history, selectedDraw]);

  const handleOpenDraw = useCallback(
    (drawDate: string) => {
      router.push({ pathname: '/result/[date]', params: { date: drawDate } });
    },
    [router]
  );

  const renderItem = useCallback<ListRenderItem<DrawHistoryItem>>(
    ({ item, index }) => (
      <DrawListCard
        item={item}
        isLatest={index === 0}
        colors={colors}
        onPress={handleOpenDraw}
      />
    ),
    [colors, handleOpenDraw]
  );

  const keyExtractor = useCallback((item: DrawHistoryItem) => item.drawDate, []);

  const listHeader = useMemo(
    () => (
      <View>
        {updateInfo && (
          <UpdateBanner update={updateInfo} onDismiss={dismissUpdate} />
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

        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>
          RECENT 7 DRAWS
        </Text>
      </View>
    ),
    [updateInfo, dismissUpdate, error, colors]
  );

  const listEmpty = useMemo(
    () =>
      loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textMuted }]}>
            Loading recent draws...
          </Text>
        </View>
      ) : (
        <View style={styles.centerBox}>
          <Text style={[styles.loadingText, { color: colors.textMuted }]}>
            No results available yet. Pull down to retry.
          </Text>
        </View>
      ),
    [loading, colors]
  );

  const listFooter = useMemo(
    () =>
      recentDraws.length > 0 ? (
        <Text style={[styles.footerNote, { color: colors.textMuted }]}>
          Tap any draw to view full prize numbers or scan a ticket. Always
          verify winning tickets with the official Kerala Government Gazette.
        </Text>
      ) : undefined,
    [recentDraws.length, colors.textMuted]
  );

  return (
    <FlatList
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      data={recentDraws}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={listEmpty}
      ListFooterComponent={listFooter}
      initialNumToRender={7}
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
  sectionHeader: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: spacing.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  cardBody: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  lotteryName: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  latestPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  latestText: {
    fontSize: 11,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 2,
  },
  codeBadge: {
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  codeText: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  dateText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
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
    marginTop: spacing.sm,
    lineHeight: 18,
  },
});
