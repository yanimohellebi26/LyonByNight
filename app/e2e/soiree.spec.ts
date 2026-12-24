import { test, expect, type Page } from "@playwright/test";

/**
 * Evening planner: each vibe, then two together, must suggest venues.
 * Runs on the local build (`npm run test:e2e`) and on the deployed site
 * (`npm run test:live`).
 */
test.use({ locale: "fr-FR" });

const VIBES = ["Chill", "Festif", "Culture", "Découverte"] as const;

async function suggestionsFor(page: Page, vibes: readonly string[]) {
  await page.addInitScript(() => {
    localStorage.setItem("pwa-install-dismissed", "1");
  });
  await page.goto("/fr/soiree");
  // The counts come once the page is live: a click before that would be lost.
  await expect(page.getByRole("button", { name: /^Chill.*\d+ lieux/ })).toBeVisible();
  // Two weeks ahead: late in the evening, tonight has room for one or two stops only.
  await page.getByLabel("Date", { exact: true }).fill(new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10));
  for (const vibe of vibes) {
    const button = page.getByRole("button", { name: new RegExp(`^${vibe}`) });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByRole("button", { name: "Suivant" }).click();
  const venues = page.getByTestId("venue-suggestion");
  await expect(venues.first()).toBeVisible({ timeout: 15_000 });
  return venues;
}

for (const vibe of VIBES) {
  test(`"${vibe}" suggests at least 3 venues`, async ({ page }) => {
    const venues = await suggestionsFor(page, [vibe]);
    expect(await venues.count()).toBeGreaterThanOrEqual(3);
  });
}

test("two vibes together lead to a plan with the chosen venues", async ({ page }) => {
  const venues = await suggestionsFor(page, ["Chill", "Culture"]);
  const count = await venues.count();
  expect(count).toBeGreaterThanOrEqual(3);
  const firstName = await venues.first().getByTestId("name").innerText();

  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("heading", { name: /^Votre plan/ })).toBeVisible();
  await expect(page.getByText(firstName, { exact: true })).toBeVisible();
});
