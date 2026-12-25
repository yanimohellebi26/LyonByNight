import { expect, test, type Page } from "@playwright/test";

/** The first useful answer on the first screen, on a phone above all (review of 25 December 2026). */
const PHONE = { width: 390, height: 844 };
const FRIDAY_NIGHT = new Date("2027-01-08T20:30:00Z");
test.use({ locale: "fr-FR", viewport: PHONE });

const top = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!.y;

test("the page of a place opens on its photograph, with today's hours", async ({ page }) => {
  await page.clock.setFixedTime(FRIDAY_NIGHT);
  await page.goto("/fr/lieu/le-sucre-club");
  expect(await top(page, "main figure img")).toBeLessThan(await top(page, "h1"));
  const days = page.getByTestId("hours-week").locator("tbody tr");
  await expect(days.filter({ visible: true })).toHaveCount(1);
  await expect(days.filter({ visible: true })).toContainText("23 h à 5 h");
  await page.getByRole("button", { name: "Toute la semaine" }).click();
  await expect(days.filter({ visible: true })).toHaveCount(7);

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.reload();
  await expect(days.filter({ visible: true })).toHaveCount(7);
});

test("hours that cannot be right are not drawn", async ({ page }) => {
  await page.goto("/fr/lieu/l-antr-opotes-bouchon-lyonnais");
  await expect(page.getByTestId("open-state").first()).toHaveText("horaires à vérifier");
  await expect(page.getByTestId("hours-week")).toHaveCount(0);
});

test("the programme of a visit is illustrated", async ({ page }) => {
  await page.goto("/fr/visiter");
  expect(await page.getByTestId("trip-step").locator("img").count()).toBeGreaterThanOrEqual(5);
  await expect(page.locator("#parcours-prets li img")).toHaveCount(6);
});
