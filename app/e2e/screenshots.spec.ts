/**
 * Captures the README screenshots into ../docs/screenshots/.
 * Skipped unless CAPTURE_SCREENSHOTS=1:
 *
 *   npm run build
 *   npm run screenshots
 *
 * Pages come from the local production build started by Playwright.
 * The map shows the street tiles when NEXT_PUBLIC_MAPBOX_TOKEN was set at build
 * time, the drawn plan otherwise.
 */
import { test, type Page } from "@playwright/test";
import { join } from "path";

const OUT = join(__dirname, "..", "..", "docs", "screenshots");

test.skip(!process.env.CAPTURE_SCREENSHOTS, "set CAPTURE_SCREENSHOTS=1 to run");
test.describe.configure({ mode: "serial" });
test.use({ locale: "fr-FR", colorScheme: "light" });
test.setTimeout(120_000);

// Keep the PWA prompt out of the pictures.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("pwa-install-dismissed", "1");
  });
});

async function shot(page: Page, name: string) {
  await page.screenshot({ path: join(OUT, `${name}.jpg`), type: "jpeg", quality: 80 });
}

async function settle(page: Page, url: string, ms = 2500) {
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(ms); // let entrance animations finish
}

test.describe("desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("pages", async ({ page }) => {
    await settle(page, "/fr", 3500);
    await shot(page, "accueil");

    await settle(page, "/fr/explorer");
    await shot(page, "explorer");

    const href = await page.locator('a[href^="/fr/lieu/"]').first().getAttribute("href");
    await settle(page, href!);
    await shot(page, "fiche-lieu");

    await settle(page, "/fr/evenements");
    await shot(page, "evenements");
  });

  test("map", async ({ page }) => {
    await settle(page, "/fr/carte?visite=1", 5000);
    await shot(page, "carte");
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  test("home", async ({ page }) => {
    await settle(page, "/fr", 3500);
    await shot(page, "mobile-accueil");
  });
});
