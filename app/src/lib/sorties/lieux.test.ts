import { describe, expect, it } from "vitest";
import { GENRES } from "./genres";
import { placeOfEvent, resolveLieu, searchPlaces } from "./lieux";
import adresses from "../../../../data/adresses.json";
import lieux from "../../../../data/lieux.json";

describe("place search", () => {
  it("finds a bar by its name, without accents or capitals", async () => {
    expect((await searchPlaces("monkey"))[0]).toMatchObject({ nom: "The Monkey Club", genre: "club" });
  });

  it("finds museums and parks as well as bars", async () => {
    expect((await searchPlaces("musee confluences"))[0].nom).toMatch(/Confluences/);
    expect((await searchPlaces("parc tête d'or"))[0].nom).toMatch(/Tête d'Or/i);
  });

  it("asks for two letters and stays short", async () => {
    expect(await searchPlaces("a")).toEqual([]);
    expect((await searchPlaces("bar")).length).toBeLessThanOrEqual(7);
  });

  it("names every kind of place in both languages", () => {
    const kinds = new Set([...lieux.flatMap((l) => l.genres), ...adresses.map((a) => a.genre)]);
    expect([...kinds].filter((k) => !GENRES[k])).toEqual([]);
  });
});

describe("place of an event", () => {
  const at = (lieu_nom: string) => placeOfEvent({ id: "e1", lieu_id: "", lieu_nom });

  it("recognises a place of the guide", async () => {
    expect((await at("Musée des Confluences, Lyon 2e"))?.coordonnees).toBeTruthy();
  });

  it("keeps the name alone when it does not know the place, and nothing for the city", async () => {
    expect(await at("Salle inconnue au bataillon")).toEqual({
      id: "ev:e1",
      nom: "Salle inconnue au bataillon",
      adresse: null,
      coordonnees: null,
      slug: null,
    });
    expect(await at("Lyon")).toBeNull();
  });

  it("is found again by its slug", async () => {
    expect(await resolveLieu({ ref: "the-monkey-club" })).toMatchObject({ id: "l3-4" });
    expect(await resolveLieu({ ref: "inconnu" })).toBeNull();
  });
});
