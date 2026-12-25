import { test, expect } from "@playwright/test";

/**
 * What a visitor sees with an empty browser: no window, no veil, no banner,
 * then filters that act on the list. Also runs on the deployed site.
 */
test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(45_000);

for (const path of ["/fr", "/en"]) {
  test(`${path} stays uncovered 10 s after opening`, async ({ page }) => {
    await page.goto(path);
    await page.waitForTimeout(10_000);

    await expect(page.locator('[role="dialog"], [aria-modal="true"]')).toHaveCount(0);
    const title = page.locator("h1").first();
    await expect(title).toBeInViewport();
    // The title itself is hit at its centre: nothing lies on top of it.
    const onTop = await title.evaluate((h1) => {
      const box = h1.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return hit !== null && (h1 === hit || h1.contains(hit));
    });
    expect(onTop).toBe(true);
  });
}

test("a district chip filters the list", async ({ page }) => {
  await page.goto("/fr/explorer");
  const chips = page.getByRole("dialog").getByTestId("guide-filters");
  const count = page.getByTestId("result-count");
  await expect(count).toHaveText(/\d+ adresses/);
  const before = await count.innerText();

  await page.getByRole("button", { name: "Filtres" }).click();
  const chip = chips.getByRole("button", { name: "4e", exact: true });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/arrondissement=4e/);
  await expect(count).toHaveText(/\d+ adresses/);
  await expect(count).not.toHaveText(before);

  await chip.click();
  await expect(count).toHaveText(before);
});
