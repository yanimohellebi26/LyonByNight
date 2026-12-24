import { readFile } from "fs/promises";
import { expect, test, type Page } from "@playwright/test";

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

  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  const picture = await request.get(new URL(image!).pathname + new URL(image!).search);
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
