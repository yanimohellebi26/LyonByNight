import { describe, expect, it } from "vitest";
import { visible } from "./visible";

const fiche = {
  site_web: "https://www.bar-perdu.fr/",
  sources: [
    { nom: "bar-perdu.fr", url: "https://bar-perdu.fr/horaires", date: null },
    { nom: "OpenStreetMap", url: "https://www.openstreetmap.org/node/1", date: null },
  ],
  visite: { sources: ["http://bar-perdu.fr/tarifs", "https://lyon.fr/bar"] },
  horaires_a_verifier: false,
};

describe("what a record shows", () => {
  it("hides a lost link everywhere the record names it, and leaves a good one", () => {
    expect(visible(fiche)).toBe(fiche);
    const montre = visible({ ...fiche, site_masque: "ailleurs" });
    expect(montre.site_web).toBeNull();
    expect(montre.sources.map((s) => s.nom)).toEqual(["OpenStreetMap"]);
    expect(montre.visite.sources).toEqual(["https://lyon.fr/bar"]);
  });

  it("puts in doubt the hours that the place's own site contradicts", () => {
    expect(visible({ ...fiche, horaires_site: { url: fiche.site_web, lu_le: "2026-12-25" } }).horaires_a_verifier).toBe(true);
  });
});
