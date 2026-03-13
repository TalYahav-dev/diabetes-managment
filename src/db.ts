import Dexie, { type Table } from "dexie";

import type { Food, Meal, MealFood, Reminder, SettingRecord } from "./types";

class DiabetesMealTrackerDB extends Dexie {
  meals!: Table<Meal, string>;
  foods!: Table<Food, string>;
  mealFoods!: Table<MealFood, string>;
  reminders!: Table<Reminder, string>;
  settings!: Table<SettingRecord, string>;

  constructor() {
    super("DiabetesMealTracker");

    this.version(1).stores({
      meals: "id, timestamp, createdAt, updatedAt",
      foods: "id, source, name, cachedAt",
      mealFoods: "id, mealId, foodId",
      reminders: "id, type, enabled",
      settings: "key"
    });
  }
}

export const db = new DiabetesMealTrackerDB();

