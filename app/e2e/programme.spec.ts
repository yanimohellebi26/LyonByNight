import { test, expect, type Page } from "@playwright/test";

/** Layout promises of the site: a short home page, readable lines, nothing covered. */
test.use({ locale: "fr-FR" });

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
];

/** True when the centre of the element receives the click. */
const reachable = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const box = el.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return hit !== null && el.contains(hit);
  });

for (const viewport of SIZES) {
  test.describe(`${viewport.width} px wide`, () => {
    test.use({ viewport });

    test("the home page has four sections, the assistant on the first screen", async ({ page }) => {
      await page.goto("/fr");
      expect(await page.locator("main section").filter({ has: page.locator("h1, h2") }).count()).toBeLessThanOrEqual(4);
      const ask = page.getByTestId("ask-box");
      await expect(ask.getByRole("button", { name: "Demander" })).toBeInViewport({ ratio: 1 });
      await expect(ask.getByRole("listitem").first()).toBeInViewport({ ratio: 1 });
    });

    test("no price wraps and no page scrolls sideways", async ({ page }) => {
      for (const path of ["/fr", "/fr/explorer", "/fr/evenements", "/fr/comparer", "/fr/soiree", "/fr/lieu/le-mos-maker-of-stories"]) {
        await page.goto(path);
        await expect(page.locator("h1").first()).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
      }
      await page.goto("/fr/explorer");
      await expect(page.getByTestId("lieu-row").first()).toBeVisible();
      const heights = await page
        .getByTestId("lieu-row")
        .locator("p.whitespace-nowrap > span")
        .evaluateAll((spans) => spans.map((s) => s.getBoundingClientRect().height));
      expect(heights.length).toBeGreaterThan(20);
      expect(Math.max(...heights)).toBeLessThan(30);
    });
  });
}

test("a district of the drawn map opens its list", async ({ page }) => {
  await page.goto("/fr");
  await page.getByTestId("lyon-plan").getByRole("link", { name: /^7e / }).locator("text").click();
  await expect(page).toHaveURL(/explorer\?arrondissement=7e/);
  await expect(page.getByTestId("result-count")).toHaveText(/^94 résultats/);
});

test("the plan beside the list filters by district, with the keyboard too", async ({ page }) => {
  await page.goto("/fr/explorer");
  const district = page.getByTestId("city-plan").getByRole("button", { name: /^4e/ });
  await district.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/arrondissement=4e/);
  await expect(district).toHaveAttribute("aria-pressed", "true");
});

test("without the street map, the drawn plan and the list still lead to a venue", async ({ page }) => {
  await page.route(/api\.mapbox\.com/, (route) => route.abort());
  await page.goto("/fr/carte?lieu=le-mos-maker-of-stories");
  await expect(page.getByTestId("map-popup")).toContainText("Le MOS");
});

test("an evening is a numbered route whose stops can be moved", async ({ page }) => {
  await page.goto("/fr/soiree", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Chill/ }).click();
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByTestId("venue-suggestion").first()).toBeVisible();
  await page.getByRole("button", { name: "Suivant" }).click();
  const names = page.getByTestId("route").getByRole("heading");
  const [first, second] = await names.allInnerTexts();
  await page.getByRole("button", { name: `Avancer ${second}` }).click();
  await expect(names.first()).toHaveText(second);
  await expect(names.nth(1)).toHaveText(first);
});

test("two venues chosen in the list are compared", async ({ page }) => {
  await page.goto("/fr/explorer");
  const add = page.getByTestId("lieu-row").getByRole("button", { name: "Comparer" });
  await add.first().click();
  await add.first().click(); // the first one now reads "Retirer"
  await page.locator('a[href*="/comparer?ids="]').click();
  await expect(page.getByTestId("compare-table").getByRole("columnheader")).toHaveCount(2);
});

test("the assistant opens from the navigation and closes with Escape", async ({ page }) => {
  await page.goto("/fr/explorer");
  await page.getByRole("button", { name: "Assistant" }).first().click();
  await expect(page.getByTestId("chat-panel")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("chat-panel")).toHaveCount(0);
});

test("the night theme is kept from one page and one language to the next", async ({ page }) => {
  await page.goto("/fr");
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/dark/);
  await page.getByRole("button", { name: "Passer en mode nuit" }).click();
  await expect(html).toHaveClass(/dark/);
  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await page.getByRole("button", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en/);
  await expect(page.getByRole("button", { name: "Switch to day mode" })).toBeVisible();
  await expect(html).toHaveClass(/dark/);
});

for (const viewport of [SIZES[0], SIZES[3]]) {
  test(`an answer leads to the map, ${viewport.width} px wide`, async ({ page, request }) => {
    await page.setViewportSize(viewport);
    const { data } = await (await request.get("/api/lieux?limit=1000")).json();
    const id = data.find((l: { slug: string }) => l.slug === "the-soda-club").id;
    const events = [
      { type: "start" },
      { type: "text-start", id: "0" },
      { type: "text-delta", id: "0", delta: `Voici un bar.\n\n[id:${id}] **The Soda Club** : cocktails *maison*.` },
      { type: "text-end", id: "0" },
      { type: "finish" },
    ];
    await page.route("**/api/chat", (route) =>
      route.fulfill({
        headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
        body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n",
      })
    );
    await page.goto("/fr");
    await page.getByTestId("ask-box").getByRole("listitem").first().getByRole("button").click();
    const panel = page.getByTestId("chat-panel");
    await expect(panel).toContainText("The Soda Club : cocktails maison.");
    const link = panel.getByRole("link", { name: "Voir sur la carte" });
    await expect(link).toBeInViewport({ ratio: 1 });
    await link.click();
    await expect(page).toHaveURL(/carte\?lieu=the-soda-club/);
    // Beside the map on a wide screen, out of its way on a phone
    await expect(panel).toHaveCount(viewport.width >= 1100 ? 1 : 0);
  });
}

test.describe("venue page on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("route, share and favourite are not covered", async ({ page }) => {
    await page.goto("/fr/lieu/le-mos-maker-of-stories");
    for (const name of ["Itinéraire", "Partager", "Favori"]) {
      expect(await reachable(page, `div.fixed >> text="${name}"`), name).toBe(true);
    }
  });
});
