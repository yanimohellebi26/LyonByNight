import { expect, test, type Page } from "@playwright/test";

/** The defects of the audit of 24 December 2026, each as the visitor met it. */
test.use({ locale: "fr-FR", viewport: { width: 390, height: 844 } });

const nextDay = (weekday: number) => {
  const d = new Date(Date.now() + 14 * 864e5);
  while (d.getUTCDay() !== weekday) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const at = (page: Page, iso: string) => page.clock.setFixedTime(new Date(iso));

test("« Sortir ce soir » opens on the places of tonight", async ({ page, request }) => {
  await page.goto("/fr");
  await page.locator('main a[href$="/ce-soir"]').first().click();
  await expect(page).toHaveURL(/\/ce-soir$/);
  await expect(page.locator("main h1")).toBeVisible();
  await page.goto("/fr/explorer?univers=sortir&tri=soir");
  await expect(page.getByLabel("Trier")).toHaveValue("soir");
  const { data } = await (await request.get("/api/guide?univers=sortir&tri=soir&limit=5")).json();
  await expect(page.getByTestId("lieu-row").first()).toContainText(data[0].nom);
  expect(data.every((l: { ouvertures: unknown }) => l.ouvertures !== null)).toBe(true);
});

test("the hours are in doubt on New Year's Eve, not the day before", async ({ page }) => {
  await at(page, "2026-12-31T20:00:00Z");
  await page.goto("/fr/lieu/le-fantome-de-l-opera");
  await expect(page.getByTestId("open-state").first()).toContainText("veille de fête, à vérifier");
  await at(page, "2026-12-30T20:00:00Z");
  await page.reload();
  await expect(page.getByTestId("open-state").first()).toHaveText(/ouvert jusqu'à 1/);
});

test("the search understands « boîte de nuit », corrects a mistake, and never ends on nothing", async ({ page }) => {
  await page.goto("/fr/explorer?q=boîte de nuit");
  await expect(page.getByTestId("lieu-row").first()).toContainText("Club");
  await page.goto("/fr/explorer?q=cocktial");
  await expect(page.getByTestId("corrected")).toContainText("cocktail");
  await page.goto("/fr/explorer?q=xyzzqq");
  await page.getByTestId("empty-results").getByRole("button", { name: "Club" }).click();
  await expect(page).toHaveURL(/genre=club/);
  await expect(page.getByRole("searchbox", { name: "Chercher une adresse", exact: true })).toHaveValue("");
  await expect(page.getByTestId("lieu-row").first()).toBeVisible();
});

test("the search of the header leads to the event itself, and Enter to the list", async ({ page, request }) => {
  const { data } = await (await request.get("/api/events?q=concert")).json();
  await page.goto("/fr/explorer");
  const box = page.getByRole("dialog").getByRole("textbox");
  // The shortcut answers once the header is live.
  const openSearch = () =>
    expect(async () => {
      if (!(await box.isVisible())) await page.keyboard.press("Control+k");
      await expect(box).toBeVisible({ timeout: 1_000 });
    }).toPass();
  await openSearch();
  await box.fill("concert");
  await page.getByRole("dialog").locator(`a[href$="/evenement/${encodeURIComponent(data[0].id)}"]`).click();
  await expect(page.locator("h1")).toHaveText(data[0].titre);

  await page.goto("/fr/explorer");
  await openSearch();
  await box.fill("karaoké");
  await box.press("Enter");
  await expect(page).toHaveURL(/explorer\?q=karaok/);
  await expect(page.getByRole("searchbox", { name: "Chercher une adresse", exact: true })).toHaveValue("karaoké");
});

test("an evening is in order: each stop later than the one before, and open", async ({ page }) => {
  await page.goto("/fr/soiree");
  await expect(page.getByRole("button", { name: /^Chill.*\d+ lieux/ })).toBeVisible();
  await page.getByLabel("Date", { exact: true }).fill(nextDay(4));
  await page.getByRole("button", { name: /^Festif/ }).click();
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByTestId("venue-suggestion").first()).toBeVisible();
  for (const text of await page.getByTestId("event-suggestion").allInnerTexts()) {
    expect(Number(text.match(/(\d+)\s*h/)?.[1])).toBeGreaterThanOrEqual(18);
  }
  await page.getByRole("button", { name: "Suivant" }).click();
  const times = await page.getByTestId("stop-time").allInnerTexts();
  expect(times.length).toBeGreaterThanOrEqual(3);
  const minutes = times.map((text) => {
    const [, h, m] = text.match(/^vers (\d+)\s*h(?:\s*(\d+))?/)!;
    return (Number(h) < 12 ? Number(h) + 24 : Number(h)) * 60 + Number(m ?? 0);
  });
  expect([...minutes].sort((a, b) => a - b)).toEqual(minutes);
});

test.describe("outings", () => {
  test.skip(Boolean(process.env.E2E_BASE_URL), "creates outings: local server only");

  test("a place closed that day is said to the organiser, then to the guests", async ({ page, request, browser }) => {
    await page.goto("/fr/sortie?lieu=le-fantome-de-l-opera");
    await expect(page.getByTestId("closed-note")).toBeEmpty();
    const { data } = await (
      await request.post("/api/sorties", {
        data: {
          titre: "Dimanche",
          mot: "",
          prenom: "Inès",
          heure: "20:00",
          dates: [nextDay(0)],
          lieux: [{ ref: "le-fantome-de-l-opera" }],
          evenement: null,
        },
      })
    ).json();
    const guest = await (await browser.newContext({ locale: "fr-FR" })).newPage();
    await guest.goto(`/fr/sortie/${data.code}`);
    await expect(guest.getByTestId("closed-note")).toContainText(/Fantôme de l'Opéra : fermé le dimanche/);
    // In the form, the same warning as soon as a Sunday is picked.
    await page.locator('[data-field="days"] button', { hasText: /dim/i }).first().click();
    await expect(page.getByTestId("closed-note")).toContainText("fermé le dimanche");
  });

  test("nothing of an outing stays in the cache of the browser", async ({ page }) => {
    await page.goto("/fr/sortie");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.getByRole("button", { name: "Une idée" }).click();
    await page.locator('[data-field="what"] input').fill("Sortie secrète");
    await page.locator('[data-field="days"] button').nth(3).click();
    await page.getByLabel("Votre prénom ou surnom").fill("Inès");
    await page.getByRole("button", { name: "Créer le lien" }).click();
    await expect(page.locator("h1")).toHaveText("Sortie secrète");
    await page.goto("/fr/mes-sorties");
    await page.getByRole("link", { name: "Sortie secrète" }).click();
    await expect(page.locator("h1")).toHaveText("Sortie secrète");
    const kept = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const key of await caches.keys())
        for (const request of await (await caches.open(key)).keys()) urls.push(request.url);
      return urls;
    });
    expect(kept.length).toBeGreaterThan(0);
    const allowed = /^http:\/\/127\.0\.0\.1:\d+\/(_next\/static\/|icons\/|offline\.html$|manifest\.json$)/;
    expect(kept.filter((url) => !allowed.test(url))).toEqual([]);
  });
});

