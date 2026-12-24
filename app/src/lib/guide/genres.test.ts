import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import { getGuide, getLieu } from "@/lib/data/guide";
import { UNIVERS } from "@/types/guide";
import { GENRES, MUST_SEE, universOf } from "./genres";

const guide = getGuide();

describe("the guide's data", () => {
  it("has places in each part, each with its own id and slug", () => {
    for (const u of UNIVERS)
      expect(
        guide.some((l) => l.univers === u),
        u
      ).toBe(true);
    expect(new Set(guide.map((l) => l.id)).size).toBe(guide.length);
    expect(new Set(guide.map((l) => l.slug)).size).toBe(guide.length);
    expect(getLieu(guide[5].slug)).toBe(guide[5]);
    expect(getLieu("nulle-part")).toBeNull();
  });

  it("only uses kinds the site can name, in both languages", () => {
    for (const lieu of guide) {
      expect(lieu.genres.length, lieu.slug).toBeGreaterThan(0);
      for (const genre of lieu.genres) {
        expect(
          genre === MUST_SEE || universOf(lieu).some((u) => GENRES[u].includes(genre)),
          `${lieu.slug}: ${genre}`
        ).toBe(true);
      }
    }
    for (const labels of [fr, en]) {
      expect(Object.keys(labels.genres).sort()).toEqual(
        [...new Set([...Object.values(GENRES).flat(), MUST_SEE])].sort()
      );
      expect(Object.keys(labels.univers)).toEqual([...UNIVERS]);
    }
  });

  it("says where every place comes from", () => {
    const silent = guide.filter((l) => l.sources.length === 0 && l.guides.length === 0);
    expect(silent.map((l) => l.slug)).toEqual([]);
  });
});
