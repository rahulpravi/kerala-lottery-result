import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  ListRenderItem,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ResultModal } from '../../components/ResultModal';
import { SearchBar } from '../../components/SearchBar';
import { TicketScanner } from '../../components/TicketScanner';
import { MAX_RETENTION_DRAWS } from '../../services/api';
import {
  formatCheckedTimestamp,
  formatFullDate,
  formatShortDate,
} from '../../services/dateFormat';
import { useDraws } from '../../services/DrawContext';
import {
  formatINR,
  matchTicketAgainstDraw,
  normalizeTicketInput,
} from '../../services/matcher';
import { useTheme } from '../../theme/ThemeContext';
import { radius, spacing, ThemeColors } from '../../theme/tokens';
import { DrawHistoryItem, DrawResult } from '../../types/lottery';

function hasSeriesMismatch(rawQuery: string, draw: DrawResult | null): boolean {
  if (!draw) return false;
  const compact = normalizeTicketInput(rawQuery);
  const m = compact.match(/^([A-Z]{2})\d{6}$/);
  if (!m) return false;

  const inputSeries = m[1];
  const knownSeries = new Set<string>();
  const knownFirstLetters = new Set<string>();

  for (const prize of draw.prizes) {
    if (prize.matchType !== 'full') continue;
    for (const num of prize.numbers) {
      const norm = normalizeTicketInput(num);
      const pm = norm.match(/^([A-Z]{2})\d{6}$/);
      if (pm) {
        knownSeries.add(pm[1]);
        knownFirstLetters.add(pm[1][0]);
      }
    }
  }

  if (knownFirstLetters.size === 0) return false;
  if (knownSeries.has(inputSeries)) return false;
  return !knownFirstLetters.has(inputSeries[0]);
}

interface DrawChipProps {
  item: DrawHistoryItem;
  isLatest: boolean;
  active: boolean;
  colors: ThemeColors;
  onSelect: (item: DrawHistoryItem) => void;
}

