import { expect, test } from "@playwright/test";

test("favorites, recommendation history, and dietary filters persist through the browser flow", async ({
  page,
}) => {
  await page.goto("/");

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Mood" })
    .click();
  await page.getByRole("radio", { name: "Calm" }).check();
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(
    page.getByRole("heading", { name: "Ideas for when you're feeling calm" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save Mediterranean mezze as favorites" }).click();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Saved ideas" })
    .click();
  await expect(page.getByRole("region", { name: "Saved favorites" })).toContainText(
    "Mediterranean mezze",
  );

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Mood" })
    .click();
  await page.getByRole("radio", { name: "Upbeat" }).check();
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(
    page.getByRole("heading", { name: "Ideas for when you're feeling upbeat" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Recommendations" })).toBeVisible();

  await page.getByRole("combobox", { name: "Food preference" }).selectOption("vegan");
  const recommendations = page.getByRole("list", { name: "Food recommendations" });
  await expect(recommendations.getByRole("listitem")).toHaveCount(2);
  await expect(recommendations).toContainText("Street tacos");
  await expect(recommendations).toContainText("Poke bowl");
  await expect(recommendations).not.toContainText("Korean fried chicken");

  await page.reload();
  await expect(page).toHaveURL(/\/recommendations$/);
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Mood" })
    .click();
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(
    page.getByRole("heading", { name: "Ideas for when you're feeling upbeat" }),
  ).toBeVisible();

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Saved ideas" })
    .click();
  const favorites = page.getByRole("region", { name: "Saved favorites" });
  await expect(favorites).toContainText("Mediterranean mezze");
  const history = page.getByRole("list", { name: "Recent recommendations" });
  await expect(history).toContainText("Calm: Ramen, Mediterranean mezze, Café soup and sandwich");
  await expect(history).toContainText("Upbeat: Street tacos, Poke bowl, Korean fried chicken");

  await page.getByRole("button", { name: "Clear history" }).click();
  await expect(page.getByRole("list", { name: "Recent recommendations" })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear all favorites" }).click();
  await expect(page.getByRole("region", { name: "Saved favorites" })).toHaveCount(0);
});
