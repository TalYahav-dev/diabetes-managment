import { z } from "zod/v3";

import type { OpenAiCarbEstimate } from "../types";
import { ServerApiError } from "./serverApi";

export const DEFAULT_OPENAI_VISION_MODEL = "gpt-4o-mini";

const OpenAiEstimatedFoodSchema = z.object({
  name: z.string().min(1),
  estimatedPortionG: z.number().nonnegative(),
  estimatedCarbsG: z.number().nonnegative()
});

const OpenAiCarbEstimateSchema = z.object({
  foods: z.array(OpenAiEstimatedFoodSchema),
  totalCarbsG: z.number().nonnegative(),
  confidence: z.enum(["low", "medium", "high"]),
  basis: z.enum(["visual-estimate", "visible-label", "mixed", "user-provided-context"]),
  notes: z.string()
});

interface EstimateMealCarbsOptions {
  description?: string;
  notes?: string;
  photoBlob: Blob;
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Unable to read file."));
    reader.readAsDataURL(blob);
  });
}

function normaliseEstimate(estimate: OpenAiCarbEstimate): OpenAiCarbEstimate {
  const foods = estimate.foods.map((food) => ({
    ...food,
    estimatedPortionG: Math.round(food.estimatedPortionG * 10) / 10,
    estimatedCarbsG: Math.round(food.estimatedCarbsG * 10) / 10
  }));
  const totalFromFoods = foods.reduce((sum, food) => sum + food.estimatedCarbsG, 0);

  return {
    ...estimate,
    foods,
    notes: estimate.notes.trim(),
    totalCarbsG: Math.round(Math.max(estimate.totalCarbsG, totalFromFoods) * 10) / 10
  };
}

export async function estimateMealCarbsFromPhoto({
  description,
  notes,
  photoBlob
}: EstimateMealCarbsOptions): Promise<OpenAiCarbEstimate> {
  const photoDataUrl = await blobToDataUrl(photoBlob);

  if (!photoDataUrl) {
    throw new Error("Unable to read the selected meal photo.");
  }

  const response = await fetch("/api/openai/estimate", {
    body: JSON.stringify({
      description: description?.trim() ?? "",
      notes: notes?.trim() ?? "",
      photoDataUrl
    }),
    headers: {
      "Content-Type": "application/json"
    },
    method: "POST"
  });

  if (!response.ok) {
    let message = "Unable to generate an estimate.";

    try {
      const payload = (await response.json()) as { error?: unknown };

      if (typeof payload.error === "string" && payload.error.trim()) {
        message = payload.error;
      }
    } catch {
      // Ignore malformed error payloads.
    }

    throw new ServerApiError(response.status, message);
  }

  const payload = await response.json();
  const parsedPayload = OpenAiCarbEstimateSchema.safeParse(payload);

  if (!parsedPayload.success) {
    throw new Error("OpenAI estimation returned an unexpected response.");
  }

  return normaliseEstimate(parsedPayload.data);
}
