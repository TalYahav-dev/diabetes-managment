import { ApiError } from "./errors.mjs";
import { getServerSecrets } from "./config.mjs";

const OPEN_FOOD_FACTS_SEARCH_URL = "https://world.openfoodfacts.org/cgi/search.pl";
const OPEN_FOOD_FACTS_PRODUCT_URL = "https://world.openfoodfacts.org/api/v2/product";
const USDA_SEARCH_URL = "https://api.nal.usda.gov/fdc/v1/foods/search";
const MAX_RESULTS = 16;
const OPEN_FOOD_FACTS_TIMEOUT_MS = 2500;
const USDA_TIMEOUT_MS = 3000;

function toNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const cleanedValue = value.replace(/[^0-9.]/g, "");
    const parsedValue = Number(cleanedValue);

    if (Number.isFinite(parsedValue)) {
      return parsedValue;
    }
  }

  return null;
}

function roundToSingleDecimal(value) {
  return Math.round(value * 10) / 10;
}

function normaliseText(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function parseServingSizeToGrams(servingSize) {
  if (!servingSize) {
    return null;
  }

  const gramsMatch = String(servingSize).match(/([0-9]+(?:[.,][0-9]+)?)\s*g/i);

  if (!gramsMatch) {
    return null;
  }

  const parsedValue = Number(gramsMatch[1]?.replace(",", "."));
  return Number.isFinite(parsedValue) ? parsedValue : null;
}

function dedupeFoodResults(results) {
  const byId = new Map();

  for (const result of results) {
    if (!byId.has(result.id)) {
      byId.set(result.id, result);
    }
  }

  const byName = new Map();

  for (const result of byId.values()) {
    const key = `${normaliseText(result.name)}::${normaliseText(result.brand)}`;

    if (!byName.has(key)) {
      byName.set(key, result);
    }
  }

  return Array.from(byName.values()).slice(0, MAX_RESULTS);
}

async function fetchWithTimeout(url, init, timeoutMs, timeoutMessage, failureMessage) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(504, timeoutMessage);
    }

    throw new ApiError(502, failureMessage);
  } finally {
    clearTimeout(timeoutId);
  }
}

function normaliseOpenFoodFactsProduct(product) {
  const nutriments = product?.nutriments ?? {};
  const name =
    (typeof product?.product_name === "string" && product.product_name.trim()) ||
    (typeof product?.generic_name === "string" && product.generic_name.trim()) ||
    null;
  const sourceId = typeof product?.code === "string" ? product.code : null;
  const carbsPer100g = toNumber(nutriments.carbohydrates_100g);

  if (!name || !sourceId || carbsPer100g === null) {
    return null;
  }

  const servingSizeG = toNumber(product?.serving_quantity) ?? parseServingSizeToGrams(product?.serving_size);
  const carbsPerServing =
    toNumber(nutriments.carbohydrates_serving) ??
    (servingSizeG !== null ? roundToSingleDecimal((carbsPer100g * servingSizeG) / 100) : null);

  return {
    brand: typeof product?.brands === "string" ? product.brands : null,
    carbsPer100g: roundToSingleDecimal(carbsPer100g),
    carbsPerServing,
    id: `openfoodfacts:${sourceId}`,
    name,
    nutrients: nutriments,
    servingSizeG,
    source: "openfoodfacts",
    sourceId
  };
}

function sanitiseBarcode(value) {
  return String(value ?? "").replace(/\D/g, "");
}

async function searchOpenFoodFacts(query) {
  const url = new URL(OPEN_FOOD_FACTS_SEARCH_URL);
  url.searchParams.set("search_terms", query);
  url.searchParams.set("search_simple", "1");
  url.searchParams.set("action", "process");
  url.searchParams.set("json", "1");
  url.searchParams.set("page_size", String(MAX_RESULTS));
  url.searchParams.set(
    "fields",
    "code,product_name,generic_name,brands,serving_size,serving_quantity,nutriments"
  );

  const response = await fetchWithTimeout(
    url.toString(),
    {
      headers: {
        Accept: "application/json",
        "User-Agent": "DiabetesMealTracker/1.0"
      }
    },
    OPEN_FOOD_FACTS_TIMEOUT_MS,
    "Open Food Facts search timed out.",
    "Open Food Facts search failed."
  );

  if (!response.ok) {
    throw new ApiError(502, "Open Food Facts search failed.");
  }

  const payload = await response.json();

  return (Array.isArray(payload?.products) ? payload.products : [])
    .map(normaliseOpenFoodFactsProduct)
    .filter((result) => result !== null);
}

