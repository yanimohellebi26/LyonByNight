import { test, expect, type Page } from "@playwright/test";

/**
 * Every picture on these pages must really show, and none is hotlinked. Runs on the local build
 * and on the deployed site (`npm run test:live`).
 */
test.use({ locale: "fr-FR" });
test.setTimeout(60_000);

async function imagesOf(page: Page, path: string) {
  await page.goto(path, { waitUntil: "load" });
  await expect(page.locator("h1").first()).toBeVisible();
  await page.waitForTimeout(1500);
  // Lazy pictures only load once near the screen: open the folded lists, then go to each picture.
  await page.evaluate(async () => {
    for (const fold of document.querySelectorAll("details")) fold.open = true;
    for (const img of document.images) {
      if (img.offsetParent === null) continue;
      img.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      await new Promise((r) => setTimeout(r, 60));
    }
  });
  const visible = () =>
    page
      .locator("img")
      .evaluateAll((imgs) =>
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
  expect(new Set(images.flatMap((i) => /quartiers(?:%2F|\/)([a-z-]+)/.exec(i.src)?.[1] ?? [])).size).toBe(6);
  // The six authors, and the page that credits all the others.
  await expect(page.getByTestId("photo-credits").getByRole("link")).toHaveCount(7);
});
