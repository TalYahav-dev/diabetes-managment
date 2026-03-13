export interface Meal {
  id: string;
  timestamp: Date;
  description: string;
  photoBlob: Blob | null;
  photoThumbnail: Blob | null;
  carbsEstimated: number | null;
  carbsFinal: number;
  notes: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface MealDraft {
  timestamp: Date;
  description: string;
  carbsFinal: number;
  carbsEstimated?: number | null;
  notes?: string;
  tags?: string[];
  photoBlob?: Blob | null;
  photoThumbnail?: Blob | null;
}

export interface Food {
  id: string;
  source: "openfoodfacts" | "usda";
  sourceId: string;
  name: string;
  brand: string | null;
  carbsPer100g: number;
  servingSizeG: number | null;
  carbsPerServing: number | null;
  nutrients: Record<string, unknown>;
  cachedAt: Date;
}

export interface FoodSearchResult {
  id: string;
  source: "openfoodfacts" | "usda";
  sourceId: string;
  name: string;
  brand: string | null;
  carbsPer100g: number;
  servingSizeG: number | null;
  carbsPerServing: number | null;
  nutrients: Record<string, unknown>;
}

export interface MealFood {
  id: string;
  mealId: string;
  foodId: string | null;
  name: string;
  portionG: number;
  carbsForPortion: number;
}

export interface Reminder {
  id: string;
  type: "meal" | "water" | "custom";
  label: string;
  timeOfDay: string;
  daysOfWeek: number[];
  enabled: boolean;
  lastFiredAt: Date | null;
}

export interface ReminderDraft {
  type: Reminder["type"];
  label: string;
  timeOfDay: string;
  daysOfWeek: number[];
  enabled?: boolean;
  lastFiredAt?: Date | null;
}

export type NightscoutRangeHours = 3 | 6 | 12 | 24;

export interface NightscoutSgvEntry {
  id: string;
  sgv: number;
  date: Date;
  dateString: string;
  direction: string | null;
  type: string | null;
}

export interface AppSettingValueMap {
  nightscoutUrl: string;
  nightscoutToken: string;
  usdaApiKey: string;
  openAiApiKey: string;
  openAiVisionModel: string;
  defaultCarbUnit: "grams";
  theme: "system" | "light";
  exportFormat: "json";
}

export type AppSettingKey = keyof AppSettingValueMap;

export interface SettingRecord<K extends AppSettingKey = AppSettingKey> {
  key: K;
  value: AppSettingValueMap[K];
}

export const DEFAULT_SETTINGS: AppSettingValueMap = {
  nightscoutUrl: "",
  nightscoutToken: "",
  usdaApiKey: "",
  openAiApiKey: "",
  openAiVisionModel: "gpt-4o-mini",
  defaultCarbUnit: "grams",
  theme: "system",
  exportFormat: "json"
};

export interface OpenAiEstimatedFood {
  name: string;
  estimatedPortionG: number;
  estimatedCarbsG: number;
}

export type OpenAiEstimateBasis =
  | "visual-estimate"
  | "visible-label"
  | "mixed"
  | "user-provided-context";

export interface OpenAiCarbEstimate {
  foods: OpenAiEstimatedFood[];
  totalCarbsG: number;
  confidence: "low" | "medium" | "high";
  basis: OpenAiEstimateBasis;
  notes: string;
}

export interface BackendPublicConfig {
  integrations: {
    nightscout: {
      configured: boolean;
    };
    openai: {
      configured: boolean;
      model: string | null;
    };
    usda: {
      configured: boolean;
    };
  };
  securityMode: "server-managed-secrets";
}
