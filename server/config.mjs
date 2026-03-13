import "./loadEnv.mjs";

const DEFAULT_OPENAI_VISION_MODEL = "gpt-4o-mini";
const DEFAULT_LOCAL_HOST = "127.0.0.1";
const DEFAULT_PRODUCTION_HOST = "0.0.0.0";
const DEFAULT_PORT = 8787;

function normaliseEnvValue(value) {
  return typeof value === "string" ? value.trim() : "";
}

function parsePort(value) {
  if (!value) {
    return DEFAULT_PORT;
  }

  const parsedPort = Number(value);

  if (!Number.isInteger(parsedPort) || parsedPort <= 0 || parsedPort > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  return parsedPort;
}

export function getServerSecrets() {
  return {
    nightscoutAuth: normaliseEnvValue(process.env.NIGHTSCOUT_AUTH),
    nightscoutUrl: normaliseEnvValue(process.env.NIGHTSCOUT_URL),
    openAiApiKey: normaliseEnvValue(process.env.OPENAI_API_KEY),
    openAiVisionModel: normaliseEnvValue(process.env.OPENAI_VISION_MODEL) || DEFAULT_OPENAI_VISION_MODEL,
    usdaApiKey: normaliseEnvValue(process.env.USDA_API_KEY)
  };
}

export function getPublicConfig() {
  const secrets = getServerSecrets();

  return {
    integrations: {
      nightscout: {
        configured: secrets.nightscoutUrl.length > 0
      },
      openai: {
        configured: secrets.openAiApiKey.length > 0,
        model: secrets.openAiApiKey.length > 0 ? secrets.openAiVisionModel : null
      },
      usda: {
        configured: secrets.usdaApiKey.length > 0
      }
    },
    securityMode: "server-managed-secrets"
  };
}

export function getServerBinding() {
  const configuredHost = normaliseEnvValue(process.env.HOST);
  const configuredPort = normaliseEnvValue(process.env.PORT);

  return {
    host:
      configuredHost ||
      (configuredPort ? DEFAULT_PRODUCTION_HOST : DEFAULT_LOCAL_HOST),
    port: parsePort(configuredPort)
  };
}
