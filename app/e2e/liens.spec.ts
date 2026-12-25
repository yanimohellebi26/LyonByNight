import { expect, test } from "@playwright/test";

// The three parts of the site lead to each other: map, route, place, outing, event.

test("the places picked on the map make a route, and each stop opens its page", async ({ page }) => {
  await page.goto("/fr/visiter?lieux=le-sucre-club,the-monkey-club");
  const stop = page.getByRole("link", { name: "Le Sucre", exact: true }).first();
  await expect(stop).toBeVisible();
  await expect(page.getByRole("link", { name: "The Monkey Club", exact: true }).first()).toBeVisible();
  await stop.click();
  await expect(page).toHaveURL(/\/fr\/lieu\/le-sucre-club$/);
});

test("a place page starts an outing at that place", async ({ page }) => {
  await page.goto("/fr/lieu/le-sucre-club");
  await page.getByRole("link", { name: "Organiser une sortie ici" }).click();
  await expect(page).toHaveURL(/\/fr\/sortie\?lieu=le-sucre-club/);
  await expect(page.getByText("Le Sucre").first()).toBeVisible();
});

test("the old page of a merged place leads to the one that stays", async ({ page }) => {
  await page.goto("/fr/lieu/le-sucre");
  await expect(page).toHaveURL(/\/fr\/lieu\/le-sucre-club$/);
});

test("an event leads to the page of its venue", async ({ page, request }) => {
  const { data } = await (await request.get("/api/events?period=month")).json();
  const event = data.find((e: { lieu_id: string }) => e.lieu_id);
  await page.goto(`/fr/evenement/${encodeURIComponent(event.id)}`);
  await page.locator('main a[href*="/fr/lieu/"]').first().click();
  await expect(page).toHaveURL(/\/fr\/lieu\//);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("the route, the outings and the student groups are one tap from the home page", async ({ page }) => {
    for (const path of ["/visiter", "/sortie", "/vie-etudiante", "/mes-sorties"]) {
      await page.goto("/fr");
      await page.locator(`a[href="/fr${path}"]:visible`).first().tap();
      await expect(page).toHaveURL(new RegExp(`/fr${path}`));
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    }
  });

  test("the agenda leads to the student groups", async ({ page }) => {
    await page.goto("/fr/evenements");
    await page.locator('main a[href="/fr/vie-etudiante"]:visible').first().tap();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Trouver son groupe");
  });
});
