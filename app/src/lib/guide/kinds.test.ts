import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import { getGuide } from "@/lib/data/guide";
import { ENOUGH, isBare, kindPath, kinds } from "./kinds";
import { zoneOf } from "./line";

describe("the pages by kind", () => {
  it("only exist with enough places that say something", () => {
    for (const { genre, total, zones } of kinds().values()) {
      const places = getGuide().filter((l) => l.genres.includes(genre));
      expect(places).toHaveLength(total);
      expect(places.filter((l) => !isBare(l)).length).toBeGreaterThanOrEqual(ENOUGH);
      for (const { zone, total: inside } of zones) {
        const here = places.filter((l) => zoneOf(l) === zone);
        expect(here).toHaveLength(inside);
        expect(here.filter((l) => !isBare(l)).length).toBeGreaterThanOrEqual(ENOUGH);
      }
    }
  });

  it("leave out a hundred courts known by their position alone", () => {
    expect(getGuide().filter((l) => l.genres.includes("basket")).length).toBeGreaterThan(ENOUGH);
    expect(kindPath("basket")).toBeNull();
    expect(kindPath("bouchon")).toBe("/guide/bouchon");
    expect(kindPath("cocktails", "1er")).toBe("/guide/cocktails/1er");
    expect(kindPath("bouchon", "12e")).toBeNull();
  });

  it("have a name in both languages", () => {
    for (const genre of kinds().keys())
      for (const names of [fr.listing.kinds, en.listing.kinds]) expect(names).toHaveProperty(genre);
  });
});
