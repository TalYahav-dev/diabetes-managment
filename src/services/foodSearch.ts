import { z } from "zod/v3";

import { db } from "../db";
import type { Food, FoodSearchResult } from "../types";
import { ServerApiError } from "./serverApi";

const FoodSearchResultSchema = z.object({
  brand: z.string().nullable(),
  carbsPer100g: z.number().nonnegative(),
  carbsPerServing: z.number().nonnegative().nullable(),
  id: z.string().min(1),
  name: z.string().min(1),
  nutrients: z.record(z.unknown()),
  servingSizeG: z.number().nonnegative().nullable(),
  source: z.enum(["openfoodfacts", "usda"]),
  sourceId: z.string().min(1)
});

const FoodSearchResultsSchema = z.array(FoodSearchResultSchema);

interface FoodSearchOptions {
  signal?: AbortSignal;
}

function toCachedFood(result: FoodSearchResult): Food {
  return {
    ...result,
    cachedAt: new Date()
  };
}

async function cacheFoods(results: FoodSearchResult[]) {
  if (results.length === 0) {
    return;
  }

  await db.foods.bulkPut(results.map(toCachedFood));
}

async function readFoodSearchError(response: Response) {
  let message = "Food search failed.";

  try {
    const payload = (await response.json()) as { error?: unknown };

    if (typeof payload.error === "string" && payload.error.trim()) {
      message = payload.error;
    }
  } catch {
    // Ignore malformed error bodies.
  }

  return message;
}

export async function searchFoods(query: string, options?: FoodSearchOptions) {
  const searchTerm = query.trim();

  if (searchTerm.length < 2) {
    return [];
  }

  const url = new URL("/api/foods/search", window.location.origin);
  url.searchParams.set("q", searchTerm);

  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json"
    },
    signal: options?.signal
  });

  if (!response.ok) {
    throw new ServerApiError(response.status, await readFoodSearchError(response));
  }

  const payload = await response.json();
  const parsedPayload = FoodSearchResultsSchema.safeParse(payload);

  if (!parsedPayload.success) {
    throw new Error("Food search returned an unexpected response.");
  }

  await cacheFoods(parsedPayload.data);

  return parsedPayload.data;
}

export async function lookupFoodByBarcode(barcode: string, options?: FoodSearchOptions) {
  const cleanBarcode = barcode.replace(/\D/g, "");

  if (cleanBarcode.length < 8) {
    throw new Error("Enter or scan a valid barcode with at least 8 digits.");
  }

  const response = await fetch(`/api/foods/barcode/${encodeURIComponent(cleanBarcode)}`, {
    headers: {
      Accept: "application/json"
    },
    signal: options?.signal
  });

  if (!response.ok) {
    throw new ServerApiError(response.status, await readFoodSearchError(response));
  }

  const payload = await response.json();
  const parsedPayload = FoodSearchResultSchema.safeParse(payload);

  if (!parsedPayload.success) {
    throw new Error("Barcode lookup returned an unexpected response.");
  }

  await cacheFoods([parsedPayload.data]);

  return parsedPayload.data;
}
