import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import type { Lieu } from "@/types";
import { keywordPattern, normalizeText, rankByKeywords, searchVenues } from "@/lib/search/keywords";
import { VIBE_KEYS, VIBE_KEYWORDS, suggestVenues, vibeFields, type VibeKey } from "@/lib/soiree/vibes";

const lieux = JSON.parse(
  readFileSync(join(process.cwd(), "..", "data", "merged-geocoded.json"), "utf-8")
) as Lieu[];

const fits = (l: Lieu, vibe: VibeKey) =>
  rankByKeywords([l], VIBE_KEYWORDS[vibe], vibeFields).length > 0;

describe("keywordPattern", () => {
  const matches = (keyword: string, text: string) =>
    keywordPattern(keyword).test(normalizeText(text));

  it("matches whole words, singular or plural, without accents", () => {
    expect(matches("vin", "Vins nature")).toBe(true);
    expect(matches("bar à vin", "Bars à vins")).toBe(true);
    expect(matches("théâtre", "spectacles de theatre")).toBe(true);
    expect(matches("club", "club/bar")).toBe(true);
  });

  it("does not match inside another word", () => {
    expect(matches("vin", "vinyles")).toBe(false);
    expect(matches("expo", "exposé plein sud")).toBe(false);
  });
});

describe("soirée suggestions", () => {
  it.each(VIBE_KEYS)("every keyword of %s finds at least one venue", (vibe) => {
    const useless = VIBE_KEYWORDS[vibe].filter(
      (k) => rankByKeywords(lieux, [k], vibeFields).length === 0
    );
    expect(useless).toEqual([]);
  });

  it.each(VIBE_KEYS)("%s suggests 5 venues that fit", (vibe) => {
    const venues = suggestVenues(lieux, [vibe]);
    expect(venues).toHaveLength(5);
    expect(venues.every((v) => fits(v, vibe))).toBe(true);
  });

  const pairs = VIBE_KEYS.flatMap((a, i) => VIBE_KEYS.slice(i + 1).map((b) => [a, b] as const));
  it.each(pairs)("%s + %s: both vibes are represented, no duplicate", (a, b) => {
    const venues = suggestVenues(lieux, [a, b]);
    expect(new Set(venues.map((v) => v.id)).size).toBe(5);
    expect(venues.filter((v) => fits(v, a)).length).toBeGreaterThanOrEqual(2);
    expect(venues.filter((v) => fits(v, b)).length).toBeGreaterThanOrEqual(2);
  });

  it("the last of the four vibes still counts", () => {
    const venues = suggestVenues(lieux, VIBE_KEYS);
    for (const vibe of VIBE_KEYS) expect(venues.some((v) => fits(v, vibe))).toBe(true);
  });

  it("returns nothing without a vibe", () => {
    expect(suggestVenues(lieux, [])).toEqual([]);
  });
});

describe("free-text search", () => {
  it("puts the venue with the exact name first", () => {
    expect(searchVenues(lieux, "Le Petit Salon", 10)[0].nom).toBe("Le Petit Salon");
  });

  it("finds venues when only the separate words match", () => {
    const results = searchVenues(lieux, "Bars jazz", 10);
    expect(results.length).toBeGreaterThanOrEqual(3);
    expect(results.slice(0, 3).every((l) => vibeFields(l).some((f) => /jazz/i.test(f)))).toBe(true);
  });

  it("returns nothing for gibberish", () => {
    expect(searchVenues(lieux, "xyzzzqqq wwww999", 10)).toEqual([]);
  });
});
