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

const port = readPort(process.env.PORT);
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
}).listen(port, (error) => {
  if (error) {
    console.error(`TasteSync API failed to start on port ${port}:`, error.message);
    process.exit(1);
  }
  console.log(`TasteSync API listening on http://localhost:${port}`);
});
