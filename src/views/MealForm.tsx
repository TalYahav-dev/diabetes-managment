import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import BarcodeLookupPanel from "../components/BarcodeLookupPanel";
import CarbEstimateCard from "../components/CarbEstimateCard";
import FoodSearchPanel from "../components/FoodSearchPanel";
import PhotoCapture from "../components/PhotoCapture";
import {
  clearMealFoodsForMeal,
  commitMealFoods,
  deleteMealFood,
  seedMealFoodDraft,
  useMealFoods
} from "../hooks/useMealFoods";
import { saveMeal, useMeal } from "../hooks/useMeals";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { useServerConfig } from "../hooks/useServerConfig";
import { estimateMealCarbsFromPhoto } from "../services/openaiVision";
import type { MealDraft, OpenAiCarbEstimate } from "../types";
import { formatDateTimeInput, parseDateTimeInput } from "../utils/date";
import { createId } from "../utils/id";

interface MealFormState {
  timestamp: string;
  description: string;
  carbsFinal: string;
  notes: string;
  tags: string;
  photoBlob: Blob | null;
  photoThumbnail: Blob | null;
}

function createEmptyForm(): MealFormState {
  return {
    timestamp: formatDateTimeInput(new Date()),
    description: "",
    carbsFinal: "",
    notes: "",
    tags: "",
    photoBlob: null,
    photoThumbnail: null
  };
}

