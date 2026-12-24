import { test, expect, type Page } from "@playwright/test";

/**
 * Main user journey on a deployed site, with no console error allowed.
 * Skipped unless E2E_BASE_URL is set:
 *
 *   E2E_BASE_URL=https://lyon-inky.vercel.app npx playwright test live
 */
test.skip(!process.env.E2E_BASE_URL, "set E2E_BASE_URL to check a deployed site");
test.use({ locale: "fr-FR" });
test.setTimeout(60_000);

/**
 * Console errors and uncaught exceptions seen while the page is open.
 * A third-party resource that fails to load (some venue photos are hotlinked
 * from the source sites, which may rate-limit) is not counted: the page falls
 * back to the drawn map. It is still listed in the test annotations.
 */
function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  const origin = new URL(process.env.E2E_BASE_URL ?? "http://localhost").origin;
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const url = msg.location().url;
    const entry = `console: ${msg.text()} (${url})`;
    if (msg.text().startsWith("Failed to load resource") && url && !url.startsWith(origin)) {
      test.info().annotations.push({ type: "third-party resource failed", description: entry });
      return;
    }
    errors.push(entry);
  });
  return errors;
}

async function visit(page: Page, path: string) {
  const res = await page.goto(path, { waitUntil: "networkidle" });
  expect(res?.status(), path).toBeLessThan(400);
  await expect(page.locator("h1").first()).toBeVisible();
}

for (const path of ["/fr", "/fr/carte", "/fr/comparer", "/fr/soiree", "/fr/mentions-legales", "/en"]) {
  test(`${path} renders without console errors`, async ({ page }) => {
    const errors = trackErrors(page);
    await visit(page, path);
    expect(errors).toEqual([]);
  });
}

test("explorer, then a venue page, without console errors", async ({ page }) => {
  const errors = trackErrors(page);
  await visit(page, "/fr/explorer");
  const firstCard = page.locator('a[href^="/fr/lieu/"]').first();
  await expect(firstCard).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("body")).not.toContainText("Lyon null");

  await visit(page, (await firstCard.getAttribute("href"))!);
  await expect(page.locator("h1").first()).not.toBeEmpty();
  expect(errors).toEqual([]);
});

for (const theme of ["light", "dark"]) {
  test(`a venue opened on the map is readable, ${theme} theme`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("lng-theme", value), theme);
    await page.goto("/fr/carte?lieu=the-soda-club");
    // The one of the street map: the drawn plan shows its own while the tiles load.
    const popup = page.locator(".mapboxgl-popup-content").getByTestId("map-popup");
    await expect(popup).toContainText("The Soda Club", { timeout: 30_000 });
    const look = await popup.evaluate((el) => {
      const box = el.closest(".mapboxgl-popup-content")!;
      const probe = document.createElement("i");
      probe.style.background = "var(--card)";
      document.body.append(probe);
      return {
        background: getComputedStyle(box).backgroundColor === getComputedStyle(probe).backgroundColor,
        inside: box.scrollWidth <= box.clientWidth,
      };
    });
    expect(look).toEqual({ background: true, inside: true });
  });
}

test("events page lists events", async ({ page }) => {
  const errors = trackErrors(page);
  await visit(page, "/fr/evenements");
  await expect(page.locator("body")).not.toContainText(/\b0 événement/);
  expect(errors).toEqual([]);
});

test("venues API answers", async ({ request }) => {
  const res = await request.get("/api/lieux?limit=5");
  expect(res.ok()).toBe(true);
  const body = await res.json();
  expect(body.meta.total).toBeGreaterThan(700);
});
