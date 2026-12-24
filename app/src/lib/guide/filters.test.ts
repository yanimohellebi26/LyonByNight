import { describe, expect, it } from "vitest";
import { getGuide, getLieu } from "@/lib/data/guide";
import { TOGGLES, filterGuide, packPoint, parseFilters, toggleValue, unpackPoint } from "./filters";
import { ZONES } from "./line";
import type { Lieu } from "@/types/guide";

const base = getGuide()[0];
const make = (id: string, over: Partial<Lieu> = {}): Lieu => ({
  ...base,
  id,
  slug: id,
  nom: id,
  univers: "sortir",
  genres: ["bar"],
  arrondissement: "1er",
  ouvertures: null,
  terrasse: null,
  gratuit: null,
  tarif_min: null,
  guides: [],
  visite: null,
  ...over,
});
const filters = (query: string) => parseFilters(new URLSearchParams(query));
const ids = (r: ReturnType<typeof filterGuide>) => r.lieux.map(({ lieu }) => lieu.id);

describe("filters of the guide", () => {
  const places = [
    make("avec", { terrasse: true }),
    make("sans", { terrasse: false }),
    make("muet"),
    make("musee", { univers: "culture", genres: ["musee"], tarif_min: 8, arrondissement: "2e" }),
  ];

  it("reads them from the address and drops what makes no sense", () => {
    expect(
      filters("univers=sport&genre=basket,skatepark&ouvert=tard&terrasse=1&pres=45.75,4.83&rayon=1")
    ).toMatchObject({
      univers: "sport",
      genre: ["basket", "skatepark"],
      ouvert: "tard",
      terrasse: true,
      pres: { lat: 45.75, lng: 4.83 },
      rayon: 1,
    });
    expect(filters("univers=nimporte&ouvert=1&pres=ici&rayon=2")).toMatchObject({
      univers: null,
      ouvert: null,
      pres: null,
      rayon: null,
    });
  });

  it("counts the places that do not say, and shows them last on demand", () => {
    const strict = filterGuide(places, filters("terrasse=1"), 0);
    expect(ids(strict)).toEqual(["avec"]);
    expect(strict.inconnus).toEqual({ total: 2, par: { terrasse: 2 } });
    expect(ids(filterGuide(places, filters("terrasse=1&inconnus=1"), 0))).toEqual(["avec", "muet", "musee"]);
  });

  it("does not call a place with a price free, nor one without a price paying", () => {
    expect(toggleValue(places[3], "gratuit")).toBe(false);
    expect(toggleValue(places[2], "gratuit")).toBeNull();
  });

  it("says what each filter keeps out", () => {
    const r = filterGuide(places, filters("terrasse=1&arrondissement=2e"), 0);
    expect(ids(r)).toEqual([]);
    expect(r.elargir).toEqual({ arrondissement: 1, terrasse: 1 });
    expect(r.facettes.arrondissements).toEqual({ "1er": 1 });
  });

  it("ranks by guides first, then by name or distance on request", () => {
    const guide = { nom: "Petit Bulletin", url: "https://example.org", date: null };
    const list = [make("b"), make("a"), make("c", { guides: [guide] })];
    expect(ids(filterGuide(list, filters(""), 0))).toEqual(["c", "a", "b"]);
    expect(ids(filterGuide(list, filters(""), 0, "nom"))).toEqual(["a", "b", "c"]);
    const far = { ...base.coordonnees, lat: base.coordonnees.lat + 0.02 };
    const near = [make("loin", { coordonnees: far }), make("pres")];
    const here = `pres=${base.coordonnees.lat},${base.coordonnees.lng}`;
    expect(ids(filterGuide(near, filters(here), 0, "distance"))).toEqual(["pres", "loin"]);
    expect(ids(filterGuide(near, filters(`${here}&rayon=1`), 0))).toEqual(["pres"]);
  });
});

describe("open tonight first", () => {
  it("orders by the hours of the night, before the guides", () => {
    const cited = [{ nom: "Petit Bulletin", url: "https://example.org", date: null }];
    const list = [
      make("ferme", { ouvertures: [[0, 60]], guides: cited }),
      make("muet", { guides: cited }),
      make("plus-tard", { ouvertures: [[3 * 1440 + 1380, 3 * 1440 + 1700]] }),
      make("ouvert", { ouvertures: [[3 * 1440 + 1080, 3 * 1440 + 1500]] }),
    ];
    const thursday = 3 * 1440 + 20 * 60;
    expect(ids(filterGuide(list, filters(""), thursday, "soir"))).toEqual(["ouvert", "plus-tard", "muet", "ferme"]);
  });
});

describe("filters on the real guide", () => {
  const guide = getGuide();

  it("offers no filter that finds nothing, unless no place has the information", () => {
    const { facettes } = filterGuide(guide, filters(""), 0);
    for (const key of TOGGLES) {
      const known = guide.some((l) => toggleValue(l, key));
      expect(facettes.filtres[key] > 0, key).toBe(known);
    }
    for (const arr of ZONES) {
      expect(facettes.arrondissements[arr], arr).toBeGreaterThan(0);
    }
  });

  it("lists libraries for studying too", () => {
    const study = filterGuide(guide, filters("univers=etudier&genre=bibliotheque"), 0);
    expect(study.lieux.length).toBeGreaterThan(10);
  });

  it("finds words of the name, the kind and the place, without accents", () => {
    expect(filterGuide(guide, filters("q=musee+confluences"), 0).lieux[0].lieu.nom).toMatch(/Confluences/);
    const parks = filterGuide(guide, filters("q=park"), 0).lieux.map(({ lieu }) => lieu.genres[0]);
    expect(parks.filter((g) => g === "parc").length).toBeGreaterThan(100);
    expect(filterGuide(guide, filters("q=xyzzqq"), 0).lieux).toEqual([]);
  });

  it("sends dots that come back whole", () => {
    const { id, nom, slug, univers, arrondissement, coordonnees, genres } = guide.find((l) => l.arrondissement)!;
    expect(unpackPoint(packPoint(getLieu(id)!))).toEqual({
      id,
      nom,
      slug,
      univers,
      zone: arrondissement,
      coordonnees,
      genre: genres[0],
    });
  });
});
