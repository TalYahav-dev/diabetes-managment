import { z } from "zod/v3";

import type { NightscoutSgvEntry } from "../types";
import { ServerApiError } from "./serverApi";

const directionSymbols: Record<string, string> = {
  DoubleDown: "↓↓",
  DoubleUp: "↑↑",
  Flat: "→",
  FortyFiveDown: "↘",
  FortyFiveUp: "↗",
  "NOT COMPUTABLE": "?",
  "RATE OUT OF RANGE": "!",
  SingleDown: "↓",
  SingleUp: "↑"
};

const NightscoutSgvEntrySchema = z.object({
  date: z.string(),
  dateString: z.string(),
  direction: z.string().nullable(),
  id: z.string(),
  sgv: z.number(),
  type: z.string().nullable()
});

const NightscoutEntriesSchema = z.array(NightscoutSgvEntrySchema);
const NightscoutConnectionResultSchema = z.object({
  latestEntry: NightscoutSgvEntrySchema.nullable()
});

interface NightscoutFetchOptions {
  count?: number;
  endDate?: Date;
  signal?: AbortSignal;
  startDate?: Date;
}

interface NightscoutConnectionResult {
  latestEntry: NightscoutSgvEntry | null;
}

function toEntry(rawEntry: z.infer<typeof NightscoutSgvEntrySchema>): NightscoutSgvEntry {
  return {
    ...rawEntry,
    date: new Date(rawEntry.date)
  };
}

async function readErrorMessage(response: Response) {
  try {
    const payload = (await response.json()) as { error?: unknown };

    if (typeof payload.error === "string" && payload.error.trim()) {
      return payload.error;
    }
  } catch {
    // Ignore malformed error bodies.
  }

  return response.statusText || "Nightscout request failed.";
}

export async function fetchNightscoutEntries(options: NightscoutFetchOptions): Promise<NightscoutSgvEntry[]> {
  const url = new URL("/api/nightscout/entries", window.location.origin);

  if (options.count) {
    url.searchParams.set("count", String(options.count));
  }

  if (options.startDate) {
    url.searchParams.set("startDate", options.startDate.toISOString());
  }

  if (options.endDate) {
    url.searchParams.set("endDate", options.endDate.toISOString());
  }

  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json"
    },
    signal: options.signal
  });

  if (!response.ok) {
    throw new ServerApiError(response.status, await readErrorMessage(response));
  }

  const payload = await response.json();
  const parsedPayload = NightscoutEntriesSchema.safeParse(payload);

  if (!parsedPayload.success) {
    throw new Error("Nightscout returned an unexpected response.");
  }

  return parsedPayload.data.map(toEntry);
}

export async function testNightscoutConnection(
  options?: Pick<NightscoutFetchOptions, "signal">
): Promise<NightscoutConnectionResult> {
  const response = await fetch("/api/nightscout/test", {
    headers: {
      Accept: "application/json"
    },
    method: "POST",
    signal: options?.signal
  });

  if (!response.ok) {
    throw new ServerApiError(response.status, await readErrorMessage(response));
  }

  const payload = await response.json();
  const parsedPayload = NightscoutConnectionResultSchema.safeParse(payload);

  if (!parsedPayload.success) {
    throw new Error("Nightscout test returned an unexpected response.");
  }

  return {
    latestEntry: parsedPayload.data.latestEntry ? toEntry(parsedPayload.data.latestEntry) : null
  };
}

export function getNightscoutDirectionSymbol(direction: string | null | undefined) {
  if (!direction) {
    return "•";
  }

  return directionSymbols[direction] ?? "•";
}

export function getNightscoutDirectionLabel(direction: string | null | undefined) {
  if (!direction) {
    return "Unknown trend";
  }

  return direction.replace(/([a-z])([A-Z])/g, "$1 $2");
}

export function isBgInTargetRange(sgv: number, targetMin = 70, targetMax = 180) {
  return sgv >= targetMin && sgv <= targetMax;
}
