import React, { useCallback, useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SearchBar } from '../../components/SearchBar';
import { TicketScanner } from '../../components/TicketScanner';
import { useDraws } from '../../services/DrawContext';
import { formatINR, matchTicketAgainstDraw } from '../../services/matcher';
import { useTheme } from '../../theme/ThemeContext';
import { radius, spacing } from '../../theme/tokens';

export default function CheckScreen() {
  const { colors } = useTheme();
  const { selectedDraw } = useDraws();
  const [query, setQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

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

  const handleTicketDetected = useCallback((ticket: string) => {
    setQuery(ticket);
    setScannerOpen(false);
  }, []);

  const handleClear = useCallback(() => {
    setQuery('');
  }, []);

  const handleManualFallback = useCallback(() => {
    setScannerOpen(false);
  }, []);

  const handleOpenPdf = useCallback(() => {
    if (selectedDraw?.pdfUrl) {
      Linking.openURL(selectedDraw.pdfUrl);
    }
  }, [selectedDraw?.pdfUrl]);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {selectedDraw && (
        <View
          style={[
            styles.drawPill,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.drawPillText, { color: colors.textSecondary }]}>
            Checking against:{' '}
            <Text style={{ color: colors.text, fontWeight: '700' }}>
              {selectedDraw.lotteryName} ({selectedDraw.drawCode}) •{' '}
              {selectedDraw.drawDate}
            </Text>
          </Text>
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
        />
      ) : (
        <SearchBar
          value={query}
          onChangeText={setQuery}
          onClear={handleClear}
        />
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

              <Text style={[styles.verifyReminder, { color: colors.textSecondary }]}>
                Please verify this result against the official Kerala Government
                Gazette or PDF before claiming.
              </Text>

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
                Ticket {matchResult.normalized} did not match any prize tier in{' '}
                {selectedDraw?.lotteryName} ({selectedDraw?.drawCode}).
              </Text>
            </View>
          )}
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
    gap: spacing.md,
    paddingBottom: spacing.xl * 2,
  },
  drawPill: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  drawPillText: {
    fontSize: 13,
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
  verifyReminder: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.xs,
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
