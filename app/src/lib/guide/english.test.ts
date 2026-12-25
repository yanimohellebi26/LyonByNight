import { describe, expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import { english } from "./english";

describe("the short texts of the records, in English", () => {
  it("all have a translation", () => {
    const texts = getGuide().flatMap(({ musique, ambiance, visite: v }) => [
      ...musique,
      ...ambiance,
      ...[v?.note_tarif, v?.fermetures, v?.saison, v?.transport].flatMap((x) => x ?? []),
    ]);
    expect([...new Set(texts)].filter((x) => english(x) === null)).toEqual([]);
    // Nothing French is left in those that follow a pattern.
    for (const x of new Set(texts))
      expect(english(x), x).not.toMatch(/\b(métro|funiculaire|depuis|arrêt|à vol d'oiseau|gratuite?s?|lundi|dimanche)\b/);
  });

  it("keeps the numbers of a transport note", () => {
    expect(english("tram T1/T4 Université Lyon 1 (à 550 m à vol d'oiseau) ; bus C1, C2, arrêt Cité Internationale")).toBe(
      "tram T1/T4 Université Lyon 1 (550\u00a0m away, straight line); bus C1, C2, stop Cité Internationale",
    );
  });

  it("does not guess", () => {
    expect(english("ouvert un jour sur deux")).toBeNull();
  });
});
