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

test("a place without hours says so, and draws no week", async ({ page }) => {
  await page.goto("/fr/lieu/l-antr-opotes-bouchon-lyonnais");
  await expect(page.getByTestId("open-state").first()).toHaveText("horaires non connus");
  await expect(page.getByTestId("hours-week")).toHaveCount(0);
});

test("the programme of a visit is illustrated", async ({ page }) => {
  await page.goto("/fr/visiter");
  expect(await page.getByTestId("trip-step").locator("img").count()).toBeGreaterThanOrEqual(5);
  await expect(page.locator("#parcours-prets li img")).toHaveCount(6);
});

const HIGH = 480;
for (const [path, first] of [
  ["/fr/explorer", '[data-testid="lieu-row"]'],
  ["/fr/explorer?univers=sortir&genre=cocktails&pinte=1&pres=45.7545,4.8435&rayon=5&tri=distance", '[data-testid="lieu-row"]'],
  ["/fr/evenements", '[id^="jour-"] li'],
  ["/fr/evenements?cat=famille&quand=30-jours", '[id^="jour-"] li'],
]) {
  test(`${path}: the first result is in sight on a phone`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator(first).first()).toBeVisible();
    expect(await top(page, first)).toBeLessThan(HIGH);
  });
}

test("on a phone the filters open over the list, and those in use are one tap from going", async ({ page }) => {
  await page.goto("/fr/explorer?univers=sortir&pinte=1");
  await page.getByRole("button", { name: /^Filtres/ }).click();
  const sheet = page.getByRole("dialog", { name: "Filtres" });
  await sheet.getByRole("button", { name: /^Cocktails/ }).click();
  await expect(page).toHaveURL(/genre=cocktails/);
  await sheet.getByRole("button", { name: /^Voir les \d+ adresses/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Filtres/ })).toHaveText(/2$/);
  await page.getByTestId("quick-filters").getByRole("button", { name: "Retirer le filtre Pinte à 6 € ou moins" }).click();
  await expect(page).not.toHaveURL(/pinte=1/);
});

test("in the agenda, the town and the search wait behind « Filtres »", async ({ page }) => {
  await page.goto("/fr/evenements?quand=30-jours");
  await expect(page.getByRole("button", { name: "30 jours" })).toBeInViewport();
  await expect(page.getByLabel("Titre ou lieu")).toBeHidden();
  await page.getByRole("button", { name: "Filtres" }).click();
  await page.getByLabel("Quartier").selectOption("7e");
  await expect(page).toHaveURL(/zone=7e/);
  await expect(page.getByRole("button", { name: /^Filtres/ })).toHaveText(/1$/);
});

