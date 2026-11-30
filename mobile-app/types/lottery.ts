export type MatchType = 'full' | 'last6' | 'last4';

export interface PrizeTier {
  tier: string;
  amount: number;
  matchType: MatchType;
  numbers: string[];
}

export interface DrawResult {
  drawCode: string;
  lotteryName: string;
  drawDate: string; // YYYY-MM-DD
  pdfUrl: string;
  updatedAt: string;
  prizes: PrizeTier[];
}

export interface DrawHistoryItem {
  drawDate: string;
  drawCode: string;
  lotteryName: string;
  file: string;
}

export interface LatestIndex {
  latest: DrawResult;
  history: DrawHistoryItem[];
}

export interface VersionInfo {
  latestVersion: string;
  releaseNotes: string;
  downloadUrl: string;
}

export interface TicketMatch {
  tier: string;
  amount: number;
  matchType: MatchType;
  matchedNumber: string;
}

export interface MatchResult {
  query: string;
  normalized: string;
  isValidInput: boolean;
  isWinner: boolean;
  matches: TicketMatch[];
}
