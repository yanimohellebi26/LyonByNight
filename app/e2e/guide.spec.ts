import { test, expect, type APIRequestContext } from "@playwright/test";

/** The guide by day and by night: filters in the address, honest counts, one kind of page for every place. */
test.use({ locale: "fr-FR" });

/** Real figures come from the API: the data grows, the tests must not name a number. */
async function total(request: APIRequestContext, query: string) {
  const { meta } = await (await request.get(`/api/guide?limit=1&${query}`)).json();
  return meta as { total: number; inconnus: { total: number } };
}
const adresses = (count: number) => new RegExp(`^${count.toLocaleString("fr-FR")} adresses?`);

test("the parts of the guide, then their kinds, then the filters, all in the address", async ({ page, request }) => {
  await page.goto("/fr/explorer");
  const count = page.getByTestId("result-count");
  await expect(count).toHaveText(adresses((await total(request, "")).total));

  const filters = page.getByTestId("guide-filters");
  await filters.getByRole("button", { name: /^Culture/ }).click();
  await expect(page).toHaveURL(/univers=culture/);
  await filters.getByRole("button", { name: /^Musée/ }).click();
  await expect(page).toHaveURL(/genre=musee/);
  await expect(count).toHaveText(adresses((await total(request, "univers=culture&genre=musee")).total));

  // The address alone gives the same list back.
  await page.reload();
  await expect(count).toHaveText(adresses((await total(request, "univers=culture&genre=musee")).total));
});

test("a filter says how many places lack the information, and can show them", async ({ page, request }) => {
  const { total: known, inconnus } = await total(request, "univers=sortir&terrasse=1");
  expect(inconnus.total).toBeGreaterThan(0);
  await page.goto("/fr/explorer?univers=sortir&terrasse=1");
  const note = page.getByTestId("unknown-note");
  await expect(note).toContainText(`${inconnus.total} autres adresses`);
  await note.getByRole("button", { name: "Les afficher aussi" }).click();
  await expect(page.getByTestId("result-count")).toHaveText(adresses(known + inconnus.total));
});

test("an empty list offers a way out", async ({ page }) => {
  await page.goto("/fr/explorer?univers=sortir&q=xyzzyx");
  await page.getByTestId("empty-results").getByRole("button").first().click();
  await expect(page.getByTestId("lieu-row").first()).toBeVisible();
});

test("the list only downloads a page of light records", async ({ request }) => {
  const list = await (await request.get("/api/guide")).body();
  const points = await (await request.get("/api/guide/points")).body();
  expect(list.length).toBeLessThan(60_000);
  expect(points.length).toBeLessThan(500_000);
});

test("a place of the evening and one of the day have the same page, without a rating", async ({ page, request }) => {
  for (const query of ["univers=sortir&cite=1", "visite=1"]) {
    const { data } = await (await request.get(`/api/guide?limit=1&${query}`)).json();
    await page.goto(`/fr/lieu/${data[0].slug}`);
    await expect(page.locator("h1")).toHaveText(data[0].nom);
    await expect(page.getByRole("link", { name: /Voir les avis sur Google Maps/ }).first()).toHaveAttribute(
      "href",
      /google\.[a-z.]+\/maps/,
    );
    await expect(page.getByRole("link", { name: "Signaler une erreur" })).toHaveAttribute("href", /issues\/new\?/);
    await expect(page.getByTestId("google-rating")).toHaveCount(0);
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.join()).not.toMatch(/aggregateRating|priceRange/);
  }
});

test("places picked on the map leave for a route", async ({ page }) => {
  await page.route(/tiles\.openfreemap\.org/, (route) => route.abort());
  await page.goto("/fr/carte?visite=1");
  const rows = page.getByTestId("map-row");
  await expect(rows.first()).toBeVisible();
  const { data } = await (await page.request.get("/api/guide?limit=2&visite=1")).json();
  const slugs = data.map((l: { slug: string }) => l.slug);
  await page.goto(`/fr/carte?visite=1&choix=${slugs.join(",")}`);
  await expect(page.locator(`a[href$="/visiter?lieux=${slugs.join(",")}"]`)).toBeVisible();
});

test("the sources of the data are credited on every page", async ({ page }) => {
  await page.goto("/fr");
  const credits = page.getByTestId("data-credits");
  await expect(credits).toContainText("© les contributeurs d'OpenStreetMap (ODbL)");
  await expect(credits).toContainText("ONLYLYON Tourisme et Congrès, Licence Ouverte 2.0");
  await page.goto("/fr/mentions-legales");
  await expect(page.getByTestId("data-sources").getByRole("listitem")).toHaveCount(3);
});
