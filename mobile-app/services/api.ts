import AsyncStorage from '@react-native-async-storage/async-storage';
import { MOCK_LATEST_INDEX } from '../constants/mockData';
import { DrawResult, LatestIndex } from '../types/lottery';

export const DATA_BASE_URL =
  process.env.EXPO_PUBLIC_DATA_BASE_URL ??
  'https://rahulpravi14.github.io/kerala-lottery-result';

const LATEST_CACHE_KEY = 'klottery:latest_index';
const drawCacheKey = (drawDate: string) => `klottery:draw:${drawDate}`;

async function fetchJson<T>(url: string, timeoutMs = 12000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'Cache-Control': 'no-cache',
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching ${url}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function getCachedLatestIndex(): Promise<LatestIndex | null> {
  try {
    const raw = await AsyncStorage.getItem(LATEST_CACHE_KEY);
    if (raw) {
      return JSON.parse(raw) as LatestIndex;
    }
  } catch {
    // Ignore corrupt cache
  }
  return __DEV__ ? MOCK_LATEST_INDEX : null;
}

export async function refreshLatestIndex(): Promise<LatestIndex> {
  try {
    const data = await fetchJson<LatestIndex>(`${DATA_BASE_URL}/latest.json`);
    if (!data?.latest?.drawDate || !Array.isArray(data.latest.prizes)) {
      throw new Error('Invalid latest.json payload');
    }
    await AsyncStorage.setItem(LATEST_CACHE_KEY, JSON.stringify(data));
    await AsyncStorage.setItem(
      drawCacheKey(data.latest.drawDate),
      JSON.stringify(data.latest)
    );
    return data;
  } catch (error) {
    if (__DEV__) {
      return MOCK_LATEST_INDEX;
    }
    throw error;
  }
}

export async function fetchDrawByDate(
  drawDate: string,
  filePath?: string
): Promise<DrawResult> {
  try {
    const cached = await AsyncStorage.getItem(drawCacheKey(drawDate));
    if (cached) {
      return JSON.parse(cached) as DrawResult;
    }
  } catch {
    // Ignore cache read error
  }

  const relativePath = filePath ?? `results/${drawDate}.json`;
  try {
    const data = await fetchJson<DrawResult>(`${DATA_BASE_URL}/${relativePath}`);
    if (!data?.drawDate || !Array.isArray(data.prizes)) {
      throw new Error('Invalid draw JSON payload');
    }
    await AsyncStorage.setItem(drawCacheKey(drawDate), JSON.stringify(data));
    return data;
  } catch (error) {
    if (__DEV__ && drawDate === MOCK_LATEST_INDEX.latest.drawDate) {
      return MOCK_LATEST_INDEX.latest;
    }
    throw error;
  }
}
