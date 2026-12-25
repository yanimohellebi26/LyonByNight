import { describe, expect, it } from "vitest";
import { destination } from "./itineraire";

const typed = (nom: string, adresse: string | null = null) => ({ id: "x-1", slug: null, nom, adresse });

describe("directions", () => {
  it("lead to a place of the guide, a park or a street typed by hand", () => {
    expect(destination({ id: "l1", slug: "le-sucre", nom: "Le Sucre", adresse: "50 quai Rambaud" }, null)).toBe("Le Sucre, 50 quai Rambaud");
    expect(destination(typed("Parc de la Tête d'Or"), "pique-nique")).toBe("Parc de la Tête d'Or, Lyon");
    expect(destination(typed("Chez Karim", "12 rue de la Part-Dieu"), null)).toBe("Chez Karim, 12 rue de la Part-Dieu, Lyon");
    expect(destination(typed("3 cours Émile-Zola, Villeurbanne"), "maison")).toBe("3 cours Émile-Zola, Villeurbanne");
  });

  it("never carry the door code or the floor of a home", () => {
    for (const line of [
      "Chez Inès, 12 rue Mercière, code 4B12",
      "Chez Inès, 12 rue Mercière code 4B12",
      "Chez Inès, 12 rue Mercière, 2e étage, interphone Martin",
      "12 rue Mercière (bât. C, digicode 1789A)",
      "Inès's place, 12 rue Mercière, 2nd floor",
      "12 rue Mercière 3ème étage gauche",
    ]) {
      expect(destination(typed(line), "maison"), line).toBe("12 rue Mercière, Lyon");
    }
  });

  it("are not given when there is no address", () => {
    for (const line of ["Chez Inès", "Chez Inès, 2e étage", "Inès's place, 2nd floor", "code 4B12"]) {
      expect(destination(typed(line), "maison"), line).toBeNull();
    }
  });
});
