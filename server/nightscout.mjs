import { createHash } from "node:crypto";

import { getServerSecrets } from "./config.mjs";
import { ApiError } from "./errors.mjs";

const ENTRIES_PATH = "api/v1/entries/sgv.json";

function normaliseBaseUrl(baseUrl) {
  const trimmedUrl = String(baseUrl ?? "").trim();

  if (!trimmedUrl) {
    throw new ApiError(503, "Nightscout is not configured on the server.");
  }

  let url;

  try {
    url = new URL(trimmedUrl);
  } catch {
    throw new ApiError(500, "The server Nightscout URL is invalid.");
  }

  if (!url.pathname.endsWith("/")) {
    url.pathname = `${url.pathname}/`;
  }

  url.search = "";
  url.hash = "";

  return url.toString();
}

function stripTokenPrefix(value) {
  return String(value ?? "").replace(/^\?token=/i, "").replace(/^token=/i, "").trim();
}

function buildAuthAttempts(authValue) {
  const trimmedValue = String(authValue ?? "").trim();

  if (!trimmedValue) {
    return [{ type: "none" }];
  }

  if (/^\?token=/i.test(trimmedValue) || /^token=/i.test(trimmedValue)) {
    const token = stripTokenPrefix(trimmedValue);
    return token ? [{ type: "token", value: token }] : [{ type: "none" }];
  }

  return [
    { type: "secret", value: trimmedValue },
    { type: "token", value: trimmedValue }
  ];
}

function sha1Hex(value) {
  return createHash("sha1").update(value).digest("hex");
}

function buildEntriesUrl({ attempt, baseUrl, count, endDate, startDate }) {
  const url = new URL(ENTRIES_PATH, baseUrl);

  if (count) {
    url.searchParams.set("count", String(count));
  }

  if (startDate) {
    url.searchParams.set("find[dateString][$gte]", startDate.toISOString());
  }

  if (endDate) {
    url.searchParams.set("find[dateString][$lte]", endDate.toISOString());
  }

  if (attempt.type === "token" && attempt.value) {
    url.searchParams.set("token", stripTokenPrefix(attempt.value));
  }

  return url;
}

function toNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsedValue = Number(value);

    if (Number.isFinite(parsedValue)) {
      return parsedValue;
    }
  }

  return null;
}

function normaliseNightscoutEntry(rawEntry) {
  const sgv = toNumber(rawEntry?.sgv);
  const epochMs = toNumber(rawEntry?.date);
  const parsedDate =
    epochMs !== null
      ? new Date(epochMs)
      : typeof rawEntry?.dateString === "string"
        ? new Date(rawEntry.dateString)
        : null;

  if (sgv === null || !parsedDate || Number.isNaN(parsedDate.getTime())) {
    return null;
  }

  return {
    date: parsedDate.toISOString(),
    dateString:
      typeof rawEntry?.dateString === "string" && rawEntry.dateString
        ? rawEntry.dateString
        : parsedDate.toISOString(),
    direction: typeof rawEntry?.direction === "string" ? rawEntry.direction : null,
    id:
      (typeof rawEntry?._id === "string" && rawEntry._id) ||
      (typeof rawEntry?.dateString === "string" && rawEntry.dateString) ||
      String(parsedDate.getTime()),
    sgv: Math.round(sgv),
    type: typeof rawEntry?.type === "string" ? rawEntry.type : null
  };
}

function isAuthFailure(status) {
  return status === 401 || status === 403;
}

function mapNightscoutError(status, statusText) {
  if (status === 401 || status === 403) {
    return new ApiError(status, "Nightscout rejected the configured credentials.");
  }

  if (status === 404) {
    return new ApiError(status, "Nightscout did not expose the expected SGV endpoint.");
  }

  return new ApiError(status, statusText || `Nightscout returned ${status}.`);
}

async function fetchNightscoutAttempt(options, attempt) {
  const { nightscoutUrl } = getServerSecrets();
  const url = buildEntriesUrl({
    attempt,
    baseUrl: normaliseBaseUrl(nightscoutUrl),
    count: options.count,
    endDate: options.endDate,
    startDate: options.startDate
  });
  const headers = new Headers({
    Accept: "application/json"
  });

  if (attempt.type === "secret" && attempt.value) {
    headers.set("api-secret", sha1Hex(attempt.value));
  }

  let response;

  try {
    response = await fetch(url.toString(), {
      headers,
      signal: options.signal
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    throw new ApiError(502, "Unable to reach Nightscout from the server.");
  }

  if (!response.ok) {
    throw mapNightscoutError(response.status, response.statusText);
  }

  const payload = await response.json();

  if (!Array.isArray(payload)) {
    throw new ApiError(502, "Nightscout returned an unexpected SGV response.");
  }

  return payload
    .map(normaliseNightscoutEntry)
    .filter((entry) => entry !== null)
    .sort((left, right) => new Date(left.date).getTime() - new Date(right.date).getTime());
}

export async function fetchNightscoutEntries(options = {}) {
  const { nightscoutAuth } = getServerSecrets();
  const authAttempts = buildAuthAttempts(nightscoutAuth);
  let lastError = null;

  for (const attempt of authAttempts) {
    try {
      return await fetchNightscoutAttempt(options, attempt);
    } catch (error) {
      lastError = error;

      if (attempt.type === "secret" && error instanceof ApiError && isAuthFailure(error.status)) {
        continue;
      }

      throw error;
    }
  }

  throw lastError ?? new ApiError(502, "Nightscout request failed.");
}

export async function testNightscoutConnection(options = {}) {
  const entries = await fetchNightscoutEntries({
    ...options,
    count: 1
  });

  return {
    latestEntry: entries.at(-1) ?? null
  };
}
