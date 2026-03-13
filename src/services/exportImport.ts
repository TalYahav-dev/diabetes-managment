import { z } from "zod/v3";

import { db } from "../db";
import type { AppSettingKey, AppSettingValueMap, Food, Meal, MealFood, Reminder, SettingRecord } from "../types";

const APP_EXPORT_ID = "diabetes-meal-tracker";
const APP_EXPORT_VERSION = 1;

const ExportedDateSchema = z.string().refine((value) => !Number.isNaN(new Date(value).getTime()), {
  message: "Expected a valid ISO date string."
});

const ExportedPhotoSchema = z.object({
  dataUrl: z.string().startsWith("data:"),
  size: z.number().int().nonnegative(),
  type: z.string()
});

const ExportedMealSchema = z.object({
  id: z.string().min(1),
  timestamp: ExportedDateSchema,
  description: z.string(),
  photoBlob: ExportedPhotoSchema.nullable(),
  photoThumbnail: ExportedPhotoSchema.nullable(),
  carbsEstimated: z.number().nonnegative().nullable(),
  carbsFinal: z.number().nonnegative(),
  notes: z.string(),
  tags: z.array(z.string()),
  createdAt: ExportedDateSchema,
  updatedAt: ExportedDateSchema
});

const ExportedFoodSchema = z.object({
  id: z.string().min(1),
  source: z.enum(["openfoodfacts", "usda"]),
  sourceId: z.string().min(1),
  name: z.string().min(1),
  brand: z.string().nullable(),
  carbsPer100g: z.number().nonnegative(),
  servingSizeG: z.number().nonnegative().nullable(),
  carbsPerServing: z.number().nonnegative().nullable(),
  nutrients: z.record(z.unknown()),
  cachedAt: ExportedDateSchema
});

const ExportedMealFoodSchema = z.object({
  id: z.string().min(1),
  mealId: z.string().min(1),
  foodId: z.string().min(1).nullable(),
  name: z.string().min(1),
  portionG: z.number().nonnegative(),
  carbsForPortion: z.number().nonnegative()
});

const ExportedReminderSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["meal", "water", "custom"]),
  label: z.string().min(1),
  timeOfDay: z.string().regex(/^\d{2}:\d{2}$/),
  daysOfWeek: z.array(z.number().int().min(0).max(6)),
  enabled: z.boolean(),
  lastFiredAt: ExportedDateSchema.nullable()
});

const ExportedSettingSchema = z.discriminatedUnion("key", [
  z.object({ key: z.literal("nightscoutUrl"), value: z.string() }),
  z.object({ key: z.literal("nightscoutToken"), value: z.string() }),
  z.object({ key: z.literal("usdaApiKey"), value: z.string() }),
  z.object({ key: z.literal("openAiApiKey"), value: z.string() }),
  z.object({ key: z.literal("openAiVisionModel"), value: z.string() }),
  z.object({ key: z.literal("defaultCarbUnit"), value: z.enum(["grams"]) }),
  z.object({ key: z.literal("theme"), value: z.enum(["system", "light"]) }),
  z.object({ key: z.literal("exportFormat"), value: z.enum(["json"]) })
]);

const ExportPayloadSchema = z.object({
  app: z.literal(APP_EXPORT_ID),
  version: z.literal(APP_EXPORT_VERSION),
  exportedAt: ExportedDateSchema,
  options: z.object({
    includePhotos: z.boolean()
  }),
  tables: z.object({
    meals: z.array(ExportedMealSchema),
    foods: z.array(ExportedFoodSchema),
    mealFoods: z.array(ExportedMealFoodSchema),
    reminders: z.array(ExportedReminderSchema),
    settings: z.array(ExportedSettingSchema)
  })
});

type ExportedPhoto = z.infer<typeof ExportedPhotoSchema>;
type ExportedMeal = z.infer<typeof ExportedMealSchema>;
type ExportedSetting = z.infer<typeof ExportedSettingSchema>;
type ExportPayload = z.infer<typeof ExportPayloadSchema>;

export interface ExportOptions {
  includePhotos: boolean;
}

export interface ExportSummary {
  exportedAt: Date;
  foods: number;
  includePhotos: boolean;
  mealFoods: number;
  meals: number;
  mealsWithPhotos: number;
  reminders: number;
  settings: number;
}

export interface ImportDataSnapshot {
  foods: Food[];
  mealFoods: MealFood[];
  meals: Meal[];
  reminders: Reminder[];
  settings: SettingRecord[];
}

export interface ParsedImportPreview {
  data: ImportDataSnapshot;
  summary: ExportSummary;
}

function sortMeals(meals: Meal[]) {
  return [...meals].sort((left, right) => left.timestamp.getTime() - right.timestamp.getTime());
}

function sortFoods(foods: Food[]) {
  return [...foods].sort((left, right) => left.name.localeCompare(right.name));
}

