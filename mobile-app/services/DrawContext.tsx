import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  fetchDrawByDate,
  getCachedLatestIndex,
  refreshLatestIndex,
} from './api';
import { checkForAppUpdate, UpdateCheckResult } from './updateChecker';
import { DrawHistoryItem, DrawResult } from '../types/lottery';

interface DrawContextValue {
  selectedDraw: DrawResult | null;
  history: DrawHistoryItem[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  updateInfo: UpdateCheckResult | null;
  dismissUpdate: () => void;
  refresh: () => Promise<void>;
  selectDraw: (item: DrawHistoryItem) => Promise<void>;
}

const DrawContext = createContext<DrawContextValue | undefined>(undefined);

export function DrawProvider({ children }: { children: React.ReactNode }) {
  const [selectedDraw, setSelectedDraw] = useState<DrawResult | null>(null);
  const [history, setHistory] = useState<DrawHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);

  const loadInitial = useCallback(async () => {
    try {
      const cached = await getCachedLatestIndex();
      if (cached) {
        setSelectedDraw(cached.latest);
        setHistory(cached.history ?? []);
        setLoading(false);
      }

      const fresh = await refreshLatestIndex();
      setSelectedDraw((prev) => {
        if (!prev || prev.drawDate === fresh.latest.drawDate) {
          return fresh.latest;
        }
        return prev;
      });
      setHistory(fresh.history ?? []);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to fetch latest results.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
    checkForAppUpdate().then((res) => {
      if (res?.hasUpdate) {
        setUpdateInfo(res);
      }
    });
  }, [loadInitial]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const fresh = await refreshLatestIndex(true);
      setSelectedDraw(fresh.latest);
      setHistory(fresh.history ?? []);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to refresh results.'
      );
    } finally {
      setRefreshing(false);
    }
  }, []);

  const selectDraw = useCallback(async (item: DrawHistoryItem) => {
    setLoading(true);
    try {
      const draw = await fetchDrawByDate(item.drawDate, item.file);
      setSelectedDraw(draw);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Unable to load draw for ${item.drawDate}.`
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setUpdateInfo(null);
  }, []);

  return (
    <DrawContext.Provider
      value={{
        selectedDraw,
        history,
        loading,
        refreshing,
        error,
        updateInfo,
        dismissUpdate,
        refresh,
        selectDraw,
      }}
    >
      {children}
    </DrawContext.Provider>
  );
}

export function useDraws(): DrawContextValue {
  const ctx = useContext(DrawContext);
  if (!ctx) {
    throw new Error('useDraws must be used within a DrawProvider');
  }
  return ctx;
}
