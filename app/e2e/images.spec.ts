import { test, expect, type Page } from "@playwright/test";

/**
 * Every picture on these pages must really show: a remote photo that fails is
 * replaced by the drawn plan, so none may stay broken. Runs on the local build
 * and on the deployed site (`npm run test:live`).
 */
test.use({ locale: "fr-FR" });
test.setTimeout(60_000);

async function imagesOf(page: Page, path: string) {
  await page.goto(path, { waitUntil: "load" });
  await expect(page.locator("h1").first()).toBeVisible();
  await page.waitForTimeout(1500);
  // Lazy pictures only load once scrolled to.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
  });
  const visible = () =>
    page.locator("img").evaluateAll((imgs) =>
      (imgs as HTMLImageElement[])
        .filter((i) => i.offsetParent !== null)
        .map((i) => ({ src: i.currentSrc || i.src, width: i.complete ? i.naturalWidth : -1 }))
    );
  await expect.poll(async () => (await visible()).filter((i) => i.width <= 0), { timeout: 20_000 }).toEqual([]);
  return visible();
}

for (const path of ["/fr", "/fr/explorer", "/fr/evenements"]) {
  test(`${path} has no broken picture`, async ({ page }) => {
    const images = await imagesOf(page, path);
    expect(images.filter((i) => /unsplash|themed/.test(i.src))).toEqual([]);
  });
}

test("the six district photos show, each with its credit", async ({ page }) => {
  const images = await imagesOf(page, "/fr");
  expect(new Set(images.filter((i) => i.src.includes("quartiers")).map((i) => i.src)).size).toBe(6);
  await expect(page.getByTestId("photo-credits").getByRole("link")).toHaveCount(6);
});

test("a venue without a photo shows its position on the plan", async ({ page }) => {
  await page.goto("/fr/lieu/le-mos-maker-of-stories");
  await expect(page.getByTestId("lieu-plan").first()).toBeVisible();
});
