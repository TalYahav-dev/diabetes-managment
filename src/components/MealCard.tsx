import { Link } from "react-router-dom";

import { useObjectUrl } from "../hooks/useObjectUrl";
import type { Meal } from "../types";
import { formatMealTimestamp } from "../utils/date";

interface MealCardProps {
  meal: Meal;
  onDelete?: (meal: Meal) => void;
}

function formatSignedValue(value: number) {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)} g`;
}

export default function MealCard({ meal, onDelete }: MealCardProps) {
  const thumbnailUrl = useObjectUrl(meal.photoThumbnail ?? meal.photoBlob);
  const estimateDelta =
    meal.carbsEstimated === null ? null : Math.round((meal.carbsFinal - meal.carbsEstimated) * 10) / 10;

  return (
    <article className="rounded-[2rem] bg-[#f5f0fa] p-5 clay">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          {thumbnailUrl ? (
            <img
              alt={`${meal.description} thumbnail`}
              className="h-20 w-20 shrink-0 rounded-[1.25rem] object-cover clay-sm"
              src={thumbnailUrl}
            />
          ) : null}
          <div className="min-w-0">
            <p className="text-sm text-[#8b7fa8]">{formatMealTimestamp(meal.timestamp)}</p>
            <h3 className="mt-1 text-lg font-bold text-[#3d3252]">{meal.description}</h3>
            {thumbnailUrl ? (
              <p className="mt-2 text-xs font-bold uppercase tracking-[0.12em] text-[#a99bc2]">Photo attached</p>
            ) : null}
            {meal.carbsEstimated !== null ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full bg-[#ede8f5] px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#6b5f83] clay-tag">
                  AI {meal.carbsEstimated.toFixed(1)} g
                </span>
                {estimateDelta !== null && Math.abs(estimateDelta) >= 0.1 ? (
                  <span className="rounded-full bg-[#d1fae5] px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#065f46] clay-tag">
                    Confirmed {formatSignedValue(estimateDelta)} vs AI
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <div className="shrink-0 rounded-2xl bg-[#d1fae5] px-3 py-2 text-right clay-tag">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#059669]">Carbs</p>
          <p className="text-xl font-extrabold text-[#064e3b]">{meal.carbsFinal.toFixed(1)} g</p>
        </div>
      </div>

      {meal.tags.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {meal.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-[#fef3c7] px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#92400e] clay-tag"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {meal.notes ? <p className="mt-4 text-sm leading-6 text-[#7b6f96]">{meal.notes}</p> : null}

      <div className="mt-5 flex gap-3">
        <Link
          className="inline-flex items-center justify-center rounded-2xl bg-[#8b5cf6] px-4 py-2.5 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed]"
          to={`/meals/${meal.id}/edit`}
        >
          Edit
        </Link>
        {onDelete ? (
          <button
            className="inline-flex items-center justify-center rounded-2xl bg-[#ffe4e6] px-4 py-2.5 text-sm font-bold text-[#be123c] clay-btn hover:bg-[#fecdd3]"
            onClick={() => onDelete(meal)}
            type="button"
          >
            Delete
          </button>
        ) : null}
      </div>
    </article>
  );
}