function sortMealFoods(mealFoods: MealFood[]) {
  return [...mealFoods].sort((left, right) => {
    if (left.mealId !== right.mealId) {
      return left.mealId.localeCompare(right.mealId);
    }

    return left.name.localeCompare(right.name);
  });
}

function sortReminders(reminders: Reminder[]) {
  return [...reminders].sort((left, right) => {
    if (left.timeOfDay !== right.timeOfDay) {
      return left.timeOfDay.localeCompare(right.timeOfDay);
    }

    return left.label.localeCompare(right.label);
  });
}

function sortSettings(settings: SettingRecord[]) {
  return [...settings].sort((left, right) => left.key.localeCompare(right.key));
}

function countMealsWithPhotos(meals: Pick<Meal, "photoBlob" | "photoThumbnail">[]) {
  return meals.filter((meal) => meal.photoBlob !== null || meal.photoThumbnail !== null).length;
}

function summariseSnapshot(
  snapshot: Pick<ImportDataSnapshot, "foods" | "mealFoods" | "meals" | "reminders" | "settings">,
  options: ExportOptions,
  exportedAt: Date
): ExportSummary {
  return {
    exportedAt,
    foods: snapshot.foods.length,
    includePhotos: options.includePhotos,
    mealFoods: snapshot.mealFoods.length,
    meals: snapshot.meals.length,
    mealsWithPhotos: countMealsWithPhotos(snapshot.meals),
    reminders: snapshot.reminders.length,
    settings: snapshot.settings.length
  };
}

function assertUniqueValues(values: string[], label: string) {
  const seenValues = new Set<string>();

  for (const value of values) {
    if (seenValues.has(value)) {
      throw new Error(`Import validation failed: duplicate ${label} "${value}" was found.`);
    }

    seenValues.add(value);
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Unable to read an image blob."));
    reader.readAsDataURL(blob);
  });
}

function splitDataUrl(dataUrl: string) {
  const [header, encodedData] = dataUrl.split(",", 2);

  if (!header || encodedData === undefined) {
    throw new Error("Import validation failed: a meal photo could not be decoded.");
  }

  const mimeTypeMatch = header.match(/^data:([^;]+);base64$/);

  if (!mimeTypeMatch) {
    throw new Error("Import validation failed: an exported meal photo used an unsupported format.");
  }

  return {
    encodedData,
    mimeType: mimeTypeMatch[1]
  };
}

function dataUrlToBlob(photo: ExportedPhoto) {
  const { encodedData, mimeType } = splitDataUrl(photo.dataUrl);
  const byteString = atob(encodedData);
  const bytes = new Uint8Array(byteString.length);

  for (let index = 0; index < byteString.length; index += 1) {
    bytes[index] = byteString.charCodeAt(index);
  }

  return new Blob([bytes], { type: mimeType || photo.type || "application/octet-stream" });
}

async function serializeMeal(meal: Meal, includePhotos: boolean): Promise<ExportedMeal> {
  return {
    id: meal.id,
    timestamp: meal.timestamp.toISOString(),
    description: meal.description,
    photoBlob:
      includePhotos && meal.photoBlob
        ? {
            dataUrl: await blobToDataUrl(meal.photoBlob),
            size: meal.photoBlob.size,
            type: meal.photoBlob.type
          }
        : null,
    photoThumbnail:
      includePhotos && meal.photoThumbnail
        ? {
            dataUrl: await blobToDataUrl(meal.photoThumbnail),
            size: meal.photoThumbnail.size,
            type: meal.photoThumbnail.type
          }
        : null,
    carbsEstimated: meal.carbsEstimated,
    carbsFinal: meal.carbsFinal,
    notes: meal.notes,
    tags: meal.tags,
    createdAt: meal.createdAt.toISOString(),
    updatedAt: meal.updatedAt.toISOString()
  };
}

function deserializeMeal(meal: ExportedMeal): Meal {
  return {
    id: meal.id,
    timestamp: new Date(meal.timestamp),
    description: meal.description,
    photoBlob: meal.photoBlob ? dataUrlToBlob(meal.photoBlob) : null,
    photoThumbnail: meal.photoThumbnail ? dataUrlToBlob(meal.photoThumbnail) : null,
    carbsEstimated: meal.carbsEstimated,
    carbsFinal: meal.carbsFinal,
    notes: meal.notes,
    tags: meal.tags,
    createdAt: new Date(meal.createdAt),
    updatedAt: new Date(meal.updatedAt)
  };
}

function deserializeFood(food: ExportPayload["tables"]["foods"][number]): Food {
  return {
    ...food,
    cachedAt: new Date(food.cachedAt)
  };
}

function deserializeReminder(reminder: ExportPayload["tables"]["reminders"][number]): Reminder {
  return {
    ...reminder,
    lastFiredAt: reminder.lastFiredAt ? new Date(reminder.lastFiredAt) : null
  };
}

