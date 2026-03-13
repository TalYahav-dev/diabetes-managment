import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";

import { getServerSecrets } from "./config.mjs";
import { ApiError } from "./errors.mjs";

const OPENAI_CARB_ESTIMATION_PROMPT = `
You are a nutrition analysis assistant for a person with Type 1 diabetes.

Return a structured carbohydrate estimate in grams for the food shown. Safety is more important than sounding confident. Do not invent nutrition-label values that are not clearly visible or supplied by the user.

Rules:
1. If a nutrition label, front-of-pack text, serving size, net weight, or other package text is visible, prioritize reading that text over visual guesswork.
2. If the user provides label text or serving details in notes or description, treat that as higher-trust evidence than a blurry image unless it clearly conflicts with the photo.
3. For a single packaged item such as a snack bar, yogurt cup, bottle, or bag, estimate carbs for the whole eaten item unless the user context says it was partial.
4. If exact label text is not legible, do not pretend it was read. Lower confidence to "low", use basis "visual-estimate" or "mixed", and explain the uncertainty in notes.
5. If label carbs and serving count are visible, use the label arithmetic directly.
6. If weight is visible and carbs are given per 100 g, calculate from the visible weight.
7. If multiple foods are present, break them out individually and keep the total at least as large as the sum of itemized foods.

Set basis to one of:
- "visible-label" when the answer mainly comes from readable packaging or nutrition text in the image
- "user-provided-context" when the answer mainly comes from user-supplied text
- "mixed" when both text and visual estimation were needed
- "visual-estimate" when it is mostly a visual guess

Use "high" confidence only when the visible label or user-provided nutrition details make the carb count specific. Packaged foods without readable text should usually be "low" confidence.
`.trim();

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

let openAiClient = null;
let openAiClientKey = null;

function getOpenAiClient() {
  const { openAiApiKey } = getServerSecrets();

  if (!openAiApiKey) {
    throw new ApiError(503, "OpenAI estimation is not configured on the server.");
  }

  if (!openAiClient || openAiClientKey !== openAiApiKey) {
    openAiClient = new OpenAI({
      apiKey: openAiApiKey
    });
    openAiClientKey = openAiApiKey;
  }

  return openAiClient;
}

function normaliseEstimate(estimate) {
  const foods = estimate.foods.map((food) => ({
    ...food,
    estimatedCarbsG: Math.round(food.estimatedCarbsG * 10) / 10,
    estimatedPortionG: Math.round(food.estimatedPortionG * 10) / 10
  }));
  const totalFromFoods = foods.reduce((sum, food) => sum + food.estimatedCarbsG, 0);

  return {
    ...estimate,
    foods,
    notes: estimate.notes.trim(),
    totalCarbsG: Math.round(Math.max(estimate.totalCarbsG, totalFromFoods) * 10) / 10
  };
}

export async function estimateMealCarbsFromPhoto({ description = "", notes = "", photoDataUrl }) {
  if (typeof photoDataUrl !== "string" || !photoDataUrl.startsWith("data:image/")) {
    throw new ApiError(400, "A meal photo data URL is required.");
  }

  const { openAiVisionModel } = getServerSecrets();
  const userContext = description.trim()
    ? `User meal description: ${description.trim()}`
    : "No user description was provided.";
  const notesContext = notes.trim() ? `User notes: ${notes.trim()}` : "No user notes were provided.";

  let completion;

  try {
    completion = await getOpenAiClient().chat.completions.parse({
      model: openAiVisionModel,
      messages: [
        {
          role: "system",
          content: OPENAI_CARB_ESTIMATION_PROMPT
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                "Analyze this meal photo and estimate carbohydrate content. " +
                `${userContext} ${notesContext} Return the requested JSON only.`
            },
            {
              type: "image_url",
              image_url: {
                detail: "high",
                url: photoDataUrl
              }
            }
          ]
        }
      ],
      temperature: 0,
      response_format: zodResponseFormat(OpenAiCarbEstimateSchema, "meal_carb_estimate"),
      store: false
    });
  } catch (error) {
    throw new ApiError(502, error instanceof Error ? error.message : "OpenAI estimation failed.");
  }

  const message = completion.choices[0]?.message;

  if (message?.refusal) {
    throw new ApiError(502, `OpenAI refused to analyze this photo: ${message.refusal}`);
  }

  if (!message?.parsed) {
    throw new ApiError(502, "OpenAI did not return a structured carb estimate.");
  }

  return normaliseEstimate(message.parsed);
}