async function lookupOpenFoodFactsBarcode(barcode) {
  const cleanBarcode = sanitiseBarcode(barcode);

  if (cleanBarcode.length < 8) {
    throw new ApiError(400, "Enter or scan a valid barcode with at least 8 digits.");
  }

  const url = new URL(`${OPEN_FOOD_FACTS_PRODUCT_URL}/${encodeURIComponent(cleanBarcode)}.json`);
  url.searchParams.set("fields", "code,product_name,generic_name,brands,serving_size,serving_quantity,nutriments");

  const response = await fetchWithTimeout(
    url.toString(),
    {
      headers: {
        Accept: "application/json",
        "User-Agent": "DiabetesMealTracker/1.0"
      }
    },
    OPEN_FOOD_FACTS_TIMEOUT_MS,
    "Open Food Facts barcode lookup timed out.",
    "Open Food Facts barcode lookup failed."
  );

  if (!response.ok) {
    throw new ApiError(502, "Open Food Facts barcode lookup failed.");
  }

  const payload = await response.json();

  if (payload?.status === 0 || !payload?.product) {
    throw new ApiError(404, `No Open Food Facts product was found for barcode ${cleanBarcode}.`);
  }

  const normalisedProduct = normaliseOpenFoodFactsProduct(payload.product);

  if (!normalisedProduct) {
    throw new ApiError(422, "The scanned product did not include usable carbohydrate data.");
  }

  return normalisedProduct;
}

function extractUsdaCarbs(food) {
  const nutrients = Array.isArray(food?.foodNutrients) ? food.foodNutrients : [];
  const carbNutrient = nutrients.find((nutrient) => nutrient?.nutrientId === 1005);

  return toNumber(carbNutrient?.value ?? carbNutrient?.amount);
}

function normaliseUsdaFood(food) {
  const sourceId =
    typeof food?.fdcId === "number" || typeof food?.fdcId === "string" ? String(food.fdcId) : null;
  const name = typeof food?.description === "string" ? food.description.trim() : null;
  const rawCarbs = extractUsdaCarbs(food);
  const brand =
    (typeof food?.brandOwner === "string" && food.brandOwner) ||
    (typeof food?.brandName === "string" && food.brandName) ||
    null;
  const servingSizeG = toNumber(food?.servingSize);
  const isBranded = typeof food?.dataType === "string" && /branded/i.test(food.dataType);

  if (!sourceId || !name || rawCarbs === null) {
    return null;
  }

  const carbsPer100g =
    isBranded && servingSizeG
      ? roundToSingleDecimal((rawCarbs / servingSizeG) * 100)
      : roundToSingleDecimal(rawCarbs);
  const carbsPerServing =
    servingSizeG !== null
      ? isBranded
        ? roundToSingleDecimal(rawCarbs)
        : roundToSingleDecimal((carbsPer100g * servingSizeG) / 100)
      : null;

  return {
    brand,
    carbsPer100g,
    carbsPerServing,
    id: `usda:${sourceId}`,
    name,
    nutrients: {
      foodNutrients: food?.foodNutrients ?? []
    },
    servingSizeG,
    source: "usda",
    sourceId
  };
}

async function searchUsdaFoods(query) {
  const { usdaApiKey } = getServerSecrets();

  if (!usdaApiKey) {
    return [];
  }

  const url = new URL(USDA_SEARCH_URL);
  url.searchParams.set("api_key", usdaApiKey);
  url.searchParams.set("query", query);
  url.searchParams.set("pageSize", String(MAX_RESULTS));

  const response = await fetchWithTimeout(
    url.toString(),
    {
      headers: {
        Accept: "application/json"
      }
    },
    USDA_TIMEOUT_MS,
    "USDA FoodData Central search timed out.",
    "USDA FoodData Central search failed."
  );

  if (!response.ok) {
    throw new ApiError(502, "USDA FoodData Central search failed.");
  }

  const payload = await response.json();

  return (Array.isArray(payload?.foods) ? payload.foods : [])
    .map(normaliseUsdaFood)
    .filter((result) => result !== null);
}

export async function searchFoods(query) {
  const searchTerm = String(query ?? "").trim();

  if (searchTerm.length < 2) {
    throw new ApiError(400, "Enter at least 2 characters to search foods.");
  }

  const [openFoodFactsResponse, usdaResponse] = await Promise.allSettled([
    searchOpenFoodFacts(searchTerm),
    searchUsdaFoods(searchTerm)
  ]);

  const aggregatedResults = [];

  if (openFoodFactsResponse.status === "fulfilled") {
    aggregatedResults.push(...openFoodFactsResponse.value);
  }

  if (usdaResponse.status === "fulfilled") {
    aggregatedResults.push(...usdaResponse.value);
  }

  if (aggregatedResults.length === 0) {
    if (openFoodFactsResponse.status === "rejected" && openFoodFactsResponse.reason instanceof ApiError) {
      throw openFoodFactsResponse.reason;
    }

    if (usdaResponse.status === "rejected" && usdaResponse.reason instanceof ApiError) {
      throw usdaResponse.reason;
    }

    throw new ApiError(502, "No food results are currently available.");
  }

  return dedupeFoodResults(aggregatedResults);
}

export async function lookupFoodByBarcode(barcode) {
  return lookupOpenFoodFactsBarcode(barcode);
}