const DrawSelectorChip = React.memo(function DrawSelectorChip({
  item,
  isLatest,
  active,
  colors,
  onSelect,
}: DrawChipProps) {
  const label = isLatest
    ? `Latest · ${item.drawCode}`
    : `${formatShortDate(item.drawDate)} · ${item.drawCode}`;

  return (
    <Pressable
      onPress={() => onSelect(item)}
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.primary : colors.surface,
          borderColor: active ? colors.primary : colors.border,
        },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          { color: active ? colors.primaryText : colors.textSecondary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
});

export default function CheckScreen() {
  const { mode, date } = useLocalSearchParams<{ mode?: string; date?: string }>();
  const { colors } = useTheme();
  const { selectedDraw, history, loading, selectDraw } = useDraws();

  const [query, setQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [checkedAt, setCheckedAt] = useState('');
  const [scannerResetKey, setScannerResetKey] = useState(0);

  // Sync mode/date params when navigated from Result Detail "Scan Lottery"
  useEffect(() => {
    if (mode === 'scan') {
      setScannerOpen(true);
    }
    if (date && selectedDraw?.drawDate !== date) {
      const target = history.find((h) => h.drawDate === date);
      if (target) {
        selectDraw(target);
      }
    }
  }, [mode, date, selectedDraw?.drawDate, history, selectDraw]);

  const recentDraws = useMemo(
    () => history.slice(0, MAX_RETENTION_DRAWS),
    [history]
  );

  const matchResult = useMemo(() => {
    if (!selectedDraw || !query.trim()) return null;
    const raw = matchTicketAgainstDraw(query, selectedDraw);
    return {
      ...raw,
      formattedMatches: raw.matches.map((m) => ({
        ...m,
        formattedAmount: formatINR(m.amount),
      })),
    };
  }, [query, selectedDraw]);

  const seriesMismatch = useMemo(
    () => hasSeriesMismatch(query, selectedDraw),
    [query, selectedDraw]
  );

  const handleTicketDetected = useCallback((ticket: string) => {
    setQuery(ticket);
    setCheckedAt(formatCheckedTimestamp(new Date()));
    setModalVisible(true);
  }, []);

  const handleManualCheckSubmit = useCallback(() => {
    if (!selectedDraw || !query.trim()) return;
    const res = matchTicketAgainstDraw(query, selectedDraw);
    if (res.isValidInput) {
      setCheckedAt(formatCheckedTimestamp(new Date()));
      setModalVisible(true);
    }
  }, [query, selectedDraw]);

  const handleCloseModal = useCallback(() => {
    setModalVisible(false);
    setScannerResetKey((k) => k + 1);
  }, []);

  const handleClear = useCallback(() => {
    setQuery('');
    setModalVisible(false);
  }, []);

  const handleManualFallback = useCallback(() => {
    setScannerOpen(false);
  }, []);

  const handleOpenPdf = useCallback(() => {
    if (selectedDraw?.pdfUrl) {
      Linking.openURL(selectedDraw.pdfUrl);
    }
  }, [selectedDraw?.pdfUrl]);

  const renderDrawChip = useCallback<ListRenderItem<DrawHistoryItem>>(
    ({ item, index }) => (
      <DrawSelectorChip
        item={item}
        isLatest={index === 0}
        active={selectedDraw?.drawDate === item.drawDate}
        colors={colors}
        onSelect={selectDraw}
      />
    ),
    [selectedDraw?.drawDate, colors, selectDraw]
  );

  const drawKeyExtractor = useCallback(
    (item: DrawHistoryItem) => item.drawDate,
    []
  );

  const checkedAgainstLabel = selectedDraw
    ? `${selectedDraw.lotteryName} (${selectedDraw.drawCode}) · ${formatFullDate(selectedDraw.drawDate)}`
    : '';

  return (
    <>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {recentDraws.length > 0 && (
          <FlatList
            horizontal
            data={recentDraws}
            renderItem={renderDrawChip}
            keyExtractor={drawKeyExtractor}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
            initialNumToRender={7}
            maxToRenderPerBatch={7}
          />
        )}

        {selectedDraw && (
          <View
            style={[
              styles.drawPill,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text
              style={[styles.drawPillText, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              Checking against:{' '}
              <Text style={{ color: colors.text, fontWeight: '700' }}>
                {checkedAgainstLabel}
              </Text>
            </Text>
            {loading && <ActivityIndicator size="small" color={colors.primary} />}
          </View>
        )}

        <View style={styles.modeRow}>
          <Pressable
            onPress={() => setScannerOpen(false)}
            style={[
              styles.modeBtn,
              {
                backgroundColor: !scannerOpen ? colors.primary : colors.surface,
                borderColor: !scannerOpen ? colors.primary : colors.border,
              },
            ]}
          >
            <Ionicons
              name="search-outline"
              size={16}
              color={!scannerOpen ? colors.primaryText : colors.text}
            />
            <Text
              style={[
                styles.modeText,
                { color: !scannerOpen ? colors.primaryText : colors.text },
              ]}
            >
              Manual Check
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setScannerOpen(true)}
            style={[
              styles.modeBtn,
              {
                backgroundColor: scannerOpen ? colors.primary : colors.surface,
                borderColor: scannerOpen ? colors.primary : colors.border,
              },
            ]}
          >
            <Ionicons
              name="barcode-outline"
              size={16}
              color={scannerOpen ? colors.primaryText : colors.text}
            />
            <Text
              style={[
                styles.modeText,
                { color: scannerOpen ? colors.primaryText : colors.text },
              ]}
            >
              Scan Barcode
            </Text>
          </Pressable>
        </View>

        {scannerOpen ? (
          <TicketScanner
            onTicketDetected={handleTicketDetected}
            onManualFallback={handleManualFallback}
            resetTrigger={scannerResetKey}
          />
        ) : (
          <View style={styles.manualWrap}>
            <SearchBar
              value={query}
              onChangeText={setQuery}
              onClear={handleClear}
              onSubmitEditing={handleManualCheckSubmit}
            />
            {matchResult?.isValidInput && (
              <Pressable
                onPress={handleManualCheckSubmit}
                style={[styles.checkBtn, { backgroundColor: colors.primary }]}
              >
                <Text
                  style={[styles.checkBtnText, { color: colors.primaryText }]}
                >
                  Check Ticket
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {seriesMismatch && (
          <View
            style={[
              styles.hintBanner,
              {
                backgroundColor: colors.warningSurface,
                borderColor: colors.warning,
              },
            ]}
          >
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={colors.warning}
            />
            <Text style={[styles.hintText, { color: colors.warning }]}>
              Ticket series may belong to a different draw — check the selected
              date above.
            </Text>
          </View>
        )}

        {matchResult && (
          <View style={styles.resultSection}>
            {!matchResult.isValidInput ? (
              <View
                style={[
                  styles.statusCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.statusTitle, { color: colors.text }]}>
                  Enter a valid ticket format
                </Text>
                <Text
                  style={[styles.statusSubtitle, { color: colors.textSecondary }]}
                >
                  Accepted formats: Full (e.g. MD 870197), 6 digits (870197), or
                  last 4 digits (0197).
                </Text>
              </View>
            ) : matchResult.isWinner ? (
              <View
                style={[
                  styles.statusCard,
                  {
                    backgroundColor: colors.successSurface,
                    borderColor: colors.success,
                  },
                ]}
              >
                <View style={styles.winnerHeader}>
                  <Ionicons
                    name="checkmark-circle"
                    size={24}
                    color={colors.success}
                  />
                  <Text style={[styles.statusTitle, { color: colors.success }]}>
                    Match Found for {matchResult.normalized}
                  </Text>
                </View>

                <Text
                  style={[styles.checkedLabel, { color: colors.textSecondary }]}
                >
                  Checked against: {checkedAgainstLabel}
                </Text>

                {matchResult.formattedMatches.map((m, idx) => (
                  <View
                    key={`${m.tier}-${m.matchedNumber}-${idx}`}
                    style={[styles.matchRow, { borderTopColor: colors.border }]}
                  >
                    <View>
                      <Text style={[styles.matchTier, { color: colors.text }]}>
                        {m.tier}
                      </Text>
                      <Text
                        style={[
                          styles.matchDetail,
                          { color: colors.textSecondary },
                        ]}
                      >
                        Matched: {m.matchedNumber} ({m.matchType})
                      </Text>
                    </View>
                    <Text style={[styles.matchAmount, { color: colors.success }]}>
                      {m.formattedAmount}
                    </Text>
                  </View>
                ))}

                {selectedDraw?.pdfUrl && (
                  <Pressable
                    onPress={handleOpenPdf}
                    style={[styles.pdfLinkBtn, { borderColor: colors.success }]}
                  >
                    <Text style={[styles.pdfLinkText, { color: colors.success }]}>
                      Open Official PDF
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View
                style={[
                  styles.statusCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.statusTitle, { color: colors.text }]}>
                  No Prize Matched
                </Text>
                <Text
                  style={[styles.statusSubtitle, { color: colors.textSecondary }]}
                >
                  Ticket {matchResult.normalized} did not match any prize tier.
                </Text>
                <Text style={[styles.checkedLabel, { color: colors.textMuted }]}>
                  Checked against: {checkedAgainstLabel}
                </Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <ResultModal
        visible={modalVisible}
        matchResult={matchResult}
        draw={selectedDraw}
        checkedAt={checkedAt}
        onClose={handleCloseModal}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.xl * 2,
  },
  chipRow: {
    gap: spacing.xs,
    paddingBottom: 2,
  },
  chip: {
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  drawPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  drawPillText: {
    flex: 1,
    fontSize: 12,
  },
  modeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 10,
  },
  modeText: {
    fontSize: 14,
    fontWeight: '700',
  },
  manualWrap: {
    gap: spacing.sm,
  },
  checkBtn: {
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
  hintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  hintText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  resultSection: {
    marginTop: spacing.xs,
  },
  statusCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  winnerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusTitle: {
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  checkedLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  statusSubtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  matchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
  matchTier: {
    fontSize: 15,
    fontWeight: '700',
  },
  matchDetail: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  matchAmount: {
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  pdfLinkBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: spacing.xs,
  },
  pdfLinkText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
