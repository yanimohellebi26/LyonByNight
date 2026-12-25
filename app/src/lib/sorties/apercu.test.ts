import { describe, expect, it } from "vitest";
import { hasAddress, publicTitle } from "./apercu";
import type { SortieLieu } from "./types";

const typed = (nom: string): SortieLieu => ({ id: "x-1", nom, adresse: null, coordonnees: null, slug: null });
const venue: SortieLieu = { ...typed("Le Sucre"), id: "l1", slug: "le-sucre" };
const home = "Chez Inès, 12 rue Mercière, code 4B12";

describe("what leaves the page with its link", () => {
  it("never holds an address or a door code, even in the name of the outing", () => {
    for (const titre of [home, `Soirée ${home}`, "Soirée 3 bis, rue Paul Bert", "Apéro, code 4B12", "Apéro digicode : 1789A"]) {
      expect(publicTitle({ titre, lieux: [] }), titre).toBeNull();
      expect(publicTitle({ titre, lieux: [typed(home)] }), titre).toBeNull();
    }
    expect(publicTitle({ titre: "Résidence Allix", lieux: [typed("Résidence Allix")] })).toBeNull();
    expect(publicTitle({ titre: "Fête résidence Allix, bât. C", lieux: [typed("Résidence Allix, bât. C")] })).toBeNull();
  });

  it("keeps the ordinary names", () => {
    for (const titre of ["Pique-nique", "Verre chez Karim", "Dress code : noir", "Soirée années 2000", "Les 30 ans de Léa", "Quiz à 20 h place Sathonay"]) {
      expect(publicTitle({ titre, lieux: [typed("Chez Karim")] }), titre).toBe(titre);
      expect(hasAddress(titre), titre).toBe(false);
    }
    expect(publicTitle({ titre: "Le Sucre", lieux: [venue] })).toBe("Le Sucre");
  });
});
