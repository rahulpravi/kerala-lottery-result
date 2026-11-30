export type ThemeMode = 'system' | 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  primary: string;
  primaryText: string;
  accent: string;
  success: string;
  successSurface: string;
  warning: string;
  warningSurface: string;
  danger: string;
  dangerSurface: string;
  chipBg: string;
}

export const lightColors: ThemeColors = {
  background: '#F7F8FA',
  surface: '#FFFFFF',
  surfaceElevated: '#F0F2F5',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#E2E8F0',
  primary: '#0F766E',
  primaryText: '#FFFFFF',
  accent: '#0D9488',
  success: '#15803D',
  successSurface: '#DCFCE7',
  warning: '#B45309',
  warningSurface: '#FEF3C7',
  danger: '#B91C1C',
  dangerSurface: '#FEE2E2',
  chipBg: '#F1F5F9',
};

export const darkColors: ThemeColors = {
  background: '#090D16',
  surface: '#111827',
  surfaceElevated: '#1E293B',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  border: '#1F2937',
  primary: '#14B8A6',
  primaryText: '#042F2E',
  accent: '#2DD4BF',
  success: '#4ADE80',
  successSurface: '#052E16',
  warning: '#FBBF24',
  warningSurface: '#451A03',
  danger: '#F87171',
  dangerSurface: '#450A0A',
  chipBg: '#1E293B',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 999,
} as const;
