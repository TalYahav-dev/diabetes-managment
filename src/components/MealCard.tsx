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
    <article className="rounded-[1.75rem] border border-white/70 bg-white/90 p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)] backdrop-blur">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          {thumbnailUrl ? (
            <img
              alt={`${meal.description} thumbnail`}
              className="h-20 w-20 shrink-0 rounded-[1.25rem] object-cover"
              src={thumbnailUrl}
            />
          ) : null}
          <div className="min-w-0">
            <p className="text-sm text-slate-500">{formatMealTimestamp(meal.timestamp)}</p>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">{meal.description}</h3>
            {thumbnailUrl ? (
              <p className="mt-2 text-xs font-medium uppercase tracking-[0.12em] text-slate-400">Photo attached</p>
            ) : null}
            {meal.carbsEstimated !== null ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium uppercase tracking-[0.12em] text-slate-700">
                  AI {meal.carbsEstimated.toFixed(1)} g
                </span>
                {estimateDelta !== null && Math.abs(estimateDelta) >= 0.1 ? (
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium uppercase tracking-[0.12em] text-teal-800">
                    Confirmed {formatSignedValue(estimateDelta)} vs AI
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <div className="shrink-0 rounded-2xl bg-teal-50 px-3 py-2 text-right">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-teal-700">Carbs</p>
          <p className="text-xl font-semibold text-teal-900">{meal.carbsFinal.toFixed(1)} g</p>
        </div>
      </div>

      {meal.tags.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {meal.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium uppercase tracking-[0.12em] text-amber-900"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {meal.notes ? <p className="mt-4 text-sm leading-6 text-slate-600">{meal.notes}</p> : null}

      <div className="mt-5 flex gap-3">
        <Link
          className="inline-flex items-center justify-center rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
          to={`/meals/${meal.id}/edit`}
        >
          Edit
        </Link>
        {onDelete ? (
          <button
            className="inline-flex items-center justify-center rounded-2xl border border-rose-200 px-4 py-2.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50"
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
