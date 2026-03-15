import type { FoodSearchResult } from "../types";

interface FoodResultCardProps {
  actionLabel: string;
  result: FoodSearchResult;
  onSelect: (result: FoodSearchResult) => void;
}

function sourceLabel(source: FoodSearchResult["source"]) {
  return source === "openfoodfacts" ? "OFF" : "USDA";
}

export default function FoodResultCard({ actionLabel, onSelect, result }: FoodResultCardProps) {
  return (
    <article className="rounded-[2rem] bg-[#f5f0fa] p-4 clay">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-bold text-[#3d3252]">{result.name}</h4>
            <span className="rounded-full bg-[#ede8f5] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#8b7fa8] clay-tag">
              {sourceLabel(result.source)}
            </span>
          </div>
          {result.brand ? <p className="mt-1 text-sm text-[#8b7fa8]">{result.brand}</p> : null}
        </div>
        <div className="rounded-2xl bg-[#d1fae5] px-3 py-2 text-right clay-tag">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#059669]">Carbs</p>
          <p className="text-lg font-extrabold text-[#064e3b]">{result.carbsPer100g.toFixed(1)} g</p>
          <p className="text-xs text-[#059669]">per 100 g</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <div className="text-sm text-[#8b7fa8]">
          {result.servingSizeG && result.carbsPerServing ? (
            <p>
              {result.carbsPerServing.toFixed(1)} g carbs per {result.servingSizeG.toFixed(0)} g serving
            </p>
          ) : (
            <p>Use a custom portion in grams to calculate meal carbs.</p>
          )}
        </div>
        <button
          className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-4 py-2.5 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed]"
          onClick={() => onSelect(result)}
          type="button"
        >
          {actionLabel}
        </button>
      </div>
    </article>
  );
}
