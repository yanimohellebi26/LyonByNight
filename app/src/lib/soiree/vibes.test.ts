import { describe, expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import { keywordPattern, normalizeText } from "@/lib/search/keywords";
import { VIBES, VIBE_KEYS, opensOn, placesFor, suggestVenues, vibeScore } from "./vibes";

const guide = getGuide();
/** A Friday and a Monday without a holiday. */
const FRIDAY = "2027-01-15";
const MONDAY = "2027-01-18";

describe("evening suggestions", () => {
  it.each(VIBE_KEYS)("everything %s looks for exists in the data", (vibe) => {
    const said = guide.flatMap((l) => [...l.musique, ...l.ambiance]).map(normalizeText);
    expect(VIBES[vibe].genres.filter((g) => !guide.some((l) => l.genres.includes(g)))).toEqual([]);
    expect(VIBES[vibe].words.filter((w) => !said.some((s) => keywordPattern(w).test(s)))).toEqual([]);
  });

  it.each(VIBE_KEYS)("%s suggests 5 places that fit, none closed that evening", (vibe) => {
    for (const date of [FRIDAY, MONDAY]) {
      const places = suggestVenues(guide, [vibe], date);
      expect(places).toHaveLength(5);
      expect(places.every((l) => vibeScore(l, vibe) > 0)).toBe(true);
      expect(places.every((l) => opensOn(l, date) !== false)).toBe(true);
    }
  });

  const pairs = VIBE_KEYS.flatMap((a, i) => VIBE_KEYS.slice(i + 1).map((b) => [a, b] as const));
  it.each(pairs)("%s + %s: both moods are represented, no duplicate", (a, b) => {
    const places = suggestVenues(guide, [a, b], FRIDAY);
    expect(new Set(places.map((l) => l.id)).size).toBe(5);
    expect(places.filter((l) => vibeScore(l, a) > 0).length).toBeGreaterThanOrEqual(2);
    expect(places.filter((l) => vibeScore(l, b) > 0).length).toBeGreaterThanOrEqual(2);
  });

  it("the last of the four moods still counts", () => {
    const places = suggestVenues(guide, VIBE_KEYS, FRIDAY);
    for (const vibe of VIBE_KEYS) expect(places.some((l) => vibeScore(l, vibe) > 0)).toBe(true);
  });

  it("puts the best fit first, and gives nothing without a mood", () => {
    const [first, second] = placesFor(guide, "party");
    expect(vibeScore(first, "party")).toBeGreaterThanOrEqual(vibeScore(second, "party"));
    expect(suggestVenues(guide, [], FRIDAY)).toEqual([]);
  });

  it("knows an evening from an afternoon, and does not trust a holiday", () => {
    // Friday, from 18:00 to 02:00, then from 09:00 to 18:00.
    const at = (from: number, to: number) => ({ ...guide[0], ouvertures: [[4 * 1440 + from, 4 * 1440 + to] as const] });
    expect(opensOn(at(1080, 1560), FRIDAY)).toBe(true);
    expect(opensOn(at(540, 1080), FRIDAY)).toBe(false);
    expect(opensOn(at(1080, 1560), MONDAY)).toBe(false);
    expect(opensOn(at(1080, 1560), "2026-12-25")).toBeNull();
    expect(opensOn({ ...guide[0], ouvertures: null }, FRIDAY)).toBeNull();
  });
});
