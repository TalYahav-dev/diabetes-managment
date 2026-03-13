import { useLiveQuery } from "dexie-react-hooks";

import { db } from "../db";
import type { AppSettingKey, AppSettingValueMap, SettingRecord } from "../types";
import { DEFAULT_SETTINGS } from "../types";

export const LEGACY_CLIENT_SECRET_SETTING_KEYS = [
  "nightscoutUrl",
  "nightscoutToken",
  "usdaApiKey",
  "openAiApiKey",
  "openAiVisionModel"
] as const satisfies AppSettingKey[];
const LEGACY_CLIENT_SECRET_SETTING_KEY_SET = new Set<AppSettingKey>(LEGACY_CLIENT_SECRET_SETTING_KEYS);

export async function setSetting<K extends AppSettingKey>(
  key: K,
  value: AppSettingValueMap[K]
): Promise<void> {
  if (LEGACY_CLIENT_SECRET_SETTING_KEY_SET.has(key)) {
    return;
  }

  await db.settings.put({ key, value } satisfies SettingRecord<K>);
}

export async function clearLegacyClientSecrets(): Promise<void> {
  await db.transaction("rw", db.settings, async () => {
    for (const key of LEGACY_CLIENT_SECRET_SETTING_KEYS) {
      await db.settings.delete(key);
    }
  });
}

export async function saveSettings(partial: Partial<AppSettingValueMap>): Promise<void> {
  await db.transaction("rw", db.settings, async () => {
    for (const [key, value] of Object.entries(partial) as [
      AppSettingKey,
      AppSettingValueMap[AppSettingKey]
    ][]) {
      if (LEGACY_CLIENT_SECRET_SETTING_KEY_SET.has(key)) {
        continue;
      }

      await db.settings.put({ key, value });
    }
  });
}

export function useSettingsSnapshot() {
  return useLiveQuery<AppSettingValueMap>(async () => {
    const entries = await db.settings.toArray();
    const partialSettings = Object.fromEntries(entries.map((entry) => [entry.key, entry.value]));

    return {
      ...DEFAULT_SETTINGS,
      ...partialSettings
    } as AppSettingValueMap;
  }, []);
}
