import { readFile } from "fs/promises";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/**
 * Outings by link, from the organiser's browser to a guest's. The server keeps
 * them in memory (SORTIES_STOCKAGE in playwright.config.ts), so these tests
 * never run against the deployed site.
 */
test.skip(Boolean(process.env.E2E_BASE_URL), "creates outings: local server only");

const PHONE = { viewport: { width: 390, height: 844 }, locale: "fr-FR" };
const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

const answers = (page: Page) => page.getByTestId("answer-form");
const who = (page: Page) => page.getByTestId("who");

test("create, answer from another browser, vote, settle, add to the calendar", async ({ browser }) => {
  const host = await (await browser.newContext(PHONE)).newPage();
  await host.goto("/fr/sortie");

  // A place of the guide, a second one typed by hand, two days.
  const search = host.getByRole("combobox");
  await search.fill("monkey club");
  await host.getByRole("option", { name: /Monkey Club/ }).first().click();
  await host.getByLabel(/Proposer un autre lieu/).fill("Chez Karim");
  await host.getByRole("option", { name: /tel quel/ }).click();
  const days = host.locator('[data-field="days"] button');
  await days.nth(2).click();
  await days.nth(3).click();
  await host.getByRole("button", { name: "21 h" }).click();
  await host.getByLabel("Votre prénom ou surnom").fill("Inès");
  await host.getByLabel(/Nom de la sortie/).fill("Dernier verre");
  await host.getByRole("button", { name: "Créer le lien" }).click();

  await expect(host).toHaveURL(/\/fr\/sortie\/[0-9a-z]{12,}$/);
  await expect(host.getByRole("heading", { level: 1 })).toHaveText("Dernier verre");
  const link = await host.getByTestId("share-link").innerText();
  const path = link.slice(link.indexOf("/"));
  const code = path.split("/").pop()!;

  // The guest: no account, no trace of the organiser's key.
  const guest = await (await browser.newContext(PHONE)).newPage();
  const page = await guest.goto(path);
  expect(page!.headers()["x-robots-tag"]).toContain("noindex");
  const key = await host.evaluate(
    (c) => JSON.parse(localStorage.getItem("lyon-night-sorties")!).find((s: { code: string }) => s.code === c).cle as string,
    code
  );
  expect(key.length).toBeGreaterThan(20);
  expect(await page!.text()).not.toContain(key);
  await expect(guest.getByTestId("manage")).toHaveCount(0);
  await expect(guest.getByTestId("decide")).toHaveCount(0);

  // Two gestures: the name, the answer. The votes follow, each saved on its own.
  await answers(guest).getByLabel("Votre prénom ou surnom").fill("Tom");
  await answers(guest).getByRole("button", { name: "Je viens" }).click();
  await expect(answers(guest)).toContainText("C'est noté");
  await answers(guest).getByRole("button", { name: /voix/ }).nth(1).click();
  await answers(guest).getByRole("button", { name: /Chez Karim/ }).click();
  await expect(answers(guest)).toContainText("C'est noté. Vous pouvez");
  await expect(who(guest)).toContainText("Tom");

  // Still known after a reload, on this device; one can change one's mind.
  await guest.reload();
  await expect(answers(guest).getByRole("button", { name: "Je viens" })).toHaveAttribute("aria-pressed", "true");
  await answers(guest).getByRole("button", { name: "Peut-être" }).click();
  await expect(who(guest).getByRole("heading", { name: /peut-être/ })).toBeVisible();

  // The organiser sees the vote and settles.
  await host.reload();
  const decide = host.getByTestId("decide");
  await decide.getByRole("group", { name: "Le jour" }).getByRole("button").first().click();
  await decide.getByRole("button", { name: /Chez Karim/ }).click();
  await expect(host.getByTestId("where")).toHaveText("Chez Karim");

  await guest.reload();
  await expect(guest.getByTestId("where")).toHaveText("Chez Karim");
  const [download] = await Promise.all([
    guest.waitForEvent("download"),
    guest.getByTestId("calendar").getByRole("link", { name: "Apple, autres" }).click(),
  ]);
  const ics = await readFile(await download.path(), "utf8");
  expect(ics).toContain("SUMMARY:Dernier verre");
  expect(ics).toContain("LOCATION:Chez Karim");
  expect(ics).toMatch(/DTSTART;TZID=Europe\/Paris:\d{8}T210000/);
  await expect(guest.getByTestId("calendar").getByRole("link", { name: /S'abonner \(Apple/ })).toHaveAttribute("href", /^webcal:/);

  // They talk on the same page; the other side reads without reloading.
  const talk = (page: Page) => page.getByTestId("discussion");
  await talk(guest).getByLabel("Votre message").fill("Je passe te prendre à 20 h 30");
  await talk(guest).getByRole("button", { name: "Envoyer" }).click();
  await expect(talk(guest).getByRole("listitem")).toContainText("Je passe te prendre");
  await expect(talk(host).getByRole("listitem")).toContainText("Tom", { timeout: 15_000 });
  await talk(host).getByRole("button", { name: "Supprimer le message de Tom" }).click();
  await expect(talk(host)).toContainText("Personne n'a encore écrit");

  // Both find it again in "Mes sorties".
  await guest.goto("/fr/mes-sorties");
  await expect(guest.getByRole("link", { name: "Dernier verre" })).toBeVisible();
});

test("the management link works on another device, and leaves the address", async ({ browser, request }) => {
  const created = await request.post("/api/sorties", {
    data: { titre: "Pétanque", prenom: "Ana", heure: "18:00", dates: [day(5)], lieux: [], mot: "" },
  });
  const { code, cle } = (await created.json()).data;
  const page = await (await browser.newContext(PHONE)).newPage();

  await page.goto(`/fr/sortie/${code}#gestion=${"x".repeat(32)}`);
  await expect(page.getByText("Ce lien de gestion n'est pas valable")).toBeVisible();
  await expect(page.getByTestId("manage")).toHaveCount(0);

  await page.goto("/fr/mes-sorties");
  await page.goto(`/sortie/${code}#gestion=${cle}`);
  await expect(page.getByTestId("manage")).toBeVisible();
  expect(page.url()).not.toContain(cle);

  await page.getByRole("button", { name: "Modifier" }).click();
  await page.getByLabel("Nom de la sortie").fill("Pétanque et pique-nique");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pétanque et pique-nique");

  await page.getByRole("button", { name: "Clore les réponses" }).click();
  await expect(page.getByRole("heading", { name: "Les réponses sont closes" })).toBeVisible();
  const late = await request.post(`/api/sorties/${code}/reponses`, { data: { prenom: "Leo", reponse: "oui" } });
  expect(late.ok()).toBe(false);

  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  await page.getByRole("button", { name: "Supprimer pour tout le monde" }).click();
  await expect(page).toHaveURL(/mes-sorties$/);
  expect((await request.get(`/fr/sortie/${code}`)).status()).toBe(404);
});

test("nobody changes someone else's answer", async ({ request }) => {
  const { code } = (
    await (
      await request.post("/api/sorties", {
        data: { titre: "Quiz", prenom: "Ana", heure: null, dates: [day(3)], lieux: [], mot: "" },
      })
    ).json()
  ).data;
  const join = async (prenom: string) =>
    (await (await request.post(`/api/sorties/${code}/reponses`, { data: { prenom, reponse: "oui" } })).json()).data.participant;
  const [tom, lea] = [await join("Tom"), await join("Léa")];

  const forged = await request.patch(`/api/sorties/${code}/reponses/${lea.id}`, {
    headers: { authorization: `Bearer ${tom.cle}` },
    data: { reponse: "non" },
  });
  expect(forged.status()).toBe(403);
  const read = await request.get(`/api/sorties/${code}`);
  expect(read.headers()["cache-control"]).toContain("no-store");
  const body = await read.text();
  for (const secret of [tom.cle, lea.cle]) expect(body).not.toContain(secret);
  expect(JSON.parse(body).data.participants.find((p: { id: string }) => p.id === lea.id).reponse).toBe("oui");
});

test("an event has its page, its preview image, its calendar file and its outing", async ({ page, request }) => {
  await page.goto("/fr/evenements");
  const line = page.locator('a[href*="/evenement/"]').first();
  const title = await line.innerText();
  await line.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);

  // Read as a messaging app does, from the address: after a click, tags of the page before may linger in the browser.
  const html = await (await request.get(new URL(page.url()).pathname)).text();
  const images = [...html.matchAll(/<meta property="og:image" content="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
  expect(images).toHaveLength(1);
  const picture = await request.get(new URL(images[0]).pathname + new URL(images[0]).search);
  expect(picture.headers()["content-type"]).toBe("image/png");

  await page.getByRole("button", { name: "Ajouter à mon agenda" }).first().click();
  const file = await page.getByTestId("calendar-menu").first().getByRole("link", { name: "Apple, autres" }).getAttribute("href");
  const ics = await request.get(file!);
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  expect(await ics.text()).toContain("BEGIN:VEVENT");

  await page.getByRole("link", { name: "Y aller à plusieurs" }).click();
  await expect(page).toHaveURL(/\/fr\/sortie\?evenement=/);
  await expect(page.locator('[data-field="what"]')).toContainText(title);
});

test("house party: who brings what, a scanned receipt, the cost shared", async ({ browser }) => {
  const host = await (await browser.newContext(PHONE)).newPage();
  await host.goto("/fr/sortie");
  await host.getByRole("button", { name: "Entre nous" }).click();
  await host.getByRole("button", { name: "Soirée à la maison" }).click();
  await host.getByLabel(/^Où/).fill("Chez Inès");
  await host.locator('[data-field="days"] button').nth(2).click();
  await host.getByLabel("Votre prénom ou surnom").fill("Inès");
  await host.getByRole("button", { name: "Créer le lien" }).click();
  await expect(host.getByRole("heading", { level: 1 })).toHaveText("Soirée à la maison");
  await expect(host.getByTestId("where")).toHaveText("Chez Inès");

  const bring = (page: Page) => page.getByTestId("bring");
  await bring(host).getByRole("button", { name: "Glaçons" }).click();
  await expect(bring(host).getByRole("listitem")).toHaveCount(1);
  await bring(host).getByLabel("Quelque chose à apporter").fill("Tarte aux pralines");
  await bring(host).getByRole("button", { name: "Je l'apporte" }).click();
  await expect(bring(host)).toContainText("Il manque quelqu'un pour 1 chose");

  const guest = await (await browser.newContext(PHONE)).newPage();
  await guest.goto(new URL(host.url()).pathname);
  await expect(guest.getByTestId("expenses").getByRole("button")).toHaveCount(0);
  await answers(guest).getByLabel("Votre prénom ou surnom").fill("Tom");
  await answers(guest).getByRole("button", { name: "Je viens" }).click();
  await bring(guest).getByRole("button", { name: "Je m'en charge : Glaçons" }).click();
  await expect(bring(guest)).toContainText("Tout est pris");

  // The model is not called here: its answer is given.
  await guest.route("**/ticket?*", async (route) => {
    expect(route.request().headers()["content-type"]).toBe("image/jpeg");
    await route.fulfill({
      json: { success: true, data: { magasin: "Halles", centimes: 3000, articles: [{ nom: "Vin", centimes: 1800 }, { nom: "Shampoing", centimes: 400 }, { nom: "Pain", centimes: 800 }] } },
    });
  });
  const spend = (page: Page) => page.getByTestId("expenses");
  await spend(guest).locator("input[type=file]").setInputFiles("public/icons/icon-192.png");
  await expect(spend(guest).getByLabel("Montant (€)")).toHaveValue("30,00");
  await spend(guest).getByRole("button", { name: "Retirer Shampoing" }).click();
  await expect(spend(guest).getByLabel("Montant (€)")).toHaveValue("26,00");
  await spend(guest).getByRole("button", { name: "Partager" }).click();
  await expect(spend(guest).getByTestId("refunds")).toContainText(/Inès → Vous\s?: 13,00/);

  await host.reload();
  await expect(spend(host).getByTestId("refunds")).toContainText(/Vous → Tom\s?: 13,00/);

  // Paid back, said by the one who received it; a late answer then moves nothing.
  await spend(guest).getByRole("button", { name: "Remboursé" }).click();
  await expect(spend(guest)).toContainText("Tout est réglé");
  await answers(guest).getByRole("button", { name: "Pas cette fois" }).click();
  await expect(spend(guest).getByTestId("split-notice")).toContainText("Tom ne vient plus");
  await expect(spend(guest).getByTestId("share")).toContainText("Chacun, à 2");
  await host.reload();
  await expect(spend(host)).toContainText("Tout est réglé");
  expect(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("the preview of a link never says where someone lives", async ({ request }) => {
  const home = "Chez Inès, 12 rue Mercière, code 4B12";
  const create = async (over: object) => {
    const data = { titre: "Soirée à la maison", prenom: "Inès", heure: "20:00", dates: [day(3)], lieux: [{ nom: home }], ...over };
    return (await (await request.post("/api/sorties", { data })).json()).data.code as string;
  };
  for (const over of [{ formule: "maison" }, { titre: home }, { titre: `Fête ${home}`, formule: "maison" }]) {
    for (const lang of ["fr", "en"]) {
      const html = await (await request.get(`/${lang}/sortie/${await create(over)}`)).text();
      const head = [...html.matchAll(/<title>.*?<\/title>|<meta [^>]*>/g)].join("\n");
      expect(head).toContain(lang === "fr" ? "adresse sur la page" : "address on the page");
      expect(head).not.toMatch(/Mercière|4B12/);
    }
  }
});

test("a shared link always comes with a picture", async ({ request }) => {
  for (const path of ["/fr/sortie", "/en/sortie", "/fr/lieu/soda-bar", "/fr/lieu/le-sucre"]) {
    const html = await (await request.get(path)).text();
    const image = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    expect(image, path).toBeTruthy();
    expect((await request.get(new URL(image!).pathname)).headers()["content-type"], path).toMatch(/^image\//);
  }
});

/** An outing made without the page, for the tests of what comes after. */
async function outing(request: APIRequestContext, over: object = {}) {
  const data = { titre: "Pique-nique", prenom: "Inès", heure: "20:00", dates: [day(3), day(4)], lieux: [], formule: "pique-nique", ...over };
  const { code, cle } = (await (await request.post("/api/sorties", { data })).json()).data as { code: string; cle: string };
  const join = async (prenom: string, dates: string[] = []) => {
    const res = await request.post(`/api/sorties/${code}/reponses`, { data: { prenom, reponse: "oui", dates } });
    return (await res.json()).data.participant as { id: string; cle: string };
  };
  return { code, cle, join };
}

test("the day is settled: whoever had not picked it is asked again, and the message says the decision", async ({ browser, request }) => {
  const { code, cle, join } = await outing(request);
  await join("Tom", [day(3), day(4)]);
  const zoe = await join("Zoé", [day(4)]);
  const host = await (await browser.newContext(PHONE)).newPage();
  await host.goto(`/fr/sortie/${code}#moi=${cle}`);
  await host.getByTestId("decide").getByRole("button").last().click();
  await host.getByTestId("decide").getByRole("button", { pressed: true }).click();
  await host.getByTestId("decide").getByRole("button").filter({ hasText: "2 voix" }).click();
  await expect(who(host).getByTestId("coming")).toContainText("Tom");
  await expect(who(host).getByTestId("to_confirm")).toContainText("Zoé");
  await expect(host.getByTestId("share-message")).toContainText(/^C'est décidé : Pique-nique, .* à 20\sh\.$/);
  const link = await host.getByTestId("tell").getByRole("link").getAttribute("href");
  expect(decodeURIComponent(link!)).toContain("C'est décidé");

  const guest = await (await browser.newContext(PHONE)).newPage();
  await guest.goto(`/fr/sortie/${code}#moi=${zoe.cle}`);
  await expect(guest.getByTestId("reconfirm")).toBeVisible();
  expect(guest.url()).not.toContain(zoe.cle);
  await answers(guest).getByRole("button", { name: "Je viens quand même" }).click();
  await expect(who(guest).getByTestId("coming")).toContainText("Zoé");
});

test("another device: the name is not enough, the personal link is", async ({ browser, request }) => {
  const { code, cle } = await outing(request);
  const context = await browser.newContext({ ...PHONE, permissions: ["clipboard-read", "clipboard-write"] });
  const first = await context.newPage();
  const reply = async (page: Page) => {
    await page.goto(`/fr/sortie/${code}`);
    await answers(page).getByLabel("Votre prénom ou surnom").fill("Tom");
    await answers(page).getByRole("button", { name: "Je viens" }).click();
  };
  await reply(first);
  await first.getByTestId("my-link").click();
  await expect(first.getByTestId("my-link")).toContainText("Copié");
  const link = await first.evaluate(() => navigator.clipboard.readText());

  const second = await (await browser.newContext(PHONE)).newPage();
  await reply(second);
  await expect(answers(second)).toContainText("C'est vous, depuis un autre appareil ?");
  // Pasted in the page already open.
  await second.goto(link);
  await expect(answers(second).getByRole("button", { name: "Je viens" })).toHaveAttribute("aria-pressed", "true");
  await expect(who(second)).toContainText("Tom (vous)");

  // Lost: the organiser makes another one, and the count stays the same.
  const host = await (await browser.newContext({ ...PHONE, permissions: ["clipboard-read", "clipboard-write"] })).newPage();
  await host.goto(`/fr/sortie/${code}#moi=${cle}`);
  await host.getByText("Quelqu'un a changé d'appareil").click();
  await host.getByTestId("host-tools").getByRole("button", { name: "Tom" }).click();
  await host.getByTestId("new-link").click();
  await expect(host.getByTestId("new-link")).toContainText("Copié");
  const third = await (await browser.newContext(PHONE)).newPage();
  await third.goto(await host.evaluate(() => navigator.clipboard.readText()));
  await expect(who(third)).toContainText("Tom (vous)");
  await expect(who(third).getByRole("listitem")).toHaveCount(2);
  await third.goto(link.replace(/moi=.*/, `moi=${"x".repeat(32)}`));
  await expect(third.getByText("Ce lien personnel ne marche plus")).toBeVisible();
});

test("a co-organiser answers and writes under their own name", async ({ browser, request }) => {
  const { code, cle } = await outing(request);
  const page = await (await browser.newContext(PHONE)).newPage();
  await page.goto(`/fr/sortie/${code}#gestion=${cle}`);
  await expect(page.getByTestId("manage")).toBeVisible();
  await expect(who(page)).not.toContainText("(vous)");
  await answers(page).getByLabel("Votre prénom ou surnom").fill("Léa");
  await answers(page).getByRole("button", { name: "Je viens" }).click();
  await expect(who(page)).toContainText("Léa (vous)");
  await expect(page.getByTestId("manage")).toBeVisible();
});

test("a picnic: a park of the guide, no hour by default, directions, and links in the discussion", async ({ page }) => {
  await page.goto("/fr/sortie");
  await page.getByRole("button", { name: "Entre nous" }).click();
  await page.getByRole("button", { name: "Pique-nique" }).click();
  await expect(page.getByRole("button", { name: "À préciser" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("combobox").fill("parc blandan");
  await page.getByRole("option").first().click();
  await page.locator('[data-field="days"] button').nth(2).click();
  await page.getByLabel("Votre prénom ou surnom").fill("Inès");
  await page.getByRole("button", { name: "Créer le lien" }).click();
  await expect(page.getByRole("link", { name: /^Itinéraire vers/ })).toHaveAttribute("href", /google\.com\/maps\/dir/);

  const talk = page.getByTestId("discussion");
  await talk.getByLabel("Votre message").fill("La liste : https://open.spotify.com/playlist/abc.");
  await talk.getByRole("button", { name: "Envoyer" }).click();
  await expect(talk.getByRole("link")).toHaveText("open.spotify.com/playlist/abc");
  await expect(talk.getByRole("link")).toHaveAttribute("rel", /noopener/);
  await talk.getByLabel("Votre message").fill("https://mal.test/x");
  await talk.getByRole("button", { name: "Envoyer" }).click();
  await expect(talk.getByRole("alert")).toContainText("Ce lien n'est pas accepté");
});

test("a dinner out has its expenses too, folded until someone pays", async ({ browser, request }) => {
  const { code, cle, join } = await outing(request, { titre: "Resto", formule: null, lieux: [{ nom: "Chez Karim, 12 rue de la Part-Dieu" }] });
  await join("Tom");
  const host = await (await browser.newContext(PHONE)).newPage();
  await host.goto(`/en/sortie/${code}#moi=${cle}`);
  await expect(host.getByRole("link", { name: /^Directions to Chez Karim/ })).toBeVisible();
  const spend = host.getByTestId("expenses");
  await expect(spend.getByRole("heading")).toHaveCount(0);
  await spend.getByRole("button", { name: "Share an expense" }).click();
  await spend.getByRole("button", { name: "Type an amount" }).click();
  await spend.getByLabel("Amount (€)").fill("50");
  await spend.getByRole("button", { name: "Share it" }).click();
  await expect(spend.getByTestId("refunds")).toContainText(/Tom → You: €25.00/);
});
