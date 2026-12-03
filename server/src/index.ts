import { existsSync } from "node:fs";
import path from "node:path";
import { createApp } from "./app.js";

const DEFAULT_PORT = 3001;

function readPort(value: string | undefined): number {
  if (value === undefined || value === "") return DEFAULT_PORT;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be an integer between 1 and 65535 (got "${value}")`);
  }
  return port;
}

/** TRUST_PROXY is the number of proxies in front of the server (e.g. 1 behind a host's load balancer). */
function readTrustProxy(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 0) {
    throw new Error(`TRUST_PROXY must be a whole number of proxies, like 1 (got "${value}")`);
  }
  return hops;
}

/**
 * Finds the built web app. npm runs server scripts from the server folder, so
 * the default is ../client/dist; CLIENT_DIST_DIR overrides it. During
 * `npm run dev`, Vite serves the client with hot reload, so a possibly stale
 * build is never served.
 */
function findClientDir(): string | undefined {
  if (process.env.npm_lifecycle_event === "dev") return undefined;
  const dir = path.resolve(process.env.CLIENT_DIST_DIR?.trim() || "../client/dist");
  return existsSync(path.join(dir, "index.html")) ? dir : undefined;
}

const port = readPort(process.env.PORT);
const trustProxy = readTrustProxy(process.env.TRUST_PROXY);
const clientDir = findClientDir();
const placesApiKey = process.env.GOOGLE_PLACES_API_KEY?.trim() || undefined;
// Testing only: lets the Playwright suite point the server at a local mock.
const placesBaseUrl = process.env.GOOGLE_PLACES_API_BASE_URL?.trim() || undefined;
// Ratings, price level, and hours move every search to a pricier Google SKU, so they're opt-in.
const includeDetails = process.env.GOOGLE_PLACES_INCLUDE_DETAILS?.trim().toLowerCase() === "true";

if (!placesApiKey) {
  console.log(
    "Google restaurant search is off (GOOGLE_PLACES_API_KEY not set). The demo list still works.",
  );
} else if (includeDetails) {
  console.log(
    "Google results include ratings, price level, and hours (billed as Text Search Enterprise).",
  );
}

createApp({
  places: { apiKey: placesApiKey, baseUrl: placesBaseUrl, includeDetails },
  clientDir,
  trustProxy,
}).listen(port, (error) => {
  if (error) {
    console.error(`TasteSync API failed to start on port ${port}:`, error.message);
    process.exit(1);
  }
  if (clientDir) {
    console.log(`TasteSync app and API listening on http://localhost:${port}`);
    console.log(`Serving the built web app from ${clientDir}`);
  } else {
    console.log(`TasteSync API listening on http://localhost:${port}`);
  }
});
