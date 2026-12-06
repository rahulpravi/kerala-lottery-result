import React from 'react';
import {
  Linking,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatFullDate } from '../services/dateFormat';
import { formatINR } from '../services/matcher';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { DrawResult, MatchResult } from '../types/lottery';

interface ResultModalProps {
  visible: boolean;
  matchResult: MatchResult | null;
  draw: DrawResult | null;
  checkedAt: string;
  onClose: () => void;
}

export function ResultModal({
  visible,
  matchResult,
  draw,
  checkedAt,
  onClose,
}: ResultModalProps) {
  const { colors } = useTheme();

  if (!matchResult || !draw || !matchResult.isValidInput) {
    return null;
  }

  const isWinner = matchResult.isWinner;
  const drawDateLabel = formatFullDate(draw.drawDate);

  const handleShare = async () => {
    const statusLine = isWinner
      ? `🎉 WINNER! ${matchResult.matches
          .map((m) => `${m.tier} (${formatINR(m.amount)})`)
          .join(', ')}`
      : '😔 No Prize Matched';

    const message = [
      'K Lottery Ticket Check',
      `Ticket: ${matchResult.normalized}`,
      `Lottery: ${draw.lotteryName} (${draw.drawCode})`,
      `Draw Date: ${drawDateLabel}`,
      `Result: ${statusLine}`,
      `Checked at: ${checkedAt}`,
    ].join('\n');

    try {
      await Share.share({ message });
    } catch {
      // Ignore share cancellation
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: isWinner ? colors.success : colors.border,
            },
          ]}
        >
          <Text style={styles.emoji}>{isWinner ? '🎉' : '😔'}</Text>

          <Text
            style={[
              styles.title,
              { color: isWinner ? colors.success : colors.text },
            ]}
          >
            {isWinner ? 'Prize Matched!' : 'No Prize Matched'}
          </Text>

          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {isWinner
              ? 'Verify winning tickets with the official Gazette/PDF before claiming.'
              : 'Better luck next time!'}
          </Text>

          <View
            style={[
              styles.timestampPill,
              { backgroundColor: colors.surfaceElevated },
            ]}
          >
            <Ionicons name="time-outline" size={14} color={colors.textMuted} />
            <Text style={[styles.timestampText, { color: colors.textMuted }]}>
              Checked at {checkedAt}
            </Text>
          </View>

          {isWinner && (
            <View
              style={[
                styles.prizeBox,
                {
                  backgroundColor: colors.successSurface,
                  borderColor: colors.success,
                },
              ]}
            >
              {matchResult.matches.map((m, idx) => (
                <View
                  key={`${m.tier}-${m.matchedNumber}-${idx}`}
                  style={[
                    styles.prizeRow,
                    idx > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                      paddingTop: spacing.xs,
                      marginTop: spacing.xs,
                    },
                  ]}
                >
                  <View>
                    <Text style={[styles.prizeTier, { color: colors.text }]}>
                      {m.tier}
                    </Text>
                    <Text
                      style={[
                        styles.prizeMatchMeta,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Matched: {m.matchedNumber}
                    </Text>
                  </View>
                  <Text style={[styles.prizeAmount, { color: colors.success }]}>
                    {formatINR(m.amount)}
                  </Text>
                </View>
              ))}
            </View>
          )}

          <View
            style={[
              styles.detailsBox,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
                Ticket Number
              </Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>
                {matchResult.normalized}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
                Lottery
              </Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>
                {draw.lotteryName} ({draw.drawCode})
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
                Draw Date
              </Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>
                {drawDateLabel}
              </Text>
            </View>
          </View>

          {isWinner && draw.pdfUrl && (
            <Pressable
              onPress={() => Linking.openURL(draw.pdfUrl)}
              style={[styles.pdfLink, { borderColor: colors.primary }]}
            >
              <Ionicons
                name="document-text-outline"
                size={15}
                color={colors.primary}
              />
              <Text style={[styles.pdfLinkText, { color: colors.primary }]}>
                Open Official PDF
              </Text>
            </Pressable>
          )}

          <View style={styles.actionsRow}>
            <Pressable
              onPress={handleShare}
              style={[
                styles.secondaryBtn,
                { borderColor: colors.border, backgroundColor: colors.surfaceElevated },
              ]}
            >
              <Ionicons
                name="share-social-outline"
                size={16}
                color={colors.text}
              />
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                Share Result
              </Text>
            </Pressable>

            <Pressable
              onPress={onClose}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text
                style={[styles.primaryBtnText, { color: colors.primaryText }]}
              >
                Close
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emoji: {
    fontSize: 44,
    marginBottom: 2,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  timestampPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    marginTop: 2,
  },
  timestampText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  prizeBox: {
    width: '100%',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.xs,
  },
  prizeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  prizeTier: {
    fontSize: 14,
    fontWeight: '700',
  },
  prizeMatchMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  prizeAmount: {
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  detailsBox: {
    width: '100%',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
    marginTop: spacing.xs,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  pdfLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 2,
  },
  pdfLinkText: {
    fontSize: 12,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
    marginTop: spacing.sm,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 12,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingVertical: 12,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
