import { DrawResult, MatchResult, TicketMatch } from '../types/lottery';

const FULL_TICKET_RE = /^([A-Z]{2})\s*(\d{6})$/;
const SIX_DIGIT_RE = /^(\d{6})$/;
const FOUR_DIGIT_RE = /^(\d{4})$/;

export function formatINR(amount: number): string {
  try {
    return `₹${new Intl.NumberFormat('en-IN').format(amount)}`;
  } catch {
    return `₹${amount.toLocaleString()}`;
  }
}

export function normalizeTicketInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function parseBarcodePayload(raw: string): string | null {
  const upper = raw.toUpperCase().trim();

  // Prefer full 2-letter series + 6 digits (handles prefixes like KN652-KA123456 or MD870197)
  const fullMatch = upper.match(/([A-Z]{2})\s*[-:]?\s*(\d{6})(?!\d)/);
  if (fullMatch) {
    return `${fullMatch[1]} ${fullMatch[2]}`;
  }

  // Fallback to standalone 6-digit sequence
  const sixMatch = upper.match(/(?<!\d)(\d{6})(?!\d)/);
  if (sixMatch) {
    return sixMatch[1];
  }

  // Fallback to standalone 4-digit ending
  const fourMatch = upper.match(/(?<!\d)(\d{4})(?!\d)/);
  if (fourMatch) {
    return fourMatch[1];
  }

  return null;
}

export function matchTicketAgainstDraw(rawInput: string, draw: DrawResult): MatchResult {
  const compact = normalizeTicketInput(rawInput);

  const fullMatch = compact.match(FULL_TICKET_RE);
  const sixMatch = !fullMatch ? compact.match(SIX_DIGIT_RE) : null;
  const fourMatch = !fullMatch && !sixMatch ? compact.match(FOUR_DIGIT_RE) : null;

  if (!fullMatch && !sixMatch && !fourMatch) {
    return {
      query: rawInput,
      normalized: compact,
      isValidInput: false,
      isWinner: false,
      matches: [],
    };
  }

  const normalizedDisplay = fullMatch ? `${fullMatch[1]} ${fullMatch[2]}` : compact;
  const sixDigits = fullMatch ? fullMatch[2] : sixMatch ? sixMatch[1] : null;
  const last4Digits = sixDigits ? sixDigits.slice(-4) : fourMatch![1];

  const matches: TicketMatch[] = [];
  let hasExactFullFirstPrize = false;

  // 1. Exact series + 6 digits -> full prize match
  if (fullMatch) {
    for (const prize of draw.prizes) {
      if (prize.matchType !== 'full') continue;
      for (const num of prize.numbers) {
        if (normalizeTicketInput(num) === compact) {
          matches.push({
            tier: prize.tier,
            amount: prize.amount,
            matchType: 'full',
            matchedNumber: num,
          });
          if (prize.tier.toLowerCase().includes('1st')) {
            hasExactFullFirstPrize = true;
          }
        }
      }
    }
  }

  // 2. 6 digits match (different series) -> last6 (Consolation) match
  if (sixDigits && !hasExactFullFirstPrize) {
    for (const prize of draw.prizes) {
      if (prize.matchType !== 'last6') continue;
      for (const num of prize.numbers) {
        if (normalizeTicketInput(num) === sixDigits) {
          matches.push({
            tier: prize.tier,
            amount: prize.amount,
            matchType: 'last6',
            matchedNumber: num,
          });
        }
      }
    }
  }

  // 3. Last 4 digits match -> last4 prize matches
  for (const prize of draw.prizes) {
    if (prize.matchType !== 'last4') continue;
    for (const num of prize.numbers) {
      if (normalizeTicketInput(num) === last4Digits) {
        matches.push({
          tier: prize.tier,
          amount: prize.amount,
          matchType: 'last4',
          matchedNumber: num,
        });
      }
    }
  }

  return {
    query: rawInput,
    normalized: normalizedDisplay,
    isValidInput: true,
    isWinner: matches.length > 0,
    matches,
  };
}
