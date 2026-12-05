import { expect, test, type Page } from "@playwright/test";

const ID = "37i9dQZF1DXcBWIGoYBM5M";
const EMBED_URL = `https://open.spotify.com/embed/playlist/${ID}`;

/**
 * Spotify is never contacted in tests: the embed is either answered with a
 * local stand-in page or blocked to imitate a player that won't display.
 */
async function stubSpotify(page: Page, mode: "stub" | "blocked") {
  const requested: string[] = [];
  await page.route(/^https:\/\/([a-z0-9-]+\.)*spotify(cdn)?\.com\//, async (route) => {
    requested.push(route.request().url());
    if (mode === "blocked") return route.abort("blockedbyclient");
    return route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Stub player</title><p>Stub Spotify player</p>",
    });
  });
  return requested;
}

async function openPlaylistFlow(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Bring your Spotify playlist/ }).click();
}

test("playlist link → embed → description → confirmed vibe → recommendations and restaurants", async ({
  page,
}) => {
  const spotifyRequests = await stubSpotify(page, "stub");
  const apiBodies: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/")) apiBodies.push(request.url() + (request.postData() ?? ""));
  });
  await openPlaylistFlow(page);

  // Automatic analysis is clearly marked as unavailable, with no connect button.
  const note = page.getByRole("complementary", { name: "Automatic Spotify mood detection" });
  await expect(note).toContainText("Not available");
  await expect(note.getByRole("button")).toHaveCount(0);

  const link = page.getByRole("textbox", { name: /Spotify playlist link/ });
  await link.fill("https://example.com/not-spotify");
  await page.getByRole("button", { name: "Show playlist" }).click();
  await expect(page.getByRole("alert")).toContainText("Only playlist links from open.spotify.com");
  await expect(page.locator("iframe")).toHaveCount(0);

  await link.fill(`https://open.spotify.com/playlist/${ID}?si=share123`);
  await page.getByRole("button", { name: "Show playlist" }).click();
  const player = page.locator('iframe[title="Spotify player for your playlist"]');
  await expect(player).toHaveAttribute("src", EMBED_URL);
  await expect(
    page
      .frameLocator('iframe[title="Spotify player for your playlist"]')
      .getByText("Stub Spotify player"),
  ).toBeVisible();
  await expect(page.getByText(/may be private, deleted, or blocked/)).toBeVisible();
  expect(spotifyRequests.every((url) => url.startsWith(EMBED_URL))).toBe(true);

  await expect(
    page.getByText("Food matches are based on how you describe your playlist.").first(),
  ).toBeVisible();
  await page.getByText("Energetic", { exact: true }).click();
  await page.getByText("A mix", { exact: true }).click();
  await page.getByText("Refreshing", { exact: true }).click();
  await page.getByRole("button", { name: "See my food vibe" }).click();

  await expect(
    page.getByRole("heading", { name: "Your playlist's food vibe: Upbeat" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Get Upbeat food ideas" }).click();

  await expect(
    page.getByRole("heading", { name: "Ideas for when you're feeling upbeat" }),
  ).toBeVisible();
  await expect(page.getByText("Mood from how you described your playlist")).toBeVisible();
  await expect(page.locator(".recommendation-list > li")).toHaveCount(3);

  // The existing restaurant flow works from a playlist-based mood (mocked Google).
  await page
    .locator(".recommendation-list > li")
    .first()
    .getByRole("button", { name: /Find restaurants for/ })
    .click();
  const panel = page.locator(".restaurant-panel");
  await expect(panel.getByText("Google Maps search", { exact: true })).toBeVisible();
  await expect(panel.locator(".place-list > li").first()).toContainText("Mock Spot 1");

  // Nothing about the playlist reached TasteSync's API.
  expect(apiBodies.length).toBeGreaterThan(0);
  expect(apiBodies.some((body) => body.includes(ID) || body.includes("spotify"))).toBe(false);
});

test("the description still works when the Spotify player can't load", async ({ page }) => {
  await stubSpotify(page, "blocked");
  await openPlaylistFlow(page);

  await page
    .getByRole("textbox", { name: /Spotify playlist link/ })
    .fill(`open.spotify.com/playlist/${ID}`);
  await page.getByRole("button", { name: "Show playlist" }).click();
  await expect(page.locator('iframe[title="Spotify player for your playlist"]')).toBeVisible();
  // TasteSync doesn't claim the playlist is available; it explains and carries on.
  await expect(page.getByText(/TasteSync can't check it/)).toBeVisible();

  await page.getByText("Relaxed", { exact: true }).click();
  await page.getByText("Familiar favorites", { exact: true }).click();
  await page.getByText("Comforting", { exact: true }).click();
  await page.getByRole("button", { name: "See my food vibe" }).click();
  await page.getByRole("button", { name: "Choose a different vibe" }).click();
  await page
    .getByRole("group", { name: "Pick a different vibe" })
    .getByText("Calm", { exact: true })
    .click();
  await page.getByRole("button", { name: "Get Calm food ideas" }).click();

  await expect(
    page.getByRole("heading", { name: "Ideas for when you're feeling calm" }),
  ).toBeVisible();
  await expect(
    page.getByText("Mood chosen manually (playlist answers suggested Low-energy)"),
  ).toBeVisible();
});
