import { useEffect, useState } from "react";

import type { OpenAiCarbEstimate } from "../types";

interface CarbEstimateCardProps {
  estimate: OpenAiCarbEstimate;
  onApplyTotal: (totalCarbs: number) => void;
  onEstimateChange: (estimate: OpenAiCarbEstimate) => void;
}

function confidenceClasses(confidence: OpenAiCarbEstimate["confidence"]) {
  switch (confidence) {
    case "high":
      return "bg-emerald-100 text-emerald-900";
    case "medium":
      return "bg-amber-100 text-amber-900";
    case "low":
    default:
      return "bg-rose-100 text-rose-900";
  }
}

function roundToSingleDecimal(value: number) {
  return Math.round(value * 10) / 10;
}

function estimateBasisLabel(basis: OpenAiCarbEstimate["basis"]) {
  switch (basis) {
    case "visible-label":
      return "Visible label";
    case "user-provided-context":
      return "User context";
    case "mixed":
      return "Mixed evidence";
    case "visual-estimate":
    default:
      return "Visual estimate";
  }
}

export default function CarbEstimateCard({
  estimate,
  onApplyTotal,
  onEstimateChange
}: CarbEstimateCardProps) {
  const [draftEstimate, setDraftEstimate] = useState<OpenAiCarbEstimate>(estimate);

  useEffect(() => {
    setDraftEstimate(estimate);
  }, [estimate]);

  function updateFoodCarbs(index: number, nextValue: string) {
    const parsedValue = Number(nextValue);
    const safeValue = Number.isFinite(parsedValue) && parsedValue >= 0 ? parsedValue : 0;

    setDraftEstimate((current) => {
      const foods = current.foods.map((food, foodIndex) =>
        foodIndex === index
          ? {
              ...food,
              estimatedCarbsG: roundToSingleDecimal(safeValue)
            }
          : food
      );
      const totalCarbsG = roundToSingleDecimal(
        foods.reduce((sum, food) => sum + food.estimatedCarbsG, 0)
      );
      const nextEstimate = {
        ...current,
        foods,
        totalCarbsG
      };

      onEstimateChange(nextEstimate);
      return nextEstimate;
    });
  }

  return (
    <section className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">AI carb estimate</h3>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Review the detected foods, adjust any carb values, then apply the total to the meal.
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Basis: {estimateBasisLabel(draftEstimate.basis)}.
            {draftEstimate.basis === "visual-estimate"
              ? " Packaged foods should be confirmed against the label before dosing."
              : null}
          </p>
        </div>
        <span
          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium uppercase tracking-[0.12em] ${confidenceClasses(
            draftEstimate.confidence
          )}`}
        >
          {draftEstimate.confidence} confidence
        </span>
      </div>

      <div className="mt-5 grid gap-3">
        {draftEstimate.foods.length === 0 ? (
          <div className="rounded-[1.5rem] border border-dashed border-slate-300 bg-slate-50/60 p-4 text-sm text-slate-500">
            No individual foods were identified. Use the total estimate carefully and adjust manually if needed.
          </div>
        ) : (
          draftEstimate.foods.map((food, index) => (
            <div
              className="grid gap-4 rounded-[1.5rem] border border-white/70 bg-slate-50/80 p-4 sm:grid-cols-[minmax(0,1fr)_10rem]"
              key={`${food.name}-${index}`}
            >
              <div>
                <p className="font-medium text-slate-900">{food.name}</p>
                <p className="mt-1 text-sm text-slate-500">
                  Estimated portion: {food.estimatedPortionG.toFixed(0)} g
                </p>
              </div>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Carbs (g)</span>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500"
                  inputMode="decimal"
                  min="0"
                  onChange={(event) => updateFoodCarbs(index, event.target.value)}
                  step="0.1"
                  type="number"
                  value={food.estimatedCarbsG}
                />
              </label>
            </div>
          ))
        )}
      </div>

      <div className="mt-5 rounded-[1.5rem] bg-teal-50 px-4 py-4">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-teal-700">Estimated total</p>
        <p className="mt-1 text-3xl font-semibold text-teal-950">{draftEstimate.totalCarbsG.toFixed(1)} g</p>
      </div>

      {draftEstimate.notes ? (
        <p className="mt-4 text-sm leading-6 text-slate-600">{draftEstimate.notes}</p>
      ) : null}

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <button
          className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          onClick={() => onApplyTotal(draftEstimate.totalCarbsG)}
          type="button"
        >
          Use estimate total
        </button>
        <p className="text-sm text-slate-500 sm:self-center">
          The meal carb field remains editable after applying this estimate.
        </p>
      </div>
    </section>
  );
}
