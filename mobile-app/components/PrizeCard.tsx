import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatINR } from '../services/matcher';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { PrizeTier } from '../types/lottery';

interface PrizeCardProps {
  prize: PrizeTier;
  highlight?: boolean;
}

export const PrizeCard = React.memo(function PrizeCard({
  prize,
  highlight = false,
}: PrizeCardProps) {
  const { colors } = useTheme();
  const isFourDigitGrid = prize.matchType === 'last4';
  const formattedAmount = useMemo(() => formatINR(prize.amount), [prize.amount]);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: highlight ? colors.primary : colors.border,
          borderWidth: highlight ? 1.5 : 1,
        },
      ]}
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.tier, { color: colors.text }]}>{prize.tier}</Text>
          <Text style={[styles.matchHint, { color: colors.textMuted }]}>
            {prize.matchType === 'full'
              ? 'Series + 6 Digits'
              : prize.matchType === 'last6'
                ? '6 Digits (All Other Series)'
                : 'Last 4 Digits'}
          </Text>
        </View>
        <Text
          style={[
            styles.amount,
            { color: highlight ? colors.primary : colors.text },
          ]}
        >
          {formattedAmount}
        </Text>
      </View>

      <View
        style={[
          styles.numbersContainer,
          isFourDigitGrid ? styles.gridContainer : styles.listContainer,
        ]}
      >
        {prize.numbers.map((num, idx) => (
          <View
            key={`${prize.tier}-${num}-${idx}`}
            style={[
              styles.numberChip,
              isFourDigitGrid ? styles.gridChip : styles.fullChip,
              {
                backgroundColor: highlight
                  ? colors.successSurface
                  : colors.chipBg,
                borderColor: colors.border,
              },
            ]}
          >
            <Text
              selectable
              style={[
                styles.numberText,
                isFourDigitGrid ? styles.gridNumberText : styles.fullNumberText,
                { color: highlight ? colors.success : colors.text },
              ]}
            >
              {num}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.md,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  tier: {
    fontSize: 16,
    fontWeight: '700',
  },
  matchHint: {
    fontSize: 12,
    marginTop: 2,
  },
  amount: {
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  numbersContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridContainer: {
    gap: spacing.sm,
  },
  listContainer: {
    gap: spacing.sm,
  },
  numberChip: {
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridChip: {
    minWidth: '22%',
    flexGrow: 1,
    maxWidth: '24%',
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  fullChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  numberText: {
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  gridNumberText: {
    fontSize: 15,
  },
  fullNumberText: {
    fontSize: 17,
  },
});