export default function MealForm() {
  const { id } = useParams();
  const meal = useMeal(id);
  const { config: serverConfig, isLoading: isLoadingServerConfig } = useServerConfig();
  const isOnline = useOnlineStatus();
  const navigate = useNavigate();
  const isEditing = Boolean(id);
  const [workingMealId] = useState(() => (id ? `meal-draft:${id}:${createId()}` : createId()));
  const mealFoods = useMealFoods(workingMealId);

  const [form, setForm] = useState<MealFormState>(createEmptyForm);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isFoodSearchOpen, setIsFoodSearchOpen] = useState(false);
  const [carbEstimate, setCarbEstimate] = useState<OpenAiCarbEstimate | null>(null);
  const [carbsEstimated, setCarbsEstimated] = useState<number | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [isEstimating, setIsEstimating] = useState(false);

  const hasSavedMealRef = useRef(false);
  const lastFoodSuggestionRef = useRef("");

  useEffect(() => {
    if (!meal) {
      return;
    }

    setForm({
      timestamp: formatDateTimeInput(meal.timestamp),
      description: meal.description,
      carbsFinal: String(meal.carbsFinal),
      notes: meal.notes,
      tags: meal.tags.join(", "),
      photoBlob: meal.photoBlob,
      photoThumbnail: meal.photoThumbnail
    });
    setCarbsEstimated(meal.carbsEstimated);
  }, [meal]);

  useEffect(() => {
    if (!id) {
      return;
    }

    void seedMealFoodDraft(id, workingMealId);
  }, [id, workingMealId]);

  useEffect(() => {
    return () => {
      if (!hasSavedMealRef.current) {
        void clearMealFoodsForMeal(workingMealId);
      }
    };
  }, [workingMealId]);

  const foodCarbTotal = mealFoods?.reduce((sum, mealFood) => sum + mealFood.carbsForPortion, 0) ?? 0;
  const suggestedFoodCarbs = mealFoods && mealFoods.length > 0 ? foodCarbTotal.toFixed(1) : "";
  const parsedCarbsFinal = Number(form.carbsFinal);
  const confirmedCarbs = Number.isFinite(parsedCarbsFinal) && parsedCarbsFinal >= 0 ? parsedCarbsFinal : null;
  const estimateDelta =
    carbsEstimated !== null && confirmedCarbs !== null
      ? Math.round((confirmedCarbs - carbsEstimated) * 10) / 10
      : null;

  useEffect(() => {
    if (!mealFoods) {
      return;
    }

    setForm((current) => {
      if (current.carbsFinal === "" || current.carbsFinal === lastFoodSuggestionRef.current) {
        return {
          ...current,
          carbsFinal: suggestedFoodCarbs
        };
      }

      return current;
    });

    lastFoodSuggestionRef.current = suggestedFoodCarbs;
  }, [mealFoods, suggestedFoodCarbs]);

  useEffect(() => {
    setCarbEstimate(null);
    setEstimateError(null);
  }, [form.photoBlob]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.description.trim()) {
      setError("Meal description is required.");
      return;
    }

    const carbsFinal = Number(form.carbsFinal);
    if (!Number.isFinite(carbsFinal) || carbsFinal < 0) {
      setError("Enter a valid carb amount in grams.");
      return;
    }

    const timestamp = parseDateTimeInput(form.timestamp);
    if (Number.isNaN(timestamp.getTime())) {
      setError("Choose a valid date and time.");
      return;
    }

    const mealDraft: MealDraft = {
      timestamp,
      description: form.description,
      carbsFinal,
      carbsEstimated,
      notes: form.notes,
      tags: form.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      photoBlob: form.photoBlob,
      photoThumbnail: form.photoThumbnail
    };

    setIsSaving(true);
    setError(null);

    try {
      const savedMeal = await saveMeal(mealDraft, id ?? workingMealId);
      await commitMealFoods(workingMealId, savedMeal.id);
      hasSavedMealRef.current = true;
      navigate(isEditing ? "/meals" : "/");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to save meal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleEstimateCarbsClick() {
    if (!form.photoBlob) {
      setEstimateError("Add a meal photo before requesting an AI carb estimate.");
      return;
    }

    if (!serverConfig?.integrations.openai.configured) {
      setEstimateError("OpenAI estimation is not configured on the server.");
      return;
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setEstimateError("You are offline. Reconnect before requesting an AI carb estimate.");
      return;
    }

    setIsEstimating(true);
    setEstimateError(null);

    try {
      const nextEstimate = await estimateMealCarbsFromPhoto({
        description: form.description,
        notes: form.notes,
        photoBlob: form.photoBlob
      });

      setCarbEstimate(nextEstimate);
      setCarbsEstimated(nextEstimate.totalCarbsG);
    } catch (nextError) {
      setEstimateError(nextError instanceof Error ? nextError.message : "Unable to generate an estimate.");
    } finally {
      setIsEstimating(false);
    }
  }

  if (isEditing && meal === undefined) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-slate-300 bg-white/70 p-6 text-sm text-slate-500">
        Loading meal...
      </div>
    );
  }

  if (isEditing && meal === null) {
    return (
      <div className="space-y-4">
        <div className="rounded-[1.75rem] border border-amber-200 bg-amber-50 p-6 text-sm leading-6 text-amber-900">
          That meal could not be found. It may have been deleted from local storage.
        </div>
        <Link className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white" to="/meals">
          Back to history
        </Link>
      </div>
    );
  }

  async function handleDeleteMealFood(mealFoodId: string) {
    await deleteMealFood(mealFoodId);
  }

  function handlePhotoChange({
    photoBlob,
    photoThumbnail
  }: {
    photoBlob: Blob | null;
    photoThumbnail: Blob | null;
  }) {
    setCarbEstimate(null);
    setCarbsEstimated(null);
    setEstimateError(null);
    setForm((current) => ({
      ...current,
      photoBlob,
      photoThumbnail
    }));
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[1.75rem] border border-white/70 bg-white/85 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.16em] text-slate-500">{isEditing ? "Update meal" : "New meal"}</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900">
              {isEditing ? "Edit an existing meal entry" : "Log a meal manually"}
            </h2>
          </div>
          <Link className="text-sm font-medium text-teal-700 hover:text-teal-900" to={isEditing ? "/meals" : "/"}>
            Cancel
          </Link>
        </div>
      </section>

      <form className="space-y-5" onSubmit={handleSubmit}>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
          <section className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Date and time</span>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                  name="timestamp"
                  onChange={(event) => setForm((current) => ({ ...current, timestamp: event.target.value }))}
                  required
                  type="datetime-local"
                  value={form.timestamp}
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Carbs (g)</span>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                  inputMode="decimal"
                  min="0"
                  name="carbsFinal"
                  onChange={(event) => setForm((current) => ({ ...current, carbsFinal: event.target.value }))}
                  placeholder="42"
                  required
                  step="0.1"
                  type="number"
                  value={form.carbsFinal}
                />
              </label>
            </div>

            <label className="mt-5 block">
              <span className="mb-2 block text-sm font-medium text-slate-700">Description</span>
              <textarea
                className="min-h-32 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                name="description"
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                placeholder="Chicken shawarma plate with rice and salad"
                required
                value={form.description}
              />
            </label>

            <div className="mt-5">
              <PhotoCapture
                onChange={handlePhotoChange}
                photoBlob={form.photoBlob}
                photoThumbnail={form.photoThumbnail}
              />
            </div>

            <div className="mt-5">
              <BarcodeLookupPanel
                mealId={workingMealId}
                onFoodAdded={() => setIsFoodSearchOpen(false)}
                onOpenManualSearch={() => setIsFoodSearchOpen(true)}
              />
            </div>

            <section className="mt-5 rounded-[1.75rem] border border-white/70 bg-slate-50/80 p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">Photo estimate fallback</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    Use this for homemade meals or unpackaged foods when barcode lookup does not apply.
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    Packaged foods should be scanned first. If you still use photo estimation, include any visible label
                    carbs or serving details in the meal notes before running it.
                  </p>
                </div>
                <button
                  className="inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
                  disabled={
                    !form.photoBlob ||
                    isEstimating ||
                    !isOnline ||
                    isLoadingServerConfig ||
                    !serverConfig?.integrations.openai.configured
                  }
                  onClick={() => void handleEstimateCarbsClick()}
                  type="button"
                >
                  {isEstimating ? "Estimating..." : "Estimate from photo"}
                </button>
              </div>

              {!isLoadingServerConfig && !serverConfig?.integrations.openai.configured ? (
                <p className="mt-4 text-sm text-amber-700">
                  OpenAI estimation must be configured on the server before this feature can be used.
                </p>
              ) : null}

              {!isOnline ? (
                <p className="mt-4 text-sm text-amber-700">
                  You are offline. Reconnect before requesting a new OpenAI photo estimate.
                </p>
              ) : null}

              {estimateError ? (
                <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {estimateError}
                </div>
              ) : null}

              {carbsEstimated !== null ? (
                <div className="mt-4 rounded-[1.5rem] border border-teal-100 bg-teal-50/70 px-4 py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-[0.16em] text-teal-700">Latest AI total</p>
                      <p className="mt-1 text-2xl font-semibold text-teal-950">{carbsEstimated.toFixed(1)} g</p>
                    </div>
                    <div className="text-sm text-teal-900/80">
                      Confirmed meal carbs: {confirmedCarbs === null ? "not set yet" : `${confirmedCarbs.toFixed(1)} g`}
                    </div>
                  </div>
                  {estimateDelta !== null && Math.abs(estimateDelta) >= 0.1 ? (
                    <p className="mt-3 text-sm text-teal-900/80">
                      {estimateDelta > 0 ? "+" : ""}
                      {estimateDelta.toFixed(1)} g compared with the latest AI estimate.
                    </p>
                  ) : null}
                  {!carbEstimate ? (
                    <p className="mt-3 text-sm text-teal-900/80">
                      Re-run the estimate to inspect or edit the itemized food breakdown again.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {carbsEstimated === null && !carbEstimate ? (
                <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-3 text-sm text-slate-500">
                  Add a photo, then request a fallback estimate when a barcode or direct food match is not available.
                </div>
              ) : null}

              {carbEstimate ? (
                <div className="mt-5">
                  <CarbEstimateCard
                    estimate={carbEstimate}
                    onApplyTotal={(totalCarbs) =>
                      setForm((current) => ({
                        ...current,
                        carbsFinal: totalCarbs.toFixed(1)
                      }))
                    }
                    onEstimateChange={(nextEstimate) => {
                      setCarbEstimate(nextEstimate);
                      setCarbsEstimated(nextEstimate.totalCarbsG);
                    }}
                  />
                </div>
              ) : null}
            </section>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Tags</span>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                  name="tags"
                  onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))}
                  placeholder="breakfast, pre-bolus, high-fat"
                  type="text"
                  value={form.tags}
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Notes</span>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
                  name="notes"
                  onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                  placeholder="Felt low before eating, or label says 17 g carbs per bar"
                  type="text"
                  value={form.notes}
                />
              </label>
            </div>

            <section className="mt-5 rounded-[1.75rem] border border-white/70 bg-slate-50/80 p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">Foods in this meal</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    Search foods, enter a portion in grams, and roll the carb total back into the meal.
                  </p>
                </div>
                <button
                  className="inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
                  onClick={() => setIsFoodSearchOpen((current) => !current)}
                  type="button"
                >
                  {isFoodSearchOpen ? "Hide search" : "Search foods"}
                </button>
              </div>

              <div className="mt-4 space-y-3">
                {mealFoods === undefined ? (
                  <div className="rounded-[1.5rem] border border-dashed border-slate-300 bg-white/70 p-4 text-sm text-slate-500">
                    Loading meal foods...
                  </div>
                ) : mealFoods.length === 0 ? (
                  <div className="rounded-[1.5rem] border border-dashed border-slate-300 bg-white/70 p-4 text-sm leading-6 text-slate-500">
                    No foods added yet. Use search to add ingredients or packaged items with a portion size.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {mealFoods.map((mealFood) => (
                      <div
                        key={mealFood.id}
                        className="flex flex-col gap-3 rounded-[1.5rem] border border-white/70 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="font-medium text-slate-900">{mealFood.name}</p>
                          <p className="mt-1 text-sm text-slate-500">
                            {mealFood.portionG.toFixed(1)} g portion
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <p className="text-sm font-medium text-teal-800">
                            {mealFood.carbsForPortion.toFixed(1)} g carbs
                          </p>
                          <button
                            className="rounded-full border border-rose-200 px-3 py-1.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50"
                            onClick={() => void handleDeleteMealFood(mealFood.id)}
                            type="button"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 rounded-[1.5rem] bg-teal-50 px-4 py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.16em] text-teal-700">Food total</p>
                    <p className="mt-1 text-2xl font-semibold text-teal-950">{foodCarbTotal.toFixed(1)} g</p>
                  </div>
                  {suggestedFoodCarbs && form.carbsFinal !== suggestedFoodCarbs ? (
                    <button
                      className="inline-flex items-center justify-center rounded-full border border-teal-200 bg-white px-4 py-2.5 text-sm font-medium text-teal-800 transition hover:bg-teal-100"
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          carbsFinal: suggestedFoodCarbs
                        }))
                      }
                      type="button"
                    >
                      Use food total
                    </button>
                  ) : null}
                </div>
              </div>

              {isFoodSearchOpen ? (
                <div className="mt-5">
                  <FoodSearchPanel
                    description="Search foods, choose a portion in grams, and add the item to this meal draft."
                    mealId={workingMealId}
                    onFoodAdded={() => setIsFoodSearchOpen(false)}
                    title="Add foods to this meal"
                  />
                </div>
              ) : null}
            </section>
          </section>

          <aside className="space-y-5">
            <section className="rounded-[1.75rem] border border-dashed border-teal-300 bg-teal-50/80 p-5">
              <h3 className="text-lg font-semibold text-teal-950">Local-first workflow</h3>
              <p className="mt-3 text-sm leading-6 text-teal-900/80">
                Meals, photos, barcode lookups, food items, reminders, server-managed integrations, and export/import
                backups now stay inside the same app flow without putting API secrets in the browser.
              </p>
            </section>

            <section className="rounded-[1.75rem] border border-white/70 bg-white/90 p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
              <h3 className="text-lg font-semibold text-slate-900">What saves now</h3>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
                <li>Date and time of the meal.</li>
                <li>Full-size photo plus a 200px thumbnail for lists.</li>
                <li>Barcode-based packaged food lookup plus manual food search.</li>
                <li>Foods with portion sizes and per-item carb totals.</li>
                <li>The latest AI estimate total in grams.</li>
                <li>Description, confirmed carbs, notes, and tags.</li>
                <li>Records are stored locally in IndexedDB with edit support.</li>
              </ul>
            </section>
          </aside>
        </div>

        {error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
        ) : null}

        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-10 -mx-1 flex flex-col gap-3 rounded-[1.5rem] border border-white/70 bg-white/95 p-3 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)] sm:static sm:mx-0 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:flex-row">
          <button
            className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
            disabled={isSaving}
            type="submit"
          >
            {isSaving ? "Saving..." : isEditing ? "Save changes" : "Save meal"}
          </button>
          <Link
            className="inline-flex items-center justify-center rounded-full border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-white"
            to={isEditing ? "/meals" : "/"}
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
