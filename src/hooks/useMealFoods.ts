import { useLiveQuery } from "dexie-react-hooks";

import { db } from "../db";
import type { FoodSearchResult, MealFood } from "../types";
import { createId } from "../utils/id";

export function calculateCarbsForPortion(carbsPer100g: number, portionG: number) {
  return Math.round(((carbsPer100g * portionG) / 100) * 10) / 10;
}

export async function addFoodToMeal(mealId: string, food: FoodSearchResult, portionG: number) {
  const normalizedPortionG = Math.round(portionG * 10) / 10;
  const mealFood: MealFood = {
    id: createId(),
    mealId,
    foodId: food.id,
    name: food.name,
    portionG: normalizedPortionG,
    carbsForPortion: calculateCarbsForPortion(food.carbsPer100g, normalizedPortionG)
  };

  await db.transaction("rw", db.foods, db.mealFoods, async () => {
    await db.foods.put({
      ...food,
      cachedAt: new Date()
    });
    await db.mealFoods.add(mealFood);
  });

  return mealFood;
}

export async function deleteMealFood(mealFoodId: string) {
  await db.mealFoods.delete(mealFoodId);
}

export async function clearMealFoodsForMeal(mealId: string) {
  await db.mealFoods.where("mealId").equals(mealId).delete();
}

export async function seedMealFoodDraft(sourceMealId: string, draftMealId: string) {
  if (sourceMealId === draftMealId) {
    return;
  }

  await db.transaction("rw", db.mealFoods, async () => {
    const existingDraftRows = await db.mealFoods.where("mealId").equals(draftMealId).count();
    if (existingDraftRows > 0) {
      return;
    }

    const sourceRows = await db.mealFoods.where("mealId").equals(sourceMealId).toArray();
    if (sourceRows.length === 0) {
      return;
    }

      await db.mealFoods.bulkAdd(
        sourceRows.map((mealFood) => ({
          ...mealFood,
          id: createId(),
          mealId: draftMealId
        }))
      );
  });
}

export async function commitMealFoods(sourceMealId: string, targetMealId: string) {
  if (sourceMealId === targetMealId) {
    return;
  }

  await db.transaction("rw", db.mealFoods, async () => {
    const draftRows = await db.mealFoods.where("mealId").equals(sourceMealId).toArray();

    await db.mealFoods.where("mealId").equals(targetMealId).delete();

    if (draftRows.length > 0) {
      await db.mealFoods.bulkAdd(
        draftRows.map((mealFood) => ({
          ...mealFood,
          id: createId(),
          mealId: targetMealId
        }))
      );
    }

    await db.mealFoods.where("mealId").equals(sourceMealId).delete();
  });
}

export function useMealFoods(mealId?: string) {
  return useLiveQuery<MealFood[]>(async () => {
    if (!mealId) {
      return [];
    }

    const mealFoods = await db.mealFoods.where("mealId").equals(mealId).toArray();
    return mealFoods.sort((left, right) => left.name.localeCompare(right.name));
  }, [mealId]);
}