function deserializeSetting(setting: ExportPayload["tables"]["settings"][number]): SettingRecord {
  return setting as SettingRecord<AppSettingKey>;
}

function serializeSetting(setting: SettingRecord): ExportedSetting {
  return setting as ExportedSetting;
}

function buildSnapshotFromPayload(payload: ExportPayload): ImportDataSnapshot {
  assertUniqueValues(
    payload.tables.meals.map((meal) => meal.id),
    "meal id"
  );
  assertUniqueValues(
    payload.tables.foods.map((food) => food.id),
    "food id"
  );
  assertUniqueValues(
    payload.tables.mealFoods.map((mealFood) => mealFood.id),
    "meal food id"
  );
  assertUniqueValues(
    payload.tables.reminders.map((reminder) => reminder.id),
    "reminder id"
  );
  assertUniqueValues(
    payload.tables.settings.map((setting) => setting.key),
    "settings key"
  );

  return {
    foods: payload.tables.foods.map(deserializeFood),
    mealFoods: payload.tables.mealFoods,
    meals: payload.tables.meals.map(deserializeMeal),
    reminders: payload.tables.reminders.map(deserializeReminder),
    settings: payload.tables.settings.map(deserializeSetting)
  };
}

export function getExportFileName(exportedAt = new Date(), format: AppSettingValueMap["exportFormat"] = "json") {
  const compactTimestamp = exportedAt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  return `diabetes-meal-tracker-${compactTimestamp}.${format}`;
}

export async function buildExportPayload(options: ExportOptions): Promise<{
  payload: ExportPayload;
  summary: ExportSummary;
}> {
  const [meals, foods, mealFoods, reminders, settings] = await Promise.all([
    db.meals.toArray(),
    db.foods.toArray(),
    db.mealFoods.toArray(),
    db.reminders.toArray(),
    db.settings.toArray()
  ]);

  const exportedAt = new Date();
  const sortedMeals = sortMeals(meals);
  const snapshot: ImportDataSnapshot = {
    meals: sortedMeals,
    foods: sortFoods(foods),
    mealFoods: sortMealFoods(mealFoods),
    reminders: sortReminders(reminders),
    settings: sortSettings(settings)
  };

  const payload: ExportPayload = {
    app: APP_EXPORT_ID,
    version: APP_EXPORT_VERSION,
    exportedAt: exportedAt.toISOString(),
    options,
    tables: {
      meals: await Promise.all(snapshot.meals.map((meal) => serializeMeal(meal, options.includePhotos))),
      foods: snapshot.foods.map((food) => ({
        ...food,
        cachedAt: food.cachedAt.toISOString()
      })),
      mealFoods: snapshot.mealFoods,
      reminders: snapshot.reminders.map((reminder) => ({
        ...reminder,
        lastFiredAt: reminder.lastFiredAt ? reminder.lastFiredAt.toISOString() : null
      })),
      settings: snapshot.settings.map(serializeSetting)
    }
  };

  return {
    payload,
    summary: summariseSnapshot(snapshot, options, exportedAt)
  };
}

export async function parseImportPayload(rawText: string): Promise<ParsedImportPreview> {
  let parsedJson: unknown;

  try {
    parsedJson = JSON.parse(rawText);
  } catch (error) {
    throw new Error(error instanceof Error ? `Import validation failed: ${error.message}` : "Import validation failed: invalid JSON.");
  }

  const parsedPayload = ExportPayloadSchema.safeParse(parsedJson);

  if (!parsedPayload.success) {
    const firstIssue = parsedPayload.error.issues[0];
    throw new Error(
      `Import validation failed: ${firstIssue?.message ?? "the file does not match the expected export format."}`
    );
  }

  const data = buildSnapshotFromPayload(parsedPayload.data);
  const exportedAt = new Date(parsedPayload.data.exportedAt);

  return {
    data,
    summary: summariseSnapshot(data, parsedPayload.data.options, exportedAt)
  };
}

export async function importDataSnapshot(snapshot: ImportDataSnapshot): Promise<void> {
  await db.transaction("rw", [db.meals, db.foods, db.mealFoods, db.reminders, db.settings], async () => {
    await db.mealFoods.clear();
    await db.foods.clear();
    await db.reminders.clear();
    await db.settings.clear();
    await db.meals.clear();

    if (snapshot.meals.length > 0) {
      await db.meals.bulkPut(snapshot.meals);
    }

    if (snapshot.foods.length > 0) {
      await db.foods.bulkPut(snapshot.foods);
    }

    if (snapshot.mealFoods.length > 0) {
      await db.mealFoods.bulkPut(snapshot.mealFoods);
    }

    if (snapshot.reminders.length > 0) {
      await db.reminders.bulkPut(snapshot.reminders);
    }

    if (snapshot.settings.length > 0) {
      await db.settings.bulkPut(snapshot.settings);
    }
  });
}
