import { existsSync, readFileSync, readdirSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { toListe } from "@/lib/guide/filters";
import { getDataFilePath } from "@/lib/utils/data-path";
import { UNIVERS } from "@/types/guide";
import { getGuide, getLieu } from "./guide";

const guide = getGuide();
const raw = (file: string) => readFileSync(getDataFilePath(file), "utf-8");

describe("the guide", () => {
  it("holds the evening and the day, without losing a record", () => {
    const evening = JSON.parse(raw("lieux.json")) as unknown[];
    const day = JSON.parse(raw("adresses.json")) as unknown[];
    expect(guide).toHaveLength(evening.length + day.length);
    expect(new Set(guide.map((l) => l.univers))).toEqual(new Set(UNIVERS));
  });

  it("gives every place an id and an address of its own", () => {
    expect(new Set(guide.map((l) => l.id)).size).toBe(guide.length);
    expect(new Set(guide.map((l) => l.slug)).size).toBe(guide.length);
    expect(getLieu(guide[0].slug)).toBe(guide[0]);
    expect(getLieu(guide[0].id)).toBe(guide[0]);
    expect(getLieu("no-such-place")).toBeNull();
  });

  it("says where each place is and where it comes from", () => {
    const wrong = guide.filter(
      ({ coordonnees: { lat, lng }, sources, guides }) =>
        !(lat > 45 && lat < 46.5 && lng > 4 && lng < 5.6) || sources.length + guides.length === 0
    );
    expect(wrong.map((l) => l.slug)).toEqual([]);
  });

  it("reads hours as ranges of a week", () => {
    const wrong = guide.filter((l) => l.ouvertures?.some(([from, to]) => !(from >= 0 && from < 10080 && to > from)));
    expect(wrong.map((l) => l.slug)).toEqual([]);
  });
});

describe("what the guide must never hold again", () => {
  it("has no rating, no price range and no photo of a place", () => {
    for (const lieu of guide) {
      for (const shown of [lieu, toListe(lieu)]) {
        expect(shown).not.toHaveProperty("note");
        expect(shown).not.toHaveProperty("photo_cover");
        expect(shown).not.toHaveProperty("resume_avis");
        expect(shown.prix).not.toHaveProperty("fourchette");
      }
    }
  });

  it("takes nothing from Yelp", () => {
    for (const file of ["lieux.json", "adresses.json"]) expect(raw(file)).not.toMatch(/yelp/i);
    for (const file of ["merged.json", "merged-geocoded.json", "liste1.json"]) {
      expect(existsSync(join(process.cwd(), "..", "data", file))).toBe(false);
    }
    const sources = readdirSync(join(process.cwd(), "src"), { recursive: true, encoding: "utf-8" })
      .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))
      .filter((f) => /yelp|aggregateRating/i.test(readFileSync(join(process.cwd(), "src", f), "utf-8")));
    expect(sources).toEqual([]);
  });
});
