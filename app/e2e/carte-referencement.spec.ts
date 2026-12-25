import { expect, test, type Page } from "@playwright/test";

/** Pages that can be read without a script, found by a search, and maps that stay light. */

/** The street map without its tiles: the test depends on no other site. */
async function emptyStreets(page: Page) {
  await page.route(/tiles\.openfreemap\.org/, (route) =>
    route.fulfill({
      json: {
        version: 8,
        sources: {},
        layers: [{ id: "background", type: "background", paint: { "background-color": "#eee" } }],
      },
    }),
  );
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  for (const [path, title, h1] of [
    ["/fr/explorer", /^Explorer Lyon : [\d\s]+ adresses/, "Explorer Lyon"],
    ["/en/carte", /^Map of Lyon/, /Map/],
    ["/fr/comparer?ids=", /^Comparer des adresses à Lyon/, "Comparer des adresses"],
    ["/fr/guide/bouchon", /^Bouchons à Lyon : \d+ adresses/, "Bouchons à Lyon"],
    ["/fr/guide/cocktails/1er", /^Bars à cocktails à Lyon 1er/, "Bars à cocktails à Lyon 1er"],
  ] as const) {
    test(`${path} has its title and its places`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveTitle(title);
      await expect(page.locator("h1")).toHaveText(h1);
      expect(await page.locator("main li").filter({ hasText: /Lyon|Villeurbanne/ }).count()).toBeGreaterThan(4);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${path.split("?")[0]}$`));
    });
  }

  test("the second page of the explorer is a link away", async ({ page }) => {
    await page.goto("/fr/explorer");
    const first = await page.locator('main a[href*="/lieu/"]').first().getAttribute("href");
    await page.locator('main a[href*="page=2"]').first().click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.locator('main a[href*="/lieu/"]').nth(4)).toBeVisible();
    await expect(page.locator(`main a[href="${first}"]`)).toHaveCount(0);
  });
});

test("a kind with too few places in a district leads to the explorer", async ({ page }) => {
  await page.goto("/fr/guide/bouchon/5e");
  await expect(page).toHaveURL(/\/fr\/explorer\?/);
  expect((await page.request.get("/fr/guide/nexiste-pas")).status()).toBe(404);
});

test("only places the guide knows something about are offered to search engines", async ({ page, request }) => {
  await page.goto("/fr/lieu/le-sucre-club");
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  const map = await (await request.get("/sitemap.xml")).text();
  expect(map).toContain("/fr/lieu/le-sucre-club<");
  expect(map).toContain("/en/guide/bouchon<");
});

test("the places around are drawn on the map, and read in the list", async ({ page }) => {
  await emptyStreets(page);
  // A place without a photo: the plan takes its room.
  await page.goto("/fr/lieu/zucca");
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  const list = page.getByRole("link", { name: /adresses autour, en liste/ });
  await expect(list).toBeVisible();
  // They were 663 buttons to go through before the end of the page.
  expect(await page.locator(".maplibregl-map button").count()).toBeLessThan(10);
  await list.click();
  await expect(page).toHaveURL(/\/fr\/explorer\?.*tri=distance/);
  await expect(page.locator('main a[href*="/lieu/"]').first()).toBeVisible();
});

test("comparing does not put the whole guide on the page", async ({ page }) => {
  await emptyStreets(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  const points = page.waitForResponse(/\/api\/guide\/points/);
  await page.goto("/fr/comparer");
  await points;
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  expect(await page.locator("*").count()).toBeLessThan(1000);
});

test("the trip page asks for the other places only when something changes", async ({ page, request }) => {
  expect((await (await request.get("/fr/visiter")).body()).length).toBeLessThan(600_000);
  let asked = 0;
  page.on("request", (r) => void (/\/api\/visite\?/.test(r.url()) && asked++));
  await page.goto("/fr/visiter");
  await page.waitForLoadState("networkidle");
  expect(asked).toBe(0);
  const before = await page.getByTestId("trip-step").evaluateAll((all) => all.map((x) => x.getAttribute("data-id")));
  await page.getByText("Culture", { exact: true }).click();
  await expect(page).toHaveURL(/e=culture/);
  await expect
    .poll(() => page.getByTestId("trip-step").evaluateAll((all) => all.map((x) => x.getAttribute("data-id"))))
    .not.toEqual(before);
  expect(asked).toBe(1);
});

test("offline, the favourites and the outings of this device can still be read", async ({ page, context }) => {
  await page.goto("/fr/lieu/le-sucre-club");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.evaluate(() => {
    localStorage.setItem(
      "lyon-night-sorties",
      JSON.stringify([
        { code: "x", titre: "<b>Anniversaire</b>", organisateur: "Inès", date: "2099-05-01", heure: "20:00", premiere: "2099-05-01", expireLe: "2099-06-01" },
      ]),
    );
  });
  await page.getByRole("button", { name: /favori/i }).first().click();
  await page.waitForFunction(() => localStorage.getItem("lyon-night-hors-ligne")?.includes("Sucre"));
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.goto("/fr/explorer");
  await expect(page.locator("h1")).toHaveText("Vous êtes hors ligne");
  await expect(page.getByRole("heading", { name: "Le Sucre" })).toBeVisible();
  await expect(page.getByText(/50 quai Rambaud/)).toBeVisible();
  // A title is text, whatever it holds.
  await expect(page.getByRole("heading", { name: "<b>Anniversaire</b>" })).toBeVisible();
  // The browser brings the network back when it restarts the worker: the page is asked for by its name.
  await context.setOffline(false);
  await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: new URL("/", page.url()).href }]);
  await page.goto("/offline.html");
  await expect(page.locator("h1")).toHaveText("You are offline");
  await expect(page.getByRole("heading", { name: "Your favourites" })).toBeVisible();
});
