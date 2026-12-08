import { test, expect } from "@playwright/test";

test("kiosk happy path: welcome to result, then wipe", async ({ page }) => {
  await page.goto("/?detector=mock");
  await expect(page.getByRole("heading", { name: /Try it before/ })).toBeVisible();
  await page.getByRole("button", { name: /Touch to start/ }).tap();

  await expect(page.getByRole("heading", { name: /Your face/ })).toBeVisible();
  await page.getByRole("button", { name: "I agree, continue" }).tap();
  await page.getByRole("button", { name: "Women" }).tap();

  await expect(page.getByRole("heading", { name: /Face the/ })).toBeVisible();
  const shutter = page.getByRole("button", { name: "Capture photo" });
  await expect(shutter).toBeEnabled({ timeout: 15_000 });
  await shutter.tap();

  await expect(page.getByRole("heading", { name: /Choose your/ })).toBeVisible();
  await page.getByRole("button", { name: "Filters" }).tap();
  await page.getByRole("button", { name: "Medium" }).tap();
  await page.getByRole("button", { name: "Layered bob", exact: true }).tap();
  const swatch = page.locator(".k-swatchbtn").nth(1);
  const color = (await swatch.getAttribute("aria-label"))!;
  await swatch.tap();
  await page.getByRole("button", { name: "See Layered bob" }).tap();

  await expect(page.getByRole("heading", { name: /Looking/ })).toBeVisible();
  await expect(page.getByRole("slider", { name: /Compare/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".k-bar")).toContainText(color);
  await page.screenshot({ path: "test-results/result.png" });

  await page.getByRole("button", { name: "Start over" }).tap();
  await page.screenshot({ path: "test-results/confirm-start-over.png" });
  await page.getByRole("button", { name: "Stay here" }).tap();

  await page.getByRole("button", { name: "Delete my photo now" }).tap();
  await page.screenshot({ path: "test-results/confirm-delete.png" });
  await page.getByRole("button", { name: "Yes, delete it" }).tap();
  await expect(page.getByRole("heading", { name: /Try it before/ })).toBeVisible();
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(stored).not.toMatch(/blob:|data:image/);
});
