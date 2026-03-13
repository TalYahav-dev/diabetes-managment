import { useLiveQuery } from "dexie-react-hooks";

import { db } from "../db";
import type { Meal, MealDraft } from "../types";
import { endOfDay, startOfDay } from "../utils/date";
import { createId } from "../utils/id";

function normaliseMeal(draft: MealDraft, existingMeal?: Meal): Meal {
  const now = new Date();

  return {
    id: existingMeal?.id ?? createId(),
    timestamp: draft.timestamp,
    description: draft.description.trim(),
    photoBlob: draft.photoBlob === undefined ? existingMeal?.photoBlob ?? null : draft.photoBlob,
    photoThumbnail:
      draft.photoThumbnail === undefined ? existingMeal?.photoThumbnail ?? null : draft.photoThumbnail,
    carbsEstimated:
      draft.carbsEstimated === undefined ? existingMeal?.carbsEstimated ?? null : draft.carbsEstimated,
    carbsFinal: draft.carbsFinal,
    notes: draft.notes === undefined ? existingMeal?.notes ?? "" : draft.notes.trim(),
    tags:
      draft.tags === undefined
        ? existingMeal?.tags ?? []
        : draft.tags.map((tag) => tag.trim()).filter(Boolean),
    createdAt: existingMeal?.createdAt ?? now,
    updatedAt: now
  };
}

export async function saveMeal(draft: MealDraft, mealId?: string): Promise<Meal> {
  const existingMeal = mealId ? await db.meals.get(mealId) : undefined;
  const meal = {
    ...normaliseMeal(draft, existingMeal),
    id: existingMeal?.id ?? mealId ?? createId()
  };
  await db.meals.put(meal);
  return meal;
}

export async function deleteMeal(mealId: string): Promise<void> {
  await db.transaction("rw", db.meals, db.mealFoods, async () => {
    await db.mealFoods.where("mealId").equals(mealId).delete();
    await db.meals.delete(mealId);
  });
}

export function useMeal(mealId?: string) {
  return useLiveQuery<Meal | null>(async () => {
    if (!mealId) {
      return null;
    }

    const meal = await db.meals.get(mealId);
    return meal ?? null;
  },
    [mealId]
  );
}

export function useMealHistory() {
  return useLiveQuery<Meal[]>(() => db.meals.orderBy("timestamp").reverse().toArray(), []);
}

export function useTodayMeals(referenceDate = new Date()) {
  const rangeStart = startOfDay(referenceDate);
  const rangeEnd = endOfDay(referenceDate);

  return useLiveQuery<Meal[]>(async () => {
    const meals = await db.meals
      .where("timestamp")
      .between(rangeStart, rangeEnd, true, true)
      .toArray();

    return meals.sort((left, right) => left.timestamp.getTime() - right.timestamp.getTime());
  }, [rangeEnd.getTime(), rangeStart.getTime()]);
}
