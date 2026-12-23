import { describe as suite, expect, it } from "vitest";
import { cityOf, describe, drinkPrice, euros, isFeatureList, rating, streetOf } from "./lieu-line";

suite("streetOf", () => {
  it("keeps the street only", () => {
    expect(streetOf("12 rue Royale, 69001 Lyon, France")).toBe("12 rue Royale");
    expect(streetOf("Quai Jean Moulin, 69001 Lyon")).toBe("Quai Jean Moulin");
    expect(streetOf("3 place du Gouvernement, Lyon")).toBe("3 place du Gouvernement");
  });

  it("returns nothing when only the city is known", () => {
    expect(streetOf("Lyon 1er")).toBeNull();
    expect(streetOf("69002 Lyon, France")).toBeNull();
    expect(streetOf("")).toBeNull();
  });
});

suite("cityOf", () => {
  it("names the district or the other city", () => {
    expect(cityOf("2e")).toBe("Lyon 2e");
    expect(cityOf("Villeurbanne")).toBe("Villeurbanne");
    expect(cityOf("Multiples")).toBeNull();
    expect(cityOf(null)).toBeNull();
  });
});

suite("prices and ratings", () => {
  it("follow the language", () => {
    expect(euros(6, "fr")).toBe("6\u00a0€");
    expect(euros(7.5, "fr")).toBe("7,50\u00a0€");
    expect(euros(7.5, "en")).toBe("€7.50");
    expect(rating(4.5, "fr")).toBe("4,5");
    expect(rating(5, "en")).toBe("5.0");
  });

  it("gives the pint first, then the cocktail, then nothing", () => {
    expect(drinkPrice({ fourchette: "€", pinte_moy: 6, cocktail_moy: 9 }, "fr")).toBe("pinte 6\u00a0€");
    expect(drinkPrice({ fourchette: "€", pinte_moy: null, cocktail_moy: 9 }, "en")).toBe("cocktail €9");
    expect(drinkPrice({ fourchette: "€", pinte_moy: null, cocktail_moy: null }, "fr")).toBeNull();
  });
});

suite("describe", () => {
  it("starts every sentence with a capital and drops the remark on the rating", () => {
    expect(describe("décor élégant. créations originales. note parfaite 5/5.")).toBe(
      "Décor élégant. Créations originales."
    );
  });

  it("spots a description that repeats the features", () => {
    expect(isFeatureList({ description: "Pubs. Burgers. Brasseries.", specificites: ["Pubs", "Burgers", "Brasseries"] })).toBe(true);
    expect(isFeatureList({ description: "Installé dans une gare.", specificites: ["speakeasy"] })).toBe(false);
  });
});
