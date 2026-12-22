import { test, expect, type Page } from "@playwright/test";

/**
 * Soirée Builder: each vibe, then two together, must suggest venues.
 * Runs on the local build (`npm run test:e2e`) and on the deployed site
 * (`npm run test:live`).
 */
test.use({ locale: "fr-FR" });

const VIBES = ["Chill", "Festif", "Culture", "Découverte"] as const;

async function suggestionsFor(page: Page, vibes: readonly string[]) {
  await page.addInitScript(() => {
    localStorage.setItem("lyon-night-onboarding-done", "true");
    localStorage.setItem("lng-cookie-consent", "declined");
    localStorage.setItem("pwa-install-dismissed", "1");
  });
  await page.goto("/fr/soiree", { waitUntil: "networkidle" });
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
  const firstName = await venues.first().locator("p").first().innerText();

  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("heading", { name: "Ton plan" })).toBeVisible();
  await expect(page.getByText(firstName, { exact: true })).toBeVisible();
});
