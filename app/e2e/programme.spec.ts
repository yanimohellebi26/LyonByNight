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
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const box = el.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return hit !== null && el.contains(hit);
    });

for (const viewport of SIZES) {
  test.describe(`${viewport.width} px wide`, () => {
    test.use({ viewport });

    test("the home page says where to click on its first screen", async ({ page }) => {
      await page.goto("/fr");
      expect(
        await page
          .locator("main section")
          .filter({ has: page.locator("h1, h2") })
          .count(),
      ).toBeLessThanOrEqual(6);
      const entries = page.getByTestId("home-entries").getByRole("link");
      await expect(entries).toHaveCount(6);
      await expect(entries.last()).toBeInViewport({ ratio: 1 });
      // Five pages at most in the navigation, and the assistant one tap away.
      const nav = page.locator("nav:visible").filter({ has: page.getByRole("link", { name: "Agenda", exact: true }) });
      await expect(nav.getByRole("link")).toHaveCount(5);
      await expect(page.locator("header").getByRole("button", { name: "Assistant" })).toBeInViewport({ ratio: 1 });
    });

    test("no page scrolls sideways", async ({ page }) => {
      for (const path of [
        "/fr",
        "/fr/explorer",
        "/fr/carte",
        "/fr/evenements",
        "/fr/comparer",
        "/fr/soiree",
        "/fr/ce-soir",
        "/fr/rencontrer",
        "/fr/lieu/le-mos-maker-of-stories",
      ]) {
        await page.goto(path);
        await expect(page.locator("h1").first()).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(
          0,
        );
      }
    });
  });
}

test("a district of the drawn map opens its list", async ({ page, request }) => {
  const { meta } = await (await request.get("/api/guide?limit=1&arrondissement=7e")).json();
  await page.goto("/fr");
  await page
    .getByTestId("lyon-plan")
    .getByRole("link", { name: /^Lyon 7e/ })
    .locator("text")
    .click();
  await expect(page).toHaveURL(/explorer\?arrondissement=7e/);
  await expect(page.getByTestId("result-count")).toHaveText(new RegExp(`^${meta.total} adresses`));
});

test("the street map beside the list follows it", async ({ page }) => {
  await page.goto("/fr/explorer");
  const map = page.getByTestId("explorer-map");
  // Quarters on the street map, groups on the plan drawn where WebGL is missing
  const marks = map.getByTestId("map-quarter").or(map.getByTestId("map-group"));
  await expect(marks.first()).toBeVisible({ timeout: 20_000 });

  const row = page.getByTestId("lieu-row").first();
  const name = await row.locator("h3").innerText();
  await row.hover();
  await expect(map.getByText(name, { exact: true })).toBeVisible();

  await page.goto("/fr/explorer?arrondissement=4e");
  await expect(map).toContainText("Lyon 4e");
  await map.getByRole("button", { name: "Revenir à tout Lyon" }).click();
  await expect(page).not.toHaveURL(/arrondissement/);
});

test("without the street map, the drawn plan and the list still lead to a venue", async ({ page }) => {
  await page.route(/tiles\.openfreemap\.org/, (route) => route.abort());
  await page.goto("/fr/carte?lieu=le-mos-maker-of-stories");
  await expect(page.getByTestId("map-popup")).toContainText("Maker of Stories");
});

test("an evening is a numbered route whose stops can be moved", async ({ page }) => {
  await page.goto("/fr/soiree");
  await expect(page.getByRole("button", { name: /^Chill.*\d+ lieux/ })).toBeVisible();
  await page.getByLabel("Date", { exact: true }).fill(new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10));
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
  const add = page.getByTestId("lieu-row").getByRole("button", { name: "Comparer", exact: true });
  await add.first().click();
  await add.first().click(); // the first one now reads "Retirer de la comparaison"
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

test("the code of the assistant is fetched when it is needed, and the conversation outlives the panel", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (r) => r.resourceType() === "script" && scripts.push(r.url()));
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
      body:
        [
          { type: "start" },
          { type: "text-start", id: "0" },
          { type: "text-delta", id: "0", delta: "Un concert samedi.\n\n[event:nuit-du-jazz] **La Nuit du jazz** : à 20 h 30.\n\n[asso:esn-cosmolyon] **ESN CosmoLyon** : des sorties." },
          { type: "text-end", id: "0" },
          { type: "finish" },
        ]
          .map((e) => `data: ${JSON.stringify(e)}\n\n`)
          .join("") + "data: [DONE]\n\n",
    }),
  );
  await page.goto("/fr/explorer");
  await page.waitForLoadState("networkidle");
  const before = scripts.length;
  await page.locator("header").getByRole("button", { name: "Assistant" }).click();
  const panel = page.getByTestId("chat-panel");
  await panel.getByRole("textbox").fill("un concert samedi");
  await panel.getByRole("textbox").press("Enter");
  expect(scripts.length).toBeGreaterThan(before);

  await expect(panel.getByRole("link", { name: "La Nuit du jazz" })).toHaveAttribute("href", /\/evenement\/nuit-du-jazz$/);
  await expect(panel.getByRole("link", { name: "ESN CosmoLyon" })).toHaveAttribute("href", /\/vie-etudiante#esn-cosmolyon$/);
  await expect(panel).not.toContainText("[");

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page.locator("header").getByRole("button", { name: "Assistant" })).toBeFocused();
  await page.locator("header").getByRole("button", { name: "Assistant" }).click();
  await expect(panel).toContainText("La Nuit du jazz");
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
    const { data } = await (await request.get("/api/guide/the-monkey-club")).json();
    const { id } = data;
    const events = [
      { type: "start" },
      { type: "text-start", id: "0" },
      { type: "text-delta", id: "0", delta: `Voici un bar.\n\n[id:${id}] **The Monkey Club** : cocktails *maison*.` },
      { type: "text-end", id: "0" },
      { type: "finish" },
    ];
    await page.route("**/api/chat", (route) =>
      route.fulfill({
        headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
        body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n",
      }),
    );
    await page.goto("/fr");
    await page.getByTestId("ask-box").getByRole("listitem").first().getByRole("button").click();
    const panel = page.getByTestId("chat-panel");
    await expect(panel).toContainText("The Monkey Club : cocktails maison.");
    const link = panel.getByRole("link", { name: "Voir sur la carte" });
    await expect(link).toBeInViewport({ ratio: 1 });
    await link.click();
    await expect(page).toHaveURL(/carte\?lieu=the-monkey-club/);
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
