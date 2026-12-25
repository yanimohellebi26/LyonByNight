import { existsSync, readFileSync, readdirSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { toListe } from "@/lib/guide/filters";
import { universOf } from "@/lib/guide/genres";
import { implausible } from "@/lib/guide/hours";
import { streetOf } from "@/lib/guide/line";
import { getDataFilePath } from "@/lib/utils/data-path";
import { UNIVERS } from "@/types/guide";
import { getGuide, getLieu, toLieu } from "./guide";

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

  it("leaves out hours that cannot be right, and says they are to be checked", () => {
    expect(guide.filter((l) => implausible(l.univers, l.ouvertures)).map((l) => l.slug)).toEqual([]);
    // Open five whole days without closing: what OpenStreetMap said of a restaurant until December 2026.
    const stored = (JSON.parse(raw("adresses.json")) as Parameters<typeof toLieu>[0][]).find((l) => l.slug === "l-antr-opotes-bouchon-lyonnais")!;
    expect(toLieu({ ...stored, ouvertures: [[0, 7200]] })).toMatchObject({ ouvertures: null, horaires_a_verifier: true });
    expect(toLieu({ ...stored, ouvertures: [[720, 840]] })).toMatchObject({ ouvertures: [[720, 840]], horaires_a_verifier: false });
  });

  it("says who gives the hours, and when they were read", () => {
    const wrong = guide.filter(
      ({ horaires_osm, horaires_source: s }) =>
        !!horaires_osm !== !!s || (s && !(s.nom && /^https?:/.test(s.url) && /^\d{4}-\d\d-\d\d$/.test(s.lu_le)))
    );
    expect(wrong.map((l) => l.slug)).toEqual([]);
    expect(guide.filter((l) => l.ouvertures && !l.horaires_osm).map((l) => l.slug)).toEqual([]);
  });
});

describe("one record for one place", () => {
  /** The name and the street reduced to letters and digits: "Le Sucre", "50 quai Rambaud". */
  const flat = (s: string | null) =>
    (s ?? "")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/\b(le|la|les|l|bar|club)\b/g, "")
      .replace(/[^a-z0-9]/g, "");
  const merged = JSON.parse(raw("redirections.json")) as Record<string, string>;

  it("never lists the same name twice at the same address", () => {
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const l of guide) {
      const street = streetOf(l.adresse);
      if (!street || !/\d/.test(street)) continue;
      const key = `${flat(l.nom)} ${flat(street)}`;
      if (seen.has(key)) twice.push(`${seen.get(key)} = ${l.slug}`);
      seen.set(key, l.slug);
    }
    // One tower, two places: the bar and the restaurant have their own hours and prices.
    expect(twice).toEqual(["celest-bar-restaurant = celest-restaurant"]);
  });

  it("sends the page and the id of a merged record to the one that stays", () => {
    expect(Object.keys(merged).length).toBeGreaterThan(100);
    for (const [old, slug] of Object.entries(merged)) {
      expect(getLieu(old)?.slug, old).toBe(slug);
      expect(
        guide.some((l) => l.slug === old || l.id === old),
        old
      ).toBe(false);
    }
    expect(getLieu("le-sucre")).toBe(getLieu("le-sucre-club"));
  });

  it("keeps the sources and the guides of both", () => {
    const sucre = getLieu("le-sucre-club")!;
    expect(sucre.sources.length).toBeGreaterThan(1);
    expect(sucre.guides.length).toBeGreaterThan(1);
    expect(universOf(sucre)).toEqual(expect.arrayContaining(["sortir", "culture"]));
  });
});

describe("figures and links that hold", () => {
  it("never gives a lowest price above the highest, nor a price for what is free", () => {
    const wrong = guide.filter(
      ({ tarif_min: low, tarif_max: high, gratuit }) => (low && high && low > high) || (gratuit && (low || high))
    );
    expect(wrong.map((l) => l.slug)).toEqual([]);
  });

  it("never gives a visit price outside the range of the other source", () => {
    const wrong = guide.filter(({ visite, tarif_min: low, tarif_max: high }) => {
      const price = visite?.tarif_plein_eur;
      return price != null && ((low && price < low) || (high && price > high));
    });
    expect(wrong.map((l) => l.slug)).toEqual([]);
  });

  it("only links to real Instagram accounts", () => {
    const wrong = guide.filter((l) => l.instagram && !/^https:\/\/www\.instagram\.com\/[\w.]+\/$/.test(l.instagram));
    expect(wrong.map((l) => l.instagram)).toEqual([]);
  });

  it("does not repeat hours of the lockdowns, nor file Villeurbanne under Lyon", () => {
    expect(guide.filter((l) => /covid/i.test(l.horaires_texte ?? "")).map((l) => l.slug)).toEqual([]);
    expect(guide.filter((l) => /69100 Lyon/.test(l.adresse ?? "")).map((l) => l.slug)).toEqual([]);
  });

  it("gives no place the middle of a district as its address", () => {
    const at = Object.groupBy(
      guide.filter((l) => l.univers === "sortir"),
      (l) => `${l.coordonnees.lat},${l.coordonnees.lng}`
    );
    expect(Object.values(at).filter((l) => l!.length > 2)).toEqual([]);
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
