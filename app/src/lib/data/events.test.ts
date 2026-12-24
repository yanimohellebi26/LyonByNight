import { describe, expect, it } from "vitest";
import { isAt } from "./events";

describe("the events of a place", () => {
  const at = (lieu_nom: string, nom: string) => isAt({ lieu_id: "", lieu_nom }, { id: "x", nom });

  it("recognises a place under the words of the agenda", () => {
    expect(at("Transbordeur, Villeurbanne", "Le Transbordeur")).toBe(true);
    expect(at("Musée des Confluences, Lyon 2e", "Musée des Confluences")).toBe(true);
    expect(at("Célestins, théâtre de Lyon, Lyon 2e", "Théâtre des Marronniers")).toBe(false);
  });

  it("does not hand over the events that only say Lyon", () => {
    expect(at("Lyon", "Bar de Lyon")).toBe(false);
    expect(at("Lyon", "Les")).toBe(false);
  });
});
