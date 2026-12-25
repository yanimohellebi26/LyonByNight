import { readFileSync } from "fs";
import { expect, test, type Page } from "@playwright/test";

/** The whole way through /visiter: answer, change, keep, share, print, start. */
test.setTimeout(60_000);

const steps = (page: Page) => page.getByTestId("trip-step");
const names = (page: Page) => steps(page).locator("h3").allInnerTexts();
const ids = (page: Page) => steps(page).evaluateAll((all) => all.map((x) => x.getAttribute("data-id")));
const handle = (page: Page, i: number) => steps(page).nth(i).locator("[data-handle]");

/** The page answers once its buttons are wired. */
async function open(page: Page, path = "/fr/visiter") {
  await page.goto(path);
  await expect(page.getByRole("button", { name: "Commencer maintenant" }).or(page.getByRole("button", { name: "Start now" }))).toBeEnabled();
}

test("a route is there on arrival and follows each answer", async ({ page }) => {
  await open(page);
  expect(await steps(page).count()).toBeGreaterThan(4);
  await expect(page.getByTestId("trip-summary")).toContainText("km à pied");

  const before = await ids(page);
  await page.getByText("Week-end", { exact: true }).click();
  await expect(page.getByRole("tab")).toHaveCount(2);
  await page.getByText("Culture", { exact: true }).click();
  await expect(page).toHaveURL(/d=weekend/);
  await expect(page).toHaveURL(/e=culture/);
  await expect.poll(() => ids(page)).not.toEqual(before);

  await page.getByRole("tab").nth(0).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab").nth(1)).toHaveAttribute("aria-selected", "true");
});

test("replace, keep, remove, undo; the address holds it all", async ({ page }) => {
  await open(page);
  const first = await names(page);

  await steps(page).nth(1).getByRole("button", { name: /Remplacer/ }).click();
  const option = page.getByTestId("picker").locator("li button").nth(1);
  await option.click();
  await expect.poll(async () => (await names(page))[1]).not.toBe(first[1]);
  const chosen = (await names(page))[1];

  // What was chosen stays when an answer changes.
  await page.getByText(/^Tranquille/).click();
  await expect(page).toHaveURL(/r=doux/);
  expect(await names(page)).toContain(chosen);

  const count = await steps(page).count();
  const gone = (await names(page))[0] === chosen ? 1 : 0;
  const removed = (await names(page))[gone];
  await steps(page).nth(gone).getByRole("button", { name: `Retirer ${removed}` }).click();
  await expect(steps(page)).toHaveCount(count - 1);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(steps(page)).toHaveCount(count);
  await steps(page).nth(gone).getByRole("button", { name: `Retirer ${removed}` }).click();
  await expect(steps(page)).toHaveCount(count - 1);

  const route = await ids(page);
  const other = await page.context().newPage();
  await open(other, page.url());
  expect(await ids(other)).toEqual(route);

  // The other language shows the same route.
  await other.getByRole("button", { name: "English" }).click();
  await expect(other).toHaveURL(/\/en\/visiter\?/);
  await expect.poll(() => ids(other)).toEqual(route);
});

test("reorder with the keyboard, then with the mouse", async ({ page }) => {
  await open(page);
  const before = await ids(page);
  await handle(page, 0).focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => ids(page)).toEqual([before[1], before[0], ...before.slice(2)]);
  await expect(handle(page, 1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => ids(page)).toEqual(before);

  // Both stops away from the edges of the screen, where the page would scroll by itself during the drag.
  await handle(page, 2).evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await handle(page, 1).hover();
  const from = (await handle(page, 1).boundingBox())!;
  const to = (await handle(page, 2).boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + 60, { steps: 4 });
  await page.mouse.move(from.x + 20, to.y + 60, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await ids(page))[2]).toBe(before[1]);
});

test("festival, public holiday and calendar file of a dated day", async ({ page }) => {
  await open(page, "/fr/visiter?d=weekend&j=2027-05-08");
  await expect(page.getByTestId("highlights")).toContainText("Nuits sonores");
  await expect(page.getByTestId("holiday")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Agenda (.ics)" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("lyon-2027-05-08.ics");
  const text = readFileSync(await file.path(), "utf-8");
  expect(text.match(/BEGIN:VEVENT/g)!.length).toBe(await steps(page).count());
  expect(text).toContain("DTSTART");
  await expect(page.getByRole("link", { name: "Google Maps", exact: true })).toHaveAttribute("href", /google\.com\/maps\/dir\/.*waypoints/);
});

test("without a date the calendar asks for one", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Agenda (.ics)" }).click();
  await expect(page.locator("#visite-date")).toBeFocused();
});

test("a ready-made route, and one printed sheet a day", async ({ page }) => {
  await open(page);
  await page.getByRole("link", { name: /Une semaine en Erasmus/ }).click();
  await expect(page.getByRole("tab")).toHaveCount(7);
  await expect(page).toHaveURL(/b=etudiant/);
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)!.length).toBe(7);
});

test.describe("in the street", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    permissions: ["geolocation"],
    geolocation: { latitude: 45.7623, longitude: 4.8225 },
  });

  test("the current stop and the next one", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Commencer maintenant" }).click();
    const bar = page.getByTestId("now-bar");
    await expect(bar).toBeVisible();
    await expect(page).toHaveURL(/j=\d{4}-\d\d-\d\d/);
    await bar.getByRole("button", { name: "Utiliser ma position" }).click();
    await expect(bar.getByRole("button", { name: "Utiliser ma position" })).toHaveCount(0);
    await bar.getByRole("button", { name: "Quitter" }).click();
    await expect(bar).toHaveCount(0);
  });

  for (const path of ["/fr/visiter", "/en/visiter?d=semaine&e=manger.fetes&j=2027-06-11"]) {
    test(`${path} fits the phone, with targets a finger can hit`, async ({ page }) => {
      await open(page, path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      const small = await page.locator("#programme button, #programme select").evaluateAll((all) =>
        all.flatMap((x) => {
          const { height, width } = x.getBoundingClientRect();
          return height > 0 && (height < 44 || width < 44) ? [`${x.textContent} ${width}x${height}`] : [];
        })
      );
      expect(small).toEqual([]);
    });
  }
});

test("on a phone, the map library waits until the map is near", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/fr/sortie");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".maplibregl-map")).toHaveCount(0);

  await page.goto("/fr/visiter");
  await page.getByTestId("trip-plan").evaluate((map) => map.scrollIntoView());
  await expect(page.locator(".maplibregl-map")).toBeVisible();
});
