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
    <article className="rounded-[1.5rem] border border-white/70 bg-white/85 p-4 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-semibold text-slate-900">{result.name}</h4>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
              {sourceLabel(result.source)}
            </span>
          </div>
          {result.brand ? <p className="mt-1 text-sm text-slate-500">{result.brand}</p> : null}
        </div>
        <div className="rounded-2xl bg-teal-50 px-3 py-2 text-right">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-teal-700">Carbs</p>
          <p className="text-lg font-semibold text-teal-900">{result.carbsPer100g.toFixed(1)} g</p>
          <p className="text-xs text-teal-700">per 100 g</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <div className="text-sm text-slate-500">
          {result.servingSizeG && result.carbsPerServing ? (
            <p>
              {result.carbsPerServing.toFixed(1)} g carbs per {result.servingSizeG.toFixed(0)} g serving
            </p>
          ) : (
            <p>Use a custom portion in grams to calculate meal carbs.</p>
          )}
        </div>
        <button
          className="inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
          onClick={() => onSelect(result)}
          type="button"
        >
          {actionLabel}
        </button>
      </div>
    </article>
  );
}

