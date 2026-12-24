import { describe, expect, it } from "vitest";
import { clock, euros, placeLine, streetOf, weekday } from "./line";

describe("the words of a line", () => {
  it("keeps the street and the city, without inventing either", () => {
    expect(streetOf("12 rue Mercière, 69002 Lyon")).toBe("12 rue Mercière");
    expect(streetOf("51 Avenue Félix Faure, Lyon")).toBe("51 Avenue Félix Faure");
    expect(streetOf("Lyon 2e")).toBeNull();
    expect(placeLine({ adresse: "12 rue Mercière, 69002 Lyon", arrondissement: "2e", commune: "Lyon" })).toBe(
      "12 rue Mercière, Lyon 2e"
    );
    expect(placeLine({ adresse: "3 rue Racine, 69100 Lyon", arrondissement: null, commune: "Villeurbanne" })).toBe(
      "3 rue Racine, Villeurbanne"
    );
    expect(placeLine({ adresse: null, arrondissement: null, commune: null })).toBe("");
  });

  it("writes hours, days and prices as each language does", () => {
    expect([1560, 1440, 1170].map((m) => clock(m, "fr"))).toEqual(["2\u00a0h", "minuit", "19\u00a0h\u00a030"]);
    expect([1560, 1440, 1170].map((m) => clock(m, "en"))).toEqual(["02:00", "00:00", "19:30"]);
    expect([weekday(0, "fr"), weekday(6, "en")]).toEqual(["lundi", "Sunday"]);
    expect([euros(6, "fr"), euros(7.5, "fr"), euros(7.5, "en")]).toEqual(["6\u00a0€", "7,50\u00a0€", "€7.50"]);
  });
});
