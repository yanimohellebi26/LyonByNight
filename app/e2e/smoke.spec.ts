import { test, expect, type Page } from "@playwright/test";

/** Collects uncaught page exceptions so a test can assert there were none. */
function trackPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test.describe("with a French browser", () => {
  test.use({ locale: "fr-FR" });

  test("root redirects to the French home page", async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.goto("/");
    await expect(page).toHaveURL(/\/fr\/?$/);
    await expect(page.locator("h1").first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test("the guide API returns located places", async ({ request }) => {
  const res = await request.get("/api/guide?limit=5");
  expect(res.ok()).toBe(true);
  const body = await res.json();
  expect(body.success).toBe(true);
  expect(body.data).toHaveLength(5);
  expect(body.meta.total).toBeGreaterThan(5);
  for (const { coordonnees } of body.data) expect(coordonnees.lat).toBeCloseTo(45.7, 0);
});

test("explorer lists venues and a venue page opens", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/fr/explorer");
  await expect(page.locator("h1").first()).toBeVisible();

  const firstCard = page.locator('a[href^="/fr/lieu/"]').first();
  await expect(firstCard).toBeVisible({ timeout: 15_000 });
  const href = await firstCard.getAttribute("href");
  expect(href).toBeTruthy();

  await page.goto(href!);
  await expect(page.locator("h1").first()).not.toBeEmpty();
  expect(errors).toEqual([]);
});

test("events page renders", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/fr/evenements");
  await expect(page.locator("h1").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("English locale is served", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
