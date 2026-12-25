import { expect, test } from "@playwright/test";

/** Agenda, calendar feed, event suggestion and associations. */

test.use({ locale: "fr-FR" });

test("filters live in the address and survive a reload", async ({ page }) => {
  await page.goto("/fr/evenements");
  await page.getByRole("button", { name: "30 jours" }).click();
  await expect(page).toHaveURL(/quand=30-jours/);
  await page.getByRole("button", { name: "Sport", exact: true }).click();
  await expect(page).toHaveURL(/cat=sport/);
  await page.getByRole("button", { name: "Gratuit", exact: true }).click();
  await expect(page).toHaveURL(/gratuit=1/);
  await page.reload();
  await expect(page.getByRole("button", { name: "Sport", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Effacer les filtres" }).click();
  await expect(page).toHaveURL(/evenements\?quand=30-jours$/);
});

test("sources and the time of the last update are shown", async ({ page }) => {
  await page.goto("/fr/evenements");
  const block = page.locator("#sources");
  await expect(block.getByText(/Dernière mise à jour/)).toBeVisible();
  // Any source can vanish between two collections: it keeps its name and loses its link.
  const sources = await block.getByRole("listitem").all();
  expect(sources.length).toBeGreaterThan(5);
  for (const source of sources) {
    const gone = /Sa page n'existe plus/.test(await source.innerText());
    await expect(source.getByRole("link")).toHaveCount(gone ? 0 : 1);
  }
});

test("the calendar follows the selection", async ({ page, request }) => {
  await page.goto("/fr/evenements?cat=sport&quand=30-jours");
  await page.getByRole("button", { name: /Suivre cette sélection/ }).click();
  const adresse = await page.getByLabel("Adresse à coller dans votre calendrier").inputValue();
  expect(adresse).toMatch(/\/api\/events\/agenda\.ics\?cat=sport$/);
  const res = await request.get(new URL(adresse).pathname + new URL(adresse).search);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  expect(await res.text()).toMatch(/^BEGIN:VCALENDAR\r\n[\s\S]*END:VCALENDAR\r\n$/);
});

test("a suggestion is checked, then opens a filled-in issue without storing anything", async ({ page, context }) => {
  // Nothing leaves the machine: GitHub is answered here.
  await context.route("https://github.com/**", (route) => route.fulfill({ body: "ok" }));
  const envois: string[] = [];
  page.on("request", (r) => r.method() === "POST" && envois.push(r.url()));
  await page.goto("/fr/evenements/proposer");
  await page.getByRole("button", { name: "Continuer sur GitHub" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "4 champs" })).toBeVisible();
  await expect(page.getByLabel("Nom de l'événement")).toBeFocused();

  const demain = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Nom de l'événement").fill("Bal folk");
  await page.getByLabel("Date", { exact: true }).fill(demain);
  await page.getByLabel("Lieu", { exact: true }).fill("Place des Tapis");
  await page.getByLabel("Page officielle").fill("https://exemple.fr/bal");
  const [onglet] = await Promise.all([context.waitForEvent("page"), page.getByRole("button", { name: "Continuer sur GitHub" }).click()]);
  // A new tab is empty for an instant.
  await onglet.waitForURL("https://github.com/**");
  const url = new URL(onglet.url());
  expect(url.pathname).toMatch(/\/issues\/new$/);
  expect(url.searchParams.get("title")).toBe(`Événement : Bal folk, ${demain}`);
  await expect(page.getByRole("status").filter({ hasText: "nouvel onglet" })).toBeVisible();
  expect(envois).toEqual([]);
});

test("associations: filters, next meetings and links to the entries", async ({ page }) => {
  await page.goto("/fr/vie-etudiante");
  await expect(page.getByRole("heading", { name: "Prochains rendez-vous" })).toBeVisible();
  await page.getByRole("button", { name: "Langues", exact: true }).click();
  await expect(page).toHaveURL(/theme=langues/);
  await expect(page.getByRole("heading", { level: 2, name: "Sport" })).toHaveCount(0);
  await page.getByLabel("Jour", { exact: true }).selectOption({ label: "Mardi" });
  await expect(page).toHaveURL(/jour=2/);
  await page.getByRole("link", { name: "Effacer les filtres" }).click();
  await expect(page).toHaveURL(/vie-etudiante$/);
  await expect(page.getByText(/Vérifié le/).first()).toBeVisible();
});

test("the filters work from the keyboard", async ({ page }) => {
  await page.goto("/fr/vie-etudiante");
  await page.getByRole("button", { name: "Jeux", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/theme=jeux/);
  await expect(page.getByRole("button", { name: "Jeux", exact: true })).toBeFocused();
});

for (const width of [390, 768, 1440]) {
  test(`${width} px: nothing overflows and targets are large enough`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/fr/evenements?quand=30-jours", "/en/evenements", "/fr/evenements/proposer", "/fr/vie-etudiante", "/en/vie-etudiante"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
      const petites = await page
        .locator("main button:visible, main select:visible, main input:visible, main summary:visible")
        .evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent));
      expect(petites, path).toEqual([]);
    }
  });
}
