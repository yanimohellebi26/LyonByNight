import { describe, expect, it } from "vitest";
import type { Evenement } from "@/types";
import { addressOfEvent, alsoThatDay, directionsToEvent } from "./lieu";

const event = (over: Partial<Evenement>): Evenement => ({
  id: "x", lieu_id: "", titre: "Concert", description: "", date: "2026-12-26", heure_debut: "20:00", type: "concert", ...over,
});
const to = (url: string | null) => url && new URL(url).searchParams.get("destination");

describe("the way to an event", () => {
  it("goes to the name and the address the source gives", () => {
    expect(to(directionsToEvent(event({ lieu_nom: "UFR STAPS, campus de la Doua", adresse: "69100 Villeurbanne" }), null))).toBe(
      "UFR STAPS, campus de la Doua, 69100 Villeurbanne",
    );
    expect(to(directionsToEvent(event({ lieu_nom: "Kommet" }), null))).toBe("Kommet, Lyon");
    expect(to(directionsToEvent(event({ lieu_nom: "Lyon", adresse: "8 rue René Leynaud, 69001 Lyon" }), null))).toBe(
      "8 rue René Leynaud, 69001 Lyon",
    );
  });

  it("goes to a place of the guide by its street, else by its position", () => {
    const place = { id: "a", nom: "Le Sucre", slug: "le-sucre", coordonnees: { lat: 45.7, lng: 4.8 } };
    expect(to(directionsToEvent(event({}), { ...place, adresse: "50 quai Rambaud, Lyon 2e" }))).toBe("Le Sucre, 50 quai Rambaud, Lyon 2e");
    expect(to(directionsToEvent(event({}), { ...place, adresse: "Lyon 2e" }))).toBe("45.7,4.8");
  });

  it.each([
    { lieu_nom: "Lyon" },
    { lieu_nom: "À Lyon" },
    { lieu_nom: "Lyon 9e", adresse: "69009 Lyon" },
    { lieu_nom: "Lieux divers", adresse: "Lieux divers, 69123 Lyon" },
    { lieu_nom: "Place des Célestins ou Guillotière" },
  ])("is not made up when the source names no one place: $lieu_nom", (over) => {
    expect(directionsToEvent(event(over), null)).toBeNull();
  });

  it("does not show « Lieux divers » as an address", () => {
    expect(addressOfEvent(event({ adresse: "Lieux divers, 69123 Lyon" }))).toBeNull();
  });
});

it("the same day shows a place once, and the same kind first", () => {
  const day = [
    event({ id: "x" }),
    event({ id: "a", lieu_id: "bib", type: "expo" }),
    event({ id: "b", lieu_id: "bib", type: "expo" }),
    event({ id: "c", lieu_nom: "Kommet" }),
    event({ id: "d", lieu_nom: "Lyon", type: "expo" }),
    event({ id: "e", lieu_nom: "Lyon", type: "expo" }),
  ];
  expect(alsoThatDay(event({ id: "x" }), day).map((e) => e.id)).toEqual(["c", "a", "d", "e"]);
});
