import { expect, test } from "@playwright/test";

test("each app page can be opened directly", async ({ page }) => {
  const pages: [string, string][] = [
    ["/", "How do you want to start?"],
    ["/mood", "Pick your mood"],
    ["/quiz", "Find your food vibe"],
    ["/playlist", "Bring your Spotify playlist"],
    ["/recommendations", "Your recommendations"],
    ["/saved", "Saved ideas"],
  ];

  for (const [path, heading] of pages) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`${path.replace("/", "\\/")}$`));
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
});

test("browser Back returns to the previous page with quiz answers intact", async ({ page }) => {
  await page.goto("/quiz");
  await page.getByRole("radio", { name: "Lo-fi, acoustic, or ambient" }).check();
  await page.getByRole("link", { name: "Mood" }).click();
  await expect(page).toHaveURL(/\/mood$/);

  await page.goBack();

  await expect(page).toHaveURL(/\/quiz$/);
  await expect(page.getByRole("radio", { name: "Lo-fi, acoustic, or ambient" })).toBeChecked();
});
