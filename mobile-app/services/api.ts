import AsyncStorage from '@react-native-async-storage/async-storage';
import { MOCK_LATEST_INDEX } from '../constants/mockData';
import { DrawResult, LatestIndex } from '../types/lottery';

export const DATA_BASE_URL =
  process.env.EXPO_PUBLIC_DATA_BASE_URL ??
  'https://rahulpravi.github.io/kerala-lottery-result';

export const MAX_RETENTION_DRAWS = 7;

const LATEST_CACHE_KEY = 'klottery:latest_index';
const LAST_FETCH_TS_KEY = 'klottery:latest_fetched_at';
const DRAW_CACHE_PREFIX = 'klottery:draw:';
const CACHE_TTL_MS = 60_000;
const drawCacheKey = (drawDate: string) => `${DRAW_CACHE_PREFIX}${drawDate}`;

export async function pruneOldDrawCache(validDates: string[]): Promise<void> {
  try {
    const keepSet = new Set(validDates.slice(0, MAX_RETENTION_DRAWS));
    const allKeys = await AsyncStorage.getAllKeys();
    const staleKeys = allKeys.filter((key) => {
      if (!key.startsWith(DRAW_CACHE_PREFIX)) return false;
      const drawDate = key.slice(DRAW_CACHE_PREFIX.length);
      return !keepSet.has(drawDate);
    });
    if (staleKeys.length > 0) {
      await AsyncStorage.multiRemove(staleKeys);
    }
  } catch {
    // Non-critical cleanup; never block UI or touch unrelated keys
  }
}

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

export async function refreshLatestIndex(force = false): Promise<LatestIndex> {
  if (!force) {
    try {
      const [tsRaw, cachedRaw] = await Promise.all([
        AsyncStorage.getItem(LAST_FETCH_TS_KEY),
        AsyncStorage.getItem(LATEST_CACHE_KEY),
      ]);
      if (tsRaw && cachedRaw) {
        const ageMs = Date.now() - Number(tsRaw);
        if (!Number.isNaN(ageMs) && ageMs >= 0 && ageMs < CACHE_TTL_MS) {
          return JSON.parse(cachedRaw) as LatestIndex;
        }
      }
    } catch {
      // Ignore cache read errors and proceed to network fetch
    }
  }

  try {
    const data = await fetchJson<LatestIndex>(`${DATA_BASE_URL}/latest.json`);
    if (!data?.latest?.drawDate || !Array.isArray(data.latest.prizes)) {
      throw new Error('Invalid latest.json payload');
    }
    await Promise.all([
      AsyncStorage.setItem(LATEST_CACHE_KEY, JSON.stringify(data)),
      AsyncStorage.setItem(LAST_FETCH_TS_KEY, String(Date.now())),
      AsyncStorage.setItem(
        drawCacheKey(data.latest.drawDate),
        JSON.stringify(data.latest)
      ),
    ]);
    const validDates = [
      data.latest.drawDate,
      ...(data.history ?? []).map((item) => item.drawDate),
    ];
    await pruneOldDrawCache(validDates);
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