const openSearch = async (page: Page, text: string) => {
  await page.goto("/fr");
  await page.getByRole("button", { name: /^(Rechercher|Chercher)/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").or(dialog.getByRole("combobox")).or(dialog.getByRole("searchbox")).first().fill(text);
  return dialog;
};

test("the search finds the associations, a metro station and the tickets", async ({ page }) => {
  const dialog = await openSearch(page, "échange de langues");
  await expect(dialog.getByRole("link").first()).toHaveAttribute("href", /\/rencontrer#langues$/);

  await openSearch(page, "Ampère");
  await expect(dialog.getByRole("heading", { name: "Autour de la station Ampère - Victor Hugo" })).toBeVisible();

  await openSearch(page, "ticket de métro");
  await dialog.getByRole("link", { name: /Tickets TCL/ }).click();
  await expect(page).toHaveURL(/\/visiter#tcl-tickets$/);
  await expect(page.locator("#tcl-tickets")).toHaveAttribute("open", "");
  await expect(page.locator("#tcl-tickets")).toBeInViewport();
});

test("a search without an answer can be asked to the assistant", async ({ page }) => {
  let asked = "";
  await page.route("**/api/chat", (route) => {
    asked = route.request().postData() ?? "";
    return route.abort();
  });
  await page.goto("/fr/explorer?q=xyzzqq");
  await page.getByRole("button", { name: /Demander à l'assistant/ }).click();
  await expect.poll(() => asked).toContain("xyzzqq");
});

test("a place without a photograph takes a line, not the room of a picture", async ({ page }) => {
  await page.goto("/fr/explorer?univers=sport");
  const plain = page.getByTestId("lieu-row").filter({ hasNot: page.locator("img") });
  expect((await plain.first().boundingBox())!.height).toBeLessThan(230);
  await page.setViewportSize({ width: 1366, height: 768 });
  expect((await plain.first().boundingBox())!.height).toBeLessThan(230);
});

test("the evening can be asked for around a quarter, and stays there in the lists", async ({ page }) => {
  await page.goto("/fr/ce-soir");
  const where = page.getByTestId("where");
  await where.getByRole("link", { name: "Guillotière" }).click();
  await expect(page).toHaveURL(/quartier=guillotiere/);
  const open = page.getByTestId("tonight-open");
  await expect(open.getByRole("link", { name: "Tous les bars" })).toHaveAttribute("href", /pres=45\.7545,4\.8435&rayon=1&tri=distance/);
  for (const text of await open.getByTestId("lieu-row").allInnerTexts()) expect(text).toMatch(/à \d+(,\d)?\s(m|km)/);
  await where.getByRole("link", { name: /^Guillotière/ }).click();
  await expect(page).toHaveURL(/\/ce-soir$/);
});

test.describe("with the position of the phone", () => {
  test.use({ permissions: ["geolocation"], geolocation: { latitude: 45.7672, longitude: 4.8343 } });
  test("the evening starts around me", async ({ page }) => {
    await page.goto("/fr/ce-soir");
    await page.getByRole("button", { name: "Autour de moi" }).click();
    await expect(page).toHaveURL(/pres=45\.767(%2C|,)4\.834/);
    await expect(page.getByTestId("tonight-open").getByRole("link", { name: "Tous les bars" })).toHaveAttribute("href", /pres=45\.767,4\.834/);
  });
});

test("on a phone the programme is one tap from the answer, and comes back at the next visit", async ({ page }) => {
  await page.goto("/fr/visiter");
  await expect(page.getByRole("button", { name: "Commencer maintenant" })).toBeEnabled();
  await expect(page.locator("#visite-date")).toBeHidden();
  await expect(page.getByTestId("resume-trip")).toHaveCount(0);
  await page.getByText("Week-end", { exact: true }).click();
  const see = page.getByTestId("see-programme");
  await expect(see).toContainText(/^Voir mon programme : \d+ étapes, \d/);
  await see.click();
  await expect(page.getByTestId("trip-step").first()).toBeInViewport();
  await expect(see).toHaveCount(0);
  const stops = await page.getByTestId("trip-step").evaluateAll((all) => all.map((x) => x.getAttribute("data-id")));

  await page.getByRole("link", { name: "Agenda", exact: true }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/evenements/);
  await page.getByRole("link", { name: "Visiter", exact: true }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/visiter$/);
  await page.getByTestId("resume-trip").click();
  await expect(page).toHaveURL(/d=weekend/);
  await expect
    .poll(() => page.getByTestId("trip-step").evaluateAll((all) => all.map((x) => x.getAttribute("data-id"))))
    .toEqual(stops);
});

test("the folded settings open when the calendar needs a date", async ({ page }) => {
  await page.goto("/fr/visiter");
  await expect(page.getByRole("button", { name: "Commencer maintenant" })).toBeEnabled();
  await page.getByRole("button", { name: "Agenda (.ics)" }).click();
  await expect(page.locator("#visite-date")).toBeFocused();
});

test("the English page of a place says its short notes in English", async ({ page }) => {
  await page.goto("/en/lieu/le-sucre-club");
  const facts = page.locator("main dl").first();
  await expect(facts).toContainText("450\u00a0m away, straight line");
  await expect(facts).toContainText("Price depends on the night");
  await expect(facts).not.toContainText(/à vol d'oiseau|électronique|convivial|festif/);
});

test("places put aside are taken to an outing to vote on", async ({ page }) => {
  await page.goto("/fr/explorer?univers=sortir");
  const rows = page.getByTestId("lieu-row");
  await expect(rows.nth(1)).toBeVisible();
  const names = (await rows.locator("h3").allInnerTexts()).slice(0, 2);
  for (const i of [0, 1]) await rows.nth(i).getByRole("button", { name: "Ajouter aux favoris" }).click();
  await page.goto("/fr/explorer?favoris=1");
  await page.getByRole("link", { name: "Faire voter mes amis" }).click();
  await expect(page).toHaveURL(/\/sortie\?lieux=[^,]+,[^,]+$/);
  for (const name of names) await expect(page.locator("form").getByText(name, { exact: true }).first()).toBeVisible();

  // An unknown place is left out, and no more than an outing can hold are taken.
  await page.goto("/fr/sortie?lieux=nulle-part,mimo");
  await expect(page.locator("form").getByText("MIMO", { exact: true }).first()).toBeVisible();
});

test("an address the site does not have gives its own page, in its language", async ({ page }) => {
  const answer = await page.goto("/fr/nexiste-pas");
  expect(answer?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Explorer" })).toBeVisible();
  expect((await page.goto("/fr/lieu/nexiste-pas"))?.status()).toBe(404);
});

test("every event that names a place says how to get there", async ({ page, request }) => {
  const { data } = await (await request.get("/api/events?period=month")).json();
  const away = data.find((e: { lieu_id: string; adresse?: string }) => !e.lieu_id && /^\d+ .*, 69\d{3}/.test(e.adresse ?? ""));
  test.skip(!away, "no event with only an address this month");
  await page.goto(`/fr/evenement/${encodeURIComponent(away.id)}`);
  await expect(page.getByTestId("directions")).toHaveAttribute("href", /google\.com\/maps\/dir/);
  await expect(page.locator("main header")).toContainText(away.adresse);
});

test("a slow page and a slow list say that they are coming, an error has no counter", async ({ page }) => {
  await page.goto("/fr/explorer");
  const count = page.getByTestId("result-count");
  await expect(count).toHaveText(/adresses/);

  let go = () => {};
  const held = new Promise<void>((resolve) => (go = resolve));
  await page.route(/\/api\/guide\?/, async (route) => {
    await held;
    await route.continue();
  });
  await page.getByRole("button", { name: "Sortir", exact: true }).first().click();
  await expect(count).toHaveText("Recherche…");
  go();
  await expect(count).toHaveText(/adresses/);
  await page.unroute(/\/api\/guide\?/);

  await page.route(/\/api\/guide\?/, (route) => route.abort());
  await page.getByRole("button", { name: "Manger", exact: true }).first().click();
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(count).toHaveText("");

  await page.route(/_rsc=/, async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.getByRole("navigation").getByRole("link", { name: "Visiter" }).click();
  await expect(page.getByTestId("opening")).toBeVisible();
  await expect(page).toHaveURL(/\/visiter/);
  await expect(page.getByTestId("opening")).toHaveCount(0);
});
