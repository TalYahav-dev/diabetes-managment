import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SERVER_DIR = fileURLToPath(new URL(".", import.meta.url));
const PROJECT_ROOT = resolve(SERVER_DIR, "..");
const ENV_FILE_NAMES = [".env", ".env.local"];
const INITIAL_ENV_KEYS = new Set(Object.keys(process.env));

function parseEnvLine(line) {
  const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);

  if (!match) {
    return null;
  }

  const [, key, rawValue] = match;
  const trimmedValue = rawValue.trim();

  if (
    (trimmedValue.startsWith('"') && trimmedValue.endsWith('"')) ||
    (trimmedValue.startsWith("'") && trimmedValue.endsWith("'"))
  ) {
    return {
      key,
      value: trimmedValue.slice(1, -1)
    };
  }

  return {
    key,
    value: trimmedValue
  };
}

function loadEnvFile(fileName) {
  const filePath = resolve(PROJECT_ROOT, fileName);

  if (!existsSync(filePath)) {
    return;
  }

  const fileContents = readFileSync(filePath, "utf8");

  for (const line of fileContents.split(/\r?\n/)) {
    const trimmedLine = line.trim();

    if (!trimmedLine || trimmedLine.startsWith("#")) {
      continue;
    }

    const parsedLine = parseEnvLine(trimmedLine);

    if (!parsedLine) {
      continue;
    }

    if (INITIAL_ENV_KEYS.has(parsedLine.key)) {
      continue;
    }

    process.env[parsedLine.key] = parsedLine.value;
  }
}

for (const fileName of ENV_FILE_NAMES) {
  loadEnvFile(fileName);
}
