import { test, expect } from "@playwright/test";
import { soireeDe, soireeDouteuse } from "../src/lib/soir/soiree";

/** Tonight, meeting people, and the filters on drinks. */
test.use({ locale: "fr-FR" });

test("the evening is worked out at each visit, at the time of Lyon", async ({ page }) => {
  const response = await page.goto("/fr/ce-soir");
  expect(response!.headers()["cache-control"]).toMatch(/no-store|no-cache/);
  expect(response!.headers()["x-nextjs-cache"]).toBeUndefined();
  const { minute, date } = soireeDe();
  const text = await page.locator("h1 + p").innerText();
  const [, h, m] = /Il est (\d+)\s*h\s*(\d*)/.exec(text)!;
  const shown = Number(h) * 60 + Number(m || 0);
  expect(Math.abs(((minute % 1440) - shown + 1440) % 1440)).toBeLessThanOrEqual(1);
  await expect(page.getByTestId("doubt")).toHaveCount(soireeDouteuse(date) ? 1 : 0);
  await expect(page.getByTestId("tonight-events")).toBeVisible();
  await expect(page.getByTestId("way-home").getByRole("link", { name: /TCL/ })).toHaveAttribute(
    "href",
    /^https:\/\/www\.tcl\.fr/,
  );
});

test("both pages exist in English, one click from the home page", async ({ page }) => {
  await page.goto("/en");
  const entries = page.getByTestId("home-entries");
  await entries.getByRole("link", { name: /tonight/i }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tonight in Lyon" })).toBeVisible();
  await page.goto("/en");
  await entries.getByRole("link", { name: /Meet people/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Meet people" })).toBeVisible();
});

test("every group and every place to meet people cites its source", async ({ page }) => {
  await page.goto("/fr/rencontrer");
  for (const id of ["international", "langues", "sport", "jeux"]) {
    const groups = page.locator(`#${id} li`).filter({ has: page.getByRole("heading") });
    expect(await groups.count(), id).toBeGreaterThan(0);
    for (const group of await groups.all())
      expect(await group.locator('a[href^="http"]').count(), id).toBeGreaterThan(0);
  }
  const places = page.getByTestId("talk-place");
  expect(await places.count()).toBeGreaterThan(5);
  for (const place of await places.all()) expect(await place.locator('a[href^="http"]').count()).toBeGreaterThan(0);
  await expect(page.locator("main").getByRole("link", { name: "Proposer une sortie" })).toHaveAttribute("href", "/fr/sortie");
  await expect(page.locator("main").locator('a[href*="/groupes"], a[href*="/auth"], a[href*="/connexion"]')).toHaveCount(0);
});

test("a jump link opens on the group it names", async ({ page }) => {
  await page.goto("/fr/rencontrer");
  const broken = await page
    .locator('main a[href^="#"]')
    .evaluateAll((links) =>
      links.map((a) => a.getAttribute("href")!.slice(1)).filter((id) => !document.getElementById(decodeURIComponent(id))),
    );
  expect(broken).toEqual([]);
});

test("the price filter only gives dated prices", async ({ page }) => {
  await page.goto("/fr/explorer?pinte=1");
  const drinks = page.locator("main").getByTestId("drinks");
  await expect(drinks.first()).toBeVisible();
  expect(await drinks.count()).toBe(11);
  for (const text of await drinks.allInnerTexts()) expect(text).toMatch(/relevé en \S+ 20\d\d/i);
});

test("the page of a bar links to where its price was read", async ({ page }) => {
  await page.goto("/fr/lieu/xs-bar");
  const drinks = page.getByTestId("drinks").first();
  await expect(drinks).toContainText("6 €");
  await expect(drinks.getByRole("link")).toHaveAttribute("href", "https://xs-bar.fr/menu.php");
});
