import { useEffect, useState } from "react";

import { fetchServerConfig } from "../services/serverApi";
import type { BackendPublicConfig } from "../types";

let cachedServerConfig: BackendPublicConfig | null = null;
let pendingServerConfigRequest: Promise<BackendPublicConfig> | null = null;

async function loadServerConfig(force = false) {
  if (!force && cachedServerConfig) {
    return cachedServerConfig;
  }

  if (!force && pendingServerConfigRequest) {
    return pendingServerConfigRequest;
  }

  pendingServerConfigRequest = fetchServerConfig()
    .then((config) => {
      cachedServerConfig = config;
      return config;
    })
    .finally(() => {
      pendingServerConfigRequest = null;
    });

  return pendingServerConfigRequest;
}

export function clearCachedServerConfig() {
  cachedServerConfig = null;
  pendingServerConfigRequest = null;
}

export function useServerConfig() {
  const [config, setConfig] = useState<BackendPublicConfig | null>(cachedServerConfig);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(cachedServerConfig === null);

  useEffect(() => {
    let isCancelled = false;

    setIsLoading(cachedServerConfig === null);

    void loadServerConfig()
      .then((nextConfig) => {
        if (!isCancelled) {
          setConfig(nextConfig);
          setError(null);
        }
      })
      .catch((nextError) => {
        if (!isCancelled) {
          setError(nextError instanceof Error ? nextError.message : "Unable to load server configuration.");
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, []);

  async function refresh() {
    setIsLoading(true);

    try {
      const nextConfig = await loadServerConfig(true);
      setConfig(nextConfig);
      setError(null);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Unable to load server configuration.");
    } finally {
      setIsLoading(false);
    }
  }

  return {
    config,
    error,
    isLoading,
    refresh
  };
}
