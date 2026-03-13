import { useEffect, useState } from "react";

import type { FoodSearchResult } from "../types";
import { searchFoods } from "../services/foodSearch";

export function useFoodSearch(query: string, options?: { enabled?: boolean }) {
  const [results, setResults] = useState<FoodSearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    const trimmedQuery = query.trim();
    const isEnabled = options?.enabled ?? true;

    if (!isEnabled || trimmedQuery.length < 2) {
      setResults([]);
      setError(null);
      setIsLoading(false);
      setHasSearched(false);
      return;
    }

    let isCancelled = false;
    const searchController = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setIsLoading(true);
      setError(null);

      try {
        const nextResults = await searchFoods(trimmedQuery, {
          signal: searchController.signal
        });

        if (!isCancelled) {
          setResults(nextResults);
          setHasSearched(true);
        }
      } catch (searchError) {
        if (searchError instanceof DOMException && searchError.name === "AbortError") {
          return;
        }

        if (!isCancelled) {
          setResults([]);
          setError(searchError instanceof Error ? searchError.message : "Food search failed.");
          setHasSearched(true);
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }, 450);

    return () => {
      isCancelled = true;
      searchController.abort();
      window.clearTimeout(timeoutId);
    };
  }, [options?.enabled, query]);

  return {
    results,
    isLoading,
    error,
    hasSearched
  };
}
