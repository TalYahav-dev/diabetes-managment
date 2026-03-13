import { createReadStream, existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { getPublicConfig, getServerBinding } from "./config.mjs";
import { ApiError } from "./errors.mjs";
import { lookupFoodByBarcode, searchFoods } from "./foodSearch.mjs";
import { fetchNightscoutEntries, testNightscoutConnection } from "./nightscout.mjs";
import { estimateMealCarbsFromPhoto } from "./openai.mjs";

const SERVER_DIR = fileURLToPath(new URL(".", import.meta.url));
const DIST_DIR = resolve(SERVER_DIR, "../dist");

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff2": "font/woff2"
};

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload));
}

function sendText(response, status, body) {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "text/plain; charset=utf-8"
  });
  response.end(body);
}

function toSafeInteger(value, label) {
  if (value === null) {
    return undefined;
  }

  const parsedValue = Number(value);

  if (!Number.isInteger(parsedValue) || parsedValue < 0) {
    throw new ApiError(400, `${label} must be a non-negative integer.`);
  }

  return parsedValue;
}

function toDate(value, label) {
  if (value === null) {
    return undefined;
  }

  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    throw new ApiError(400, `${label} must be a valid ISO date string.`);
  }

  return parsedDate;
}

function readJsonBody(request, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];

    request.on("data", (chunk) => {
      size += chunk.length;

      if (size > maxBytes) {
        reject(new ApiError(413, "Request body exceeded the allowed size."));
        request.destroy();
        return;
      }

      chunks.push(chunk);
    });

    request.on("end", () => {
      const rawBody = Buffer.concat(chunks).toString("utf8");

      if (!rawBody) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(rawBody));
      } catch {
        reject(new ApiError(400, "Request body must be valid JSON."));
      }
    });

    request.on("error", reject);
  });
}

function toErrorResponse(error) {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403 || error.status === 404) {
      return {
        message: error.message,
        status: 502
      };
    }

    return {
      message: error.message,
      status: error.status
    };
  }

  return {
    message: error instanceof Error ? error.message : "Internal server error.",
    status: 500
  };
}

function hasFileExtension(pathname) {
  return extname(pathname).length > 0;
}

async function serveStaticAsset(requestUrl, response) {
  if (!existsSync(DIST_DIR)) {
    sendText(
      response,
      503,
      "The frontend build output was not found. Run `npm run build` before starting the production server."
    );
    return;
  }

  const decodedPathname = decodeURIComponent(requestUrl.pathname);
  const requestedPath = decodedPathname === "/" ? "/index.html" : decodedPathname;
  const resolvedPath = resolve(DIST_DIR, `.${requestedPath}`);

  if (!resolvedPath.startsWith(DIST_DIR)) {
    sendText(response, 403, "Forbidden");
    return;
  }

  try {
    const fileStats = await stat(resolvedPath);

    if (!fileStats.isFile()) {
      throw new Error("Not a file");
    }

    response.writeHead(200, {
      "Content-Type": MIME_TYPES[extname(resolvedPath)] || "application/octet-stream"
    });
    createReadStream(resolvedPath).pipe(response);
    return;
  } catch {
    if (hasFileExtension(decodedPathname)) {
      sendText(response, 404, "Not found");
      return;
    }
  }

  const indexHtml = await readFile(join(DIST_DIR, "index.html"), "utf8");

  response.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8"
  });
  response.end(indexHtml);
}

async function handleApiRequest(request, response, requestUrl) {
  if (request.method === "GET" && requestUrl.pathname === "/api/health") {
    sendJson(response, 200, {
      ok: true
    });
    return;
  }

  if (request.method === "GET" && requestUrl.pathname === "/api/config") {
    sendJson(response, 200, getPublicConfig());
    return;
  }

  if (request.method === "GET" && requestUrl.pathname === "/api/foods/search") {
    const query = requestUrl.searchParams.get("q");
    sendJson(response, 200, await searchFoods(query));
    return;
  }

  if (request.method === "GET" && requestUrl.pathname.startsWith("/api/foods/barcode/")) {
    const barcode = decodeURIComponent(requestUrl.pathname.replace("/api/foods/barcode/", ""));
    sendJson(response, 200, await lookupFoodByBarcode(barcode));
    return;
  }

  if (request.method === "GET" && requestUrl.pathname === "/api/nightscout/entries") {
    sendJson(
      response,
      200,
      await fetchNightscoutEntries({
        count: toSafeInteger(requestUrl.searchParams.get("count"), "count"),
        endDate: toDate(requestUrl.searchParams.get("endDate"), "endDate"),
        startDate: toDate(requestUrl.searchParams.get("startDate"), "startDate")
      })
    );
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/nightscout/test") {
    sendJson(response, 200, await testNightscoutConnection());
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/openai/estimate") {
    const body = await readJsonBody(request);

    sendJson(
      response,
      200,
      await estimateMealCarbsFromPhoto({
        description: typeof body.description === "string" ? body.description : "",
        notes: typeof body.notes === "string" ? body.notes : "",
        photoDataUrl: body.photoDataUrl
      })
    );
    return;
  }

  throw new ApiError(404, "API endpoint not found.");
}

async function handleRequest(request, response) {
  const requestUrl = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);

  try {
    if (requestUrl.pathname.startsWith("/api/")) {
      await handleApiRequest(request, response, requestUrl);
      return;
    }

    await serveStaticAsset(requestUrl, response);
  } catch (error) {
    const { message, status } = toErrorResponse(error);

    if (status >= 500) {
      console.error(error);
    }

    if (requestUrl.pathname.startsWith("/api/")) {
      sendJson(response, status, { error: message });
      return;
    }

    sendText(response, status, message);
  }
}

export function createAppServer() {
  return createServer((request, response) => {
    void handleRequest(request, response);
  });
}

const isMainModule = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (isMainModule) {
  const { host, port } = getServerBinding();
  const { integrations } = getPublicConfig();
  const server = createAppServer();

  server.listen(port, host, () => {
    console.log(`Server listening on http://${host}:${port}`);
    console.log(
      `Integrations: OpenAI=${integrations.openai.configured ? "configured" : "missing"}, ` +
        `Nightscout=${integrations.nightscout.configured ? "configured" : "missing"}, ` +
        `USDA=${integrations.usda.configured ? "configured" : "missing"}`
    );
  });
}
