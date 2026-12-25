import { describe, expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import type { Lieu } from "@/types/guide";
import { finder } from "./find";
import { quarterOf } from "@/lib/map/quarters";

const guide = getGuide();
const search = (query: string) => {
  const { score, corrected } = finder(guide, query);
  const lieux = guide
    .map((lieu) => ({ lieu, s: score(lieu) }))
    .filter(({ s }) => s > 0)
    .sort((a, b) => b.s - a.s)
    .map(({ lieu }) => lieu);
  return { lieux, corrected };
};
const has = (genre: string) => (l: Lieu) => l.genres.includes(genre);

describe("search of the guide, as people type", () => {
  it.each(["boîte de nuit", "boîtes de nuit", "nightclub", "discothèque", "night clubs"])("%s finds the clubs", (q) => {
    const { lieux } = search(q);
    const clubs = guide.filter(has("club"));
    expect(clubs.every((c) => lieux.includes(c))).toBe(true);
    expect(lieux.length).toBeLessThan(clubs.length + 5);
  });

  it.each([
    "bar pas cher",
    "cheap bar",
    "bar gay",
    "vegan",
    "végan",
    "happy hour",
    "jeux de société",
    "board games",
    "bar ouvert dimanche",
    "restaurant pas cher",
    "craft beer",
    "café pour travailler",
    "wifi",
    "musée gratuit",
    "free museum",
    "erasmus",
    "shisha",
  ])("%s finds something", (q) => {
    expect(search(q).lieux.length).toBeGreaterThan(0);
  });

  it("holds to what was asked: price, day, quarter", () => {
    for (const { prix } of search("bar pas cher").lieux.filter((l) => l.univers === "sortir")) {
      expect((prix.pinte ?? 99) <= 6 || (prix.cocktail ?? 99) <= 8).toBe(true);
    }
    expect(search("bar ouvert dimanche").lieux.every((l) => l.ouvertures !== null)).toBe(true);
    const old = search("bar vieux lyon").lieux;
    expect(old.length).toBeGreaterThan(5);
    expect(old.filter((l) => quarterOf(l.coordonnees).id === "vieux-lyon").length / old.length).toBeGreaterThan(0.8);
  });

  it("does not take a name for a kind of place", () => {
    // "Pampa Restaurant & Bar" and "Bartholomé" are restaurants.
    for (const q of ["bar pas cher", "cheap bar", "bar"]) {
      expect(search(q).lieux.filter((l) => !has("bar")(l) && !has("pub")(l)).map((l) => l.nom), q).toEqual([]);
    }
    // Typed as it is written, the name still wins; and a theatre may be filed under "salle".
    const table = guide.find((l) => l.nom === "Pampa Restaurant & Bar");
    if (table) expect(search("Pampa Restaurant & Bar").lieux[0]).toBe(table);
    expect(search("théâtre").lieux.some((l) => !has("theatre")(l))).toBe(true);
  });

  it.each(["boire un verre", "have a drink"])("%s means a bar, not a word of a description", (q) => {
    const { lieux } = search(q);
    expect(lieux.length).toBeGreaterThan(100);
    expect(lieux.filter((l) => !has("bar")(l) && !has("pub")(l)).map((l) => l.nom)).toEqual([]);
  });

  it("reads a typing mistake, and says so", () => {
    expect(search("cocktial").corrected).toBe("cocktail");
    expect(search("ninkassi").lieux[0].nom).toMatch(/Ninkasi/);
    expect(search("transborder").lieux[0].nom).toBe("Le Transbordeur");
    expect(search("discoteque").lieux.some(has("club"))).toBe(true);
  });

  it("keeps a name first, and corrects nothing when the words are known", () => {
    for (const nom of ["Le Sucre", "The Monkey Club", "Le Fantôme de l'Opéra", "Musée des Confluences"]) {
      const { lieux, corrected } = search(nom);
      expect(lieux[0].nom).toBe(nom);
      expect(corrected).toBeNull();
    }
    expect(search("xyzzqq").lieux).toEqual([]);
  });

  it("reads no more than a sensible length", () => {
    const start = performance.now();
    search("a ".repeat(5000));
    expect(performance.now() - start).toBeLessThan(500);
  });
});
