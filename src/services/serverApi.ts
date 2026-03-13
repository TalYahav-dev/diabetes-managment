import { z } from "zod/v3";

import type { BackendPublicConfig } from "../types";

const BackendPublicConfigSchema = z.object({
  integrations: z.object({
    nightscout: z.object({
      configured: z.boolean()
    }),
    openai: z.object({
      configured: z.boolean(),
      model: z.string().nullable()
    }),
    usda: z.object({
      configured: z.boolean()
    })
  }),
  securityMode: z.literal("server-managed-secrets")
});

export class ServerApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ServerApiError";
    this.status = status;
  }
}

async function readErrorMessage(response: Response) {
  try {
    const payload = (await response.json()) as { error?: unknown };

    if (typeof payload.error === "string" && payload.error.trim()) {
      return payload.error;
    }
  } catch {
    // Ignore JSON parsing issues for error payloads.
  }

  return response.statusText || `Request failed with status ${response.status}.`;
}

async function requestJson<T>(input: RequestInfo | URL, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);

  if (!response.ok) {
    throw new ServerApiError(response.status, await readErrorMessage(response));
  }

  const payload = await response.json();
  const parsedPayload = schema.safeParse(payload);

  if (!parsedPayload.success) {
    throw new Error("The server returned an unexpected response.");
  }

  return parsedPayload.data;
}

export async function fetchServerConfig(): Promise<BackendPublicConfig> {
  return requestJson("/api/config", BackendPublicConfigSchema);
}
