/**
 * Captures the README screenshots into ../docs/screenshots/.
 * Skipped unless CAPTURE_SCREENSHOTS=1:
 *
 *   npm run build
 *   npm run screenshots
 *
 * Pages come from the local production build started by Playwright.
 * The map needs a Mapbox token at build time; without one it is taken from
 * MAP_BASE_URL (the live demo by default), cropped to the map itself.
 */
import { test, type Page } from "@playwright/test";
import { join } from "path";

const OUT = join(__dirname, "..", "..", "docs", "screenshots");
const MAP_BASE_URL = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  ? ""
  : process.env.MAP_BASE_URL ?? "https://lyon-inky.vercel.app";

test.skip(!process.env.CAPTURE_SCREENSHOTS, "set CAPTURE_SCREENSHOTS=1 to run");
test.describe.configure({ mode: "serial" });
test.use({ locale: "fr-FR", colorScheme: "dark" });
test.setTimeout(120_000);

// Keep the onboarding modal, cookie banner and PWA prompt out of the pictures.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("lyon-night-onboarding-done", "true");
    localStorage.setItem("lng-cookie-consent", "declined");
    localStorage.setItem("pwa-install-dismissed", "1");
    localStorage.setItem("lng-theme", "dark");
  });
});

async function shot(page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }) {
  await page.screenshot({ path: join(OUT, `${name}.jpg`), type: "jpeg", quality: 80, clip });
}

async function settle(page: Page, url: string, ms = 2500) {
  await page.goto(url, { waitUntil: "networkidle" });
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
    await page.goto(`${MAP_BASE_URL}/fr/carte`, { waitUntil: "networkidle" });
    const canvas = page.locator(".mapboxgl-canvas").first();
    await canvas.waitFor({ timeout: 20_000 });
    // Fold the side list so the picture shows the map only.
    const fold = page.locator("button:has(svg.lucide-chevron-left)").first();
    if (await fold.isVisible()) await fold.click();
    await page.waitForTimeout(4000); // panel transition, tiles and clusters
    const box = (await canvas.boundingBox())!;
    const edge = 32; // the fold button stays on the left edge
    await shot(page, "carte", { x: box.x + edge, y: box.y, width: box.width - edge, height: box.height });
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  test("home", async ({ page }) => {
    await settle(page, "/fr", 3500);
    await shot(page, "mobile-accueil");
  });
});