test("« Langues et Erasmus » has no story time, and names groups when it is empty", async ({ page }) => {
  await page.goto("/fr/evenements?cat=langues&quand=30-jours");
  await expect(page.getByText(/pour enfants/)).toHaveCount(0);
  await expect(page.getByText("Sweet Books")).toHaveCount(0);
  await page.goto("/fr/evenements?cat=langues&q=xyzzqq");
  await expect(page.getByTestId("language-groups").getByRole("listitem").first()).toBeVisible();
});

test("a place gives the date of its sources, not of the file", async ({ page }) => {
  await page.goto("/fr/lieu/strip-club");
  await expect(page.getByText("Source la plus récente : 12 juillet 2023.")).toBeVisible();
  await expect(page.getByText(/Fiche mise à jour/)).toHaveCount(0);
});

test("the pages of accounts and groups lead elsewhere, and nothing links to them", async ({ page, request }) => {
  for (const [from, to] of [
    ["/groupes/abc", "/fr/sortie"],
    ["/fr/groupes", "/fr/sortie"],
    ["/fr/groupes/rejoindre?code=ABC", "/fr/sortie"],
    ["/en/evenements/creer", "/en/sortie"],
    ["/fr/login", "/fr"],
    ["/en/register", "/en"],
    ["/fr/profil", "/fr"],
    ["/auth/visiteur", "/fr"],
  ]) {
    // The language of the page before is kept in a cookie, which "/auth" would follow.
    await page.context().clearCookies();
    await page.goto(from);
    expect(new URL(page.url()).pathname, from).toBe(to);
    // Nothing the page still asks for may write that cookie again.
    await page.goto("about:blank");
  }
  for (const path of ["/api/groups", "/api/user-events"]) expect((await request.get(path)).status(), path).toBe(404);
  for (const path of ["/fr", "/fr/sortie", "/fr/mes-sorties", "/fr/evenements", "/sitemap.xml"]) {
    const html = await (await request.get(path)).text();
    expect(html, path).not.toMatch(/\/(groupes|login|register|profil|evenements\/creer)["/?<]/);
  }
});

test("the contact asks for no account", async ({ page }) => {
  await page.goto("/fr/mentions-legales");
  const links = page.getByRole("link", { name: "page de contact" });
  await expect(links).toHaveCount(2);
  await expect(links.first()).toHaveAttribute("href", "https://www.yanimohellebi.tech/contact");
  await expect(page.getByText(/GitHub/)).toHaveCount(0);
});

test("the legal notice is in the language of the page, and names who answers for the data", async ({ page }) => {
  for (const [path, title, controller] of [
    ["/fr/mentions-legales", "Mentions légales", "Le responsable du traitement est Yani Mohellebi"],
    ["/en/mentions-legales", "Legal notice", "The data controller is Yani Mohellebi"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByText(controller)).toBeVisible();
    await expect(page.locator("h2").filter({ hasText: /^\d\./ })).toHaveCount(7);
  }
});

test("robots.txt names the sitemap and leaves the API out", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(response.status()).toBe(200);
  const text = await response.text();
  expect(text).toContain("Disallow: /api/");
  expect(text).toMatch(/^Sitemap: https:\/\/.+\/sitemap\.xml$/m);
});
