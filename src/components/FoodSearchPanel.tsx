import { useEffect, useState } from "react";

import { useFoodSearch } from "../hooks/useFoodSearch";
import { addFoodToMeal, calculateCarbsForPortion } from "../hooks/useMealFoods";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { useServerConfig } from "../hooks/useServerConfig";
import type { FoodSearchResult } from "../types";
import FoodResultCard from "./FoodResultCard";

interface FoodSearchPanelProps {
  description?: string;
  mealId?: string;
  onFoodAdded?: () => void;
  title?: string;
}

export default function FoodSearchPanel({
  description = "Search Open Food Facts and USDA in parallel, then enter a portion size in grams.",
  mealId,
  onFoodAdded,
  title = "Food search"
}: FoodSearchPanelProps) {
  const isOnline = useOnlineStatus();
  const { config: serverConfig, isLoading: isLoadingServerConfig } = useServerConfig();
  const [query, setQuery] = useState("");
  const [selectedFood, setSelectedFood] = useState<FoodSearchResult | null>(null);
  const [portionG, setPortionG] = useState("100");
  const [status, setStatus] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const { error, hasSearched, isLoading, results } = useFoodSearch(query, {
    enabled: isOnline
  });

  const canAttachToMeal = Boolean(mealId);
  const portionValue = Number(portionG);
  const calculatedCarbs =
    selectedFood && Number.isFinite(portionValue) && portionValue > 0
      ? calculateCarbsForPortion(selectedFood.carbsPer100g, portionValue)
      : null;

  useEffect(() => {
    if (!selectedFood) {
      return;
    }

    setPortionG(
      selectedFood.servingSizeG !== null ? String(selectedFood.servingSizeG) : "100"
    );
    setStatus(null);
  }, [selectedFood]);

  async function handleConfirmSelection() {
    if (!selectedFood) {
      return;
    }

    if (!Number.isFinite(portionValue) || portionValue <= 0) {
      setStatus("Enter a valid portion in grams.");
      return;
    }

    if (!canAttachToMeal || !mealId) {
      setSelectedFood(null);
      setStatus(`${selectedFood.name}: ${calculatedCarbs?.toFixed(1) ?? "0.0"} g carbs for ${portionValue} g.`);
      return;
    }

    setIsSaving(true);

    try {
      await addFoodToMeal(mealId, selectedFood, portionValue);
      setStatus(`${selectedFood.name} added to the meal.`);
      setSelectedFood(null);
      onFoodAdded?.();
    } catch (saveError) {
      setStatus(saveError instanceof Error ? saveError.message : "Unable to add food to meal.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-lg font-bold text-[#3d3252]">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-[#7b6f96]">{description}</p>
        </div>
        {!isLoadingServerConfig && !serverConfig?.integrations.usda.configured ? (
          <p className="text-sm font-medium text-[#92400e]">USDA fallback is not configured on the server.</p>
        ) : null}
      </div>

      <label className="mt-5 block">
        <span className="mb-2 block text-sm font-bold text-[#6b5f83]">Search foods</span>
        <input
          className="w-full rounded-2xl border-0 bg-[#ede8f5] px-4 py-3 text-[#3d3252] outline-none transition focus:bg-[#f5f0fa] clay-inset"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="banana, rice, yogurt, oats..."
          type="search"
          value={query}
        />
      </label>

      {status ? (
        <div className="mt-4 rounded-2xl bg-[#ede8f5] px-4 py-3 text-sm font-medium text-[#6b5f83] clay-inset">
          {status}
        </div>
      ) : null}

      {!isOnline ? (
        <div className="mt-4 rounded-2xl bg-[#fef3c7]/70 px-4 py-3 text-sm leading-6 font-medium text-[#92400e] clay-inset">
          You are offline. Food search needs a network connection, but meal logging and saved local meals still work.
        </div>
      ) : null}

      <div className="mt-5 space-y-4">
        {query.trim().length < 2 ? (
          <div className="rounded-[2rem] bg-[#ede8f5] p-5 text-sm leading-6 text-[#8b7fa8] clay-inset">
            Enter at least 2 characters to search branded foods from Open Food Facts and whole-food data from USDA.
          </div>
        ) : !isOnline ? (
          <div className="rounded-[2rem] bg-[#fef3c7]/60 p-5 text-sm leading-6 font-medium text-[#92400e] clay-inset">
            Reconnect to search Open Food Facts and USDA.
          </div>
        ) : isLoading ? (
          <div className="rounded-[2rem] bg-[#ede8f5] p-5 text-sm text-[#8b7fa8] clay-inset">
            Searching foods...
          </div>
        ) : error ? (
          <div className="rounded-[2rem] bg-[#ffe4e6] p-5 text-sm leading-6 font-medium text-[#be123c] clay-inset">
            {error}
          </div>
        ) : hasSearched && results.length === 0 ? (
          <div className="rounded-[2rem] bg-[#ede8f5] p-5 text-sm leading-6 text-[#8b7fa8] clay-inset">
            No matching foods found. Try a broader term or enable USDA fallback on the server for extra coverage.
          </div>
        ) : (
          results.map((result) => (
            <FoodResultCard
              actionLabel={canAttachToMeal ? "Add" : "Inspect"}
              key={result.id}
              onSelect={setSelectedFood}
              result={result}
            />
          ))
        )}
      </div>

      {selectedFood ? (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-[#3d3252]/40 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-lg rounded-[2rem] bg-[#f5f0fa] p-6 clay-lg">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.16em] font-bold text-[#8b7fa8]">
                  {canAttachToMeal ? "Add food to meal" : "Inspect portion"}
                </p>
                <h4 className="mt-2 text-xl font-bold text-[#3d3252]">{selectedFood.name}</h4>
                {selectedFood.brand ? <p className="mt-1 text-sm text-[#8b7fa8]">{selectedFood.brand}</p> : null}
              </div>
              <button
                className="rounded-full bg-[#ede8f5] px-3 py-1.5 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
                onClick={() => setSelectedFood(null)}
                type="button"
              >
                Close
              </button>
            </div>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-[#6b5f83]">Portion (g)</span>
                <input
                  className="w-full rounded-2xl border-0 bg-[#ede8f5] px-4 py-3 text-[#3d3252] outline-none transition focus:bg-[#f5f0fa] clay-inset"
                  inputMode="decimal"
                  min="1"
                  onChange={(event) => setPortionG(event.target.value)}
                  step="0.1"
                  type="number"
                  value={portionG}
                />
              </label>

              <div className="rounded-[1.5rem] bg-[#d1fae5] p-4 clay-tag">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#059669]">Calculated carbs</p>
                <p className="mt-2 text-3xl font-extrabold text-[#064e3b]">
                  {calculatedCarbs !== null ? `${calculatedCarbs.toFixed(1)} g` : "--"}
                </p>
                <p className="mt-2 text-sm text-[#059669]">
                  Based on {selectedFood.carbsPer100g.toFixed(1)} g carbs per 100 g.
                </p>
              </div>
            </div>

            {selectedFood.servingSizeG && selectedFood.carbsPerServing ? (
              <p className="mt-4 text-sm text-[#8b7fa8]">
                Default serving: {selectedFood.servingSizeG.toFixed(0)} g for{" "}
                {selectedFood.carbsPerServing.toFixed(1)} g carbs.
              </p>
            ) : null}

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-5 py-3 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed] disabled:cursor-not-allowed"
                disabled={isSaving}
                onClick={() => void handleConfirmSelection()}
                type="button"
              >
                {isSaving ? "Saving..." : canAttachToMeal ? "Add to meal" : "Done"}
              </button>
              <button
                className="inline-flex items-center justify-center rounded-full bg-[#ede8f5] px-5 py-3 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
                onClick={() => setSelectedFood(null)}
                type="button"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
