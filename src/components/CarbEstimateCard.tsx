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
      return "bg-[#d1fae5] text-[#065f46]";
    case "medium":
      return "bg-[#fef3c7] text-[#92400e]";
    case "low":
    default:
      return "bg-[#ffe4e6] text-[#be123c]";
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
    <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-lg font-bold text-[#3d3252]">AI carb estimate</h3>
          <p className="mt-1 text-sm leading-6 text-[#7b6f96]">
            Review the detected foods, adjust any carb values, then apply the total to the meal.
          </p>
          <p className="mt-2 text-sm leading-6 text-[#8b7fa8]">
            Basis: {estimateBasisLabel(draftEstimate.basis)}.
            {draftEstimate.basis === "visual-estimate"
              ? " Packaged foods should be confirmed against the label before dosing."
              : null}
          </p>
        </div>
        <span
          className={`inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] clay-tag ${confidenceClasses(
            draftEstimate.confidence
          )}`}
        >
          {draftEstimate.confidence} confidence
        </span>
      </div>

      <div className="mt-5 grid gap-3">
        {draftEstimate.foods.length === 0 ? (
          <div className="rounded-[1.5rem] bg-[#ede8f5] p-4 text-sm text-[#8b7fa8] clay-inset">
            No individual foods were identified. Use the total estimate carefully and adjust manually if needed.
          </div>
        ) : (
          draftEstimate.foods.map((food, index) => (
            <div
              className="grid gap-4 rounded-[1.5rem] bg-[#ede8f5]/60 p-4 sm:grid-cols-[minmax(0,1fr)_10rem] clay-sm"
              key={`${food.name}-${index}`}
            >
              <div>
                <p className="font-bold text-[#3d3252]">{food.name}</p>
                <p className="mt-1 text-sm text-[#8b7fa8]">
                  Estimated portion: {food.estimatedPortionG.toFixed(0)} g
                </p>
              </div>
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-[#6b5f83]">Carbs (g)</span>
                <input
                  className="w-full rounded-2xl border-0 bg-[#f5f0fa] px-4 py-3 text-[#3d3252] outline-none transition focus:bg-white clay-inset"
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

      <div className="mt-5 rounded-[1.5rem] bg-[#d1fae5] px-4 py-4 clay-tag">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#059669]">Estimated total</p>
        <p className="mt-1 text-3xl font-extrabold text-[#064e3b]">{draftEstimate.totalCarbsG.toFixed(1)} g</p>
      </div>

      {draftEstimate.notes ? (
        <p className="mt-4 text-sm leading-6 text-[#7b6f96]">{draftEstimate.notes}</p>
      ) : null}

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <button
          className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-5 py-3 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed]"
          onClick={() => onApplyTotal(draftEstimate.totalCarbsG)}
          type="button"
        >
          Use estimate total
        </button>
        <p className="text-sm text-[#8b7fa8] sm:self-center">
          The meal carb field remains editable after applying this estimate.
        </p>
      </div>
    </section>
  );
}
