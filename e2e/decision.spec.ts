import { expect, test } from "@playwright/test";

test("hide an idea, keep it hidden after reload, and pick one at random", async ({ page }) => {
  await page.goto("/mood");
  await page.getByRole("radio", { name: "Calm" }).check();
  await page.getByRole("button", { name: "Get recommendations" }).click();

  const list = page.getByRole("list", { name: "Food recommendations" });
  await expect(list.getByRole("listitem")).toHaveCount(3);

  await page.getByRole("button", { name: "Hide Ramen" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list).not.toContainText("Ramen");

  await page.reload();
  await page.goto("/mood");
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(
    page.getByRole("heading", { name: "Ideas for when you're feeling calm" }),
  ).toBeVisible();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list).not.toContainText("Ramen");

  await page.getByRole("button", { name: "Show hidden ideas (1)" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(list).toContainText("Ramen");

  await page.getByRole("button", { name: "Pick one for me" }).click();
  const picked = page.locator("[data-picked='true']");
  await expect(picked).toHaveCount(1);
  await expect(page.getByText(/TasteSync picked .+ at random/)).toBeVisible();
  await expect(picked).toContainText("Picked for you");

  const firstName = await picked.locator(".recommendation-name").innerText();
  await page.getByRole("button", { name: "Pick again" }).click();
  await expect(picked).toHaveCount(1);
  await expect(picked.locator(".recommendation-name")).not.toHaveText(firstName);
});

test("copies a food idea to the clipboard", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/mood");
  await page.getByRole("radio", { name: "Calm" }).check();
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(
    page.getByRole("heading", { name: "Ideas for when you're feeling calm" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Copy Ramen to share" }).click();
  await expect(page.getByText("Copied “Ramen” to the clipboard.")).toBeVisible();

  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("TasteSync idea for a calm mood: Ramen.");
});
