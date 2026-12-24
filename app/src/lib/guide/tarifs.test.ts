import { describe, expect, it } from "vitest";
import { getGuide, getLieu } from "@/lib/data/guide";
import { filterGuide, parseFilters, toListe } from "./filters";
import { estRecent, happyHourA } from "./tarifs";
import type { Tarif } from "@/types/guide";

const guide = getGuide();
const AUJOURDHUI = "2027-01-14";
const jeudi = (h: number) => 3 * 1440 + h * 60;
const cherche = (query: string, minute = jeudi(18), today = AUJOURDHUI) =>
  filterGuide(guide, parseFilters(new URLSearchParams(query)), minute, "guides", today).lieux.map(({ lieu }) => lieu);

describe("prices of drinks", () => {
  it("shows none without a source and a date", () => {
    const connus = guide.filter((l) => l.tarif);
    expect(connus).toHaveLength(49);
    for (const { slug, tarif } of connus) {
      expect(tarif!.releve_le, slug).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(tarif!.sources.length, slug).toBeGreaterThan(0);
      for (const { url } of tarif!.sources) expect(url, slug).toMatch(/^https:/);
      expect(tarif!.pinte !== undefined || tarif!.happy_hours !== undefined, slug).toBe(true);
    }
    expect(guide.filter((l) => l.prix.cocktail !== null || (l.prix.pinte !== null && !l.tarif))).toEqual([]);
  });

  it("stops trusting a price after two years", () => {
    expect(estRecent({ releve_le: "2025-02-01" }, AUJOURDHUI)).toBe(true);
    expect(estRecent({ releve_le: "2024-12-06" }, AUJOURDHUI)).toBe(false);
    expect(cherche("pinte=1", jeudi(18), "2029-06-01")).toEqual([]);
  });
});

describe("the filters on drinks", () => {
  it("keeps pints at six euros or less", () => {
    const l = cherche("pinte=1");
    expect(l.length).toBe(11);
    expect(l.every(({ tarif }) => tarif!.pinte! <= 6)).toBe(true);
  });

  it("leaves out the happy hours read too long ago, which stay on the page of the bar", () => {
    const slugs = cherche("happy=1").map((l) => l.slug);
    expect(slugs).toHaveLength(29);
    expect(slugs).not.toContain("trokson");
    expect(getLieu("trokson")!.tarif!.happy_hours).toBeDefined();
    expect(toListe(getLieu("trokson")!)).not.toHaveProperty("tarif");
  });

  it("only says a happy hour is on when the bar is known to be open", () => {
    const maintenant = cherche("happy_maintenant=1");
    expect(maintenant.length).toBeGreaterThan(5);
    expect(maintenant.every((l) => l.ouvertures !== null)).toBe(true);
    expect(cherche("happy_maintenant=1", jeudi(10))).toEqual([]);
    expect(cherche("happy_maintenant=1", jeudi(18), "2026-12-24")).toEqual([]);
  });

  it("reads the day and both ends of a happy hour", () => {
    const tarif: Tarif = { releve_le: AUJOURDHUI, sources: [], happy_hours: [{ jours: [4], de: "17:00", a: "20:00" }] };
    const ouvert = { tarif, ouvertures: [[0, 7 * 1440]] as const };
    expect(happyHourA(ouvert, jeudi(17))).not.toBeNull();
    expect(happyHourA(ouvert, jeudi(20))).toBeNull();
    expect(happyHourA(ouvert, jeudi(18) + 1440)).toBeNull();
    expect(happyHourA({ tarif, ouvertures: [[jeudi(18), jeudi(26)]] }, jeudi(17))).toBeNull();
    const sansJours = { ...tarif, happy_hours: [{ de: "17:00", a: "20:00" }] };
    expect(happyHourA({ ...ouvert, tarif: sansJours }, jeudi(18))).toBeNull();
    expect(happyHourA({ tarif, ouvertures: null }, jeudi(18))).toBeNull();
  });
});
