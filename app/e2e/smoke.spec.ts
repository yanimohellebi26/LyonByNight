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

test("venues API returns geocoded venues", async ({ request }) => {
  const res = await request.get("/api/lieux?limit=5");
  expect(res.ok()).toBe(true);
  const body = await res.json();
  expect(body.success).toBe(true);
  expect(body.data.length).toBeGreaterThan(0);
  expect(body.meta.total).toBeGreaterThan(0);
  const geocoded = body.data.filter(
    (l: { coordonnees: { lat: number; lng: number } | null }) =>
      typeof l.coordonnees?.lat === "number" &&
      typeof l.coordonnees?.lng === "number"
  );
  expect(geocoded.length).toBeGreaterThan(0);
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

test.describe("map page on a desktop screen", () => {
  test.use({ locale: "fr-FR", viewport: { width: 1440, height: 900 } });

  test("the list panel folds and unfolds with real clicks", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("lyon-night-onboarding-done", "true");
      localStorage.setItem("lng-cookie-consent", "declined");
      localStorage.setItem("pwa-install-dismissed", "1");
    });
    const errors = trackPageErrors(page);
    await page.goto("/fr/carte");

    // No `force`: the click fails if the filter bar sits on top of the button.
    await page.getByRole("button", { name: "Masquer la liste" }).click({ timeout: 10_000 });
    const unfold = page.getByRole("button", { name: "Afficher la liste" });
    await expect(unfold).toHaveAttribute("aria-expanded", "false");

    // Folded, the button sits on the left edge: the "Filtres" button must not cover it.
    await page.waitForTimeout(400); // slide-out transition
    await unfold.click({ timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Masquer la liste" })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    expect(errors).toEqual([]);
  });
});

test("English locale is served", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
