import { useEffect, useState } from "react";

import type { NightscoutRangeHours, NightscoutSgvEntry } from "../types";
import { fetchNightscoutEntries } from "../services/nightscout";
import { subtractHours } from "../utils/date";

interface UseNightscoutOptions {
  enabled?: boolean;
  pollIntervalMs?: number;
  rangeHours: NightscoutRangeHours;
}

export function useNightscout({
  enabled = true,
  pollIntervalMs = 300_000,
  rangeHours
}: UseNightscoutOptions) {
  const [entries, setEntries] = useState<NightscoutSgvEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  const isConfigured = enabled;

  useEffect(() => {
    if (!enabled || !isConfigured) {
      setEntries([]);
      setError(null);
      setIsLoading(false);
      setLastUpdatedAt(null);
      return;
    }

    let isCancelled = false;
    const abortController = new AbortController();

    async function loadEntries() {
      setIsLoading(true);

      try {
        const endDate = new Date();
        const startDate = subtractHours(endDate, rangeHours);
        const nextEntries = await fetchNightscoutEntries({
          count: Math.max(rangeHours * 12 + 12, 24),
          endDate,
          signal: abortController.signal,
          startDate
        });

        if (!isCancelled) {
          setEntries(nextEntries);
          setError(null);
          setLastUpdatedAt(new Date());
        }
      } catch (loadError) {
        if (isCancelled || (loadError instanceof DOMException && loadError.name === "AbortError")) {
          return;
        }

        if (!isCancelled) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load Nightscout data.");
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void loadEntries();
      }
    };

    void loadEntries();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadEntries();
      }
    }, pollIntervalMs);

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isCancelled = true;
      abortController.abort();
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enabled, isConfigured, pollIntervalMs, rangeHours, refreshVersion]);

  return {
    currentEntry: entries.at(-1) ?? null,
    entries,
    error,
    isConfigured,
    isLoading,
    lastUpdatedAt,
    refresh: () => setRefreshVersion((current) => current + 1)
  };
}
