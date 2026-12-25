import { describe, expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import { DAY, WEEK } from "@/lib/guide/hours";
import type { Evenement } from "@/types";
import type { Ouverture } from "@/types/guide";
import { evenementsDuSoir } from "./evenements";
import { estBar, estRestaurant, estSortie, interet } from "./lieux";
import { A_PIED, choisirPres, kmDe, ouDe, PROPOSES } from "./ou";
import { choisir, classer, plages, soireeDe, soireeDouteuse, type Soiree } from "./soiree";
import { retour } from "./transport";

/** 2027-01-14 is a Thursday. */
const JEUDI = "2027-01-14";
const lieu = (id: string, ...ouvertures: Ouverture[]) => ({ id, ouvertures });
const jour = (j: number, de: number, a: number): Ouverture => [(j - 1) * DAY + de * 60, (j - 1) * DAY + a * 60];
const a = (heure: number, date = JEUDI): Soiree => ({
  date,
  minute: heure * 60,
  phase: heure < 17 ? "avant" : heure < 24 ? "soir" : "nuit",
});
const noms = (l: readonly { id: string }[]) => l.map((x) => x.id);

describe("the evening", () => {
  it("lasts until five in the morning, on the date it started", () => {
    expect(soireeDe(new Date("2027-01-14T20:30:00Z"))).toEqual({ date: JEUDI, minute: 21 * 60 + 30, phase: "soir" });
    expect(soireeDe(new Date("2027-01-15T01:00:00Z"))).toEqual({ date: JEUDI, minute: 26 * 60, phase: "nuit" });
    expect(soireeDe(new Date("2027-01-15T03:59:00Z"))).toMatchObject({ date: JEUDI, phase: "nuit" });
    expect(soireeDe(new Date("2027-01-15T04:00:00Z"))).toEqual({ date: "2027-01-15", minute: 300, phase: "avant" });
  });

  it("crosses a new year", () => {
    expect(soireeDe(new Date("2027-01-01T00:30:00Z"))).toMatchObject({ date: "2026-12-31", minute: 25 * 60 + 30 });
  });

  it("follows the clocks of Lyon on the nights they change", () => {
    // 28 March 2027: 01:59 is followed by 03:00
    expect(soireeDe(new Date("2027-03-28T00:59:00Z"))).toMatchObject({ date: "2027-03-27", minute: 25 * 60 + 59 });
    expect(soireeDe(new Date("2027-03-28T01:00:00Z"))).toMatchObject({ date: "2027-03-27", minute: 27 * 60 });
    expect(soireeDe(new Date("2027-03-28T03:00:00Z"))).toMatchObject({ date: "2027-03-28", phase: "avant" });
    // 31 October 2027: 02:30 comes twice
    for (const utc of ["2027-10-31T00:30:00Z", "2027-10-31T01:30:00Z"])
      expect(soireeDe(new Date(utc))).toMatchObject({ date: "2027-10-30", minute: 26 * 60 + 30 });
    expect(soireeDe(new Date("2027-10-31T04:00:00Z"))).toMatchObject({ date: "2027-10-31", phase: "avant" });
  });

  it("doubts the hours of holidays and of their eves at Christmas and New Year", () => {
    for (const d of ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01", "2027-05-01", "2027-07-14"])
      expect(soireeDouteuse(d), d).toBe(true);
    for (const d of ["2026-12-23", "2026-12-26", "2026-12-30", "2027-01-02"]) expect(soireeDouteuse(d), d).toBe(false);
  });
});

describe("who is open", () => {
  it("never announces a place whose hours are unknown", () => {
    const inconnu = { id: "inconnu", ouvertures: null };
    for (let h = 5; h < 29; h++) {
      const { ouverts, plusTard, nuit } = classer([inconnu], a(h));
      expect([...ouverts, ...plusTard, ...nuit]).toEqual([]);
    }
  });

  it("leaves out what is said to be open day and night", () => {
    expect(classer([lieu("hotel", [0, WEEK])], a(21)).ouverts).toEqual([]);
  });

  it("knows a bar is still open after midnight, and a Sunday night runs into Monday", () => {
    const bar = lieu("bar", jour(4, 18, 27));
    expect(noms(classer([bar], a(26)).ouverts)).toEqual(["bar"]);
    expect(noms(classer([bar], a(26.5)).ouverts)).toEqual([]);
    const dimanche = lieu("dimanche", jour(7, 18, 27));
    expect(noms(classer([dimanche], a(25, "2027-01-17")).ouverts)).toEqual(["dimanche"]);
    expect(plages([[0, 120]], "2027-01-17")).toContainEqual([DAY, DAY + 120]);
  });

  it("does not send anyone to a place about to close", () => {
    const bar = lieu("bar", jour(4, 18, 22));
    expect(noms(classer([bar], a(21)).ouverts)).toEqual(["bar"]);
    expect(noms(classer([bar], a(21.5)).ouverts)).toEqual([]);
  });

  it("puts apart what opens later and where the night can end", () => {
    const tout = [lieu("bar", jour(4, 17, 25)), lieu("club", jour(4, 23, 29)), lieu("midi", jour(4, 12, 14))];
    const r = classer(tout, a(20));
    expect([noms(r.ouverts), noms(r.plusTard), noms(r.nuit)]).toEqual([["bar"], ["club"], ["club"]]);
    // Tomorrow's lunch is not "later tonight"
    expect(noms(classer([lieu("demain", jour(5, 12, 14))], a(20)).plusTard)).toEqual([]);
  });

  it("judges the early evening when asked in the afternoon", () => {
    const r = classer([lieu("midi", jour(4, 12, 15)), lieu("soir", jour(4, 18, 24))], a(14));
    expect(noms(r.ouverts)).toEqual(["soir"]);
  });

  it("finds real places all evening long, on every weekday", () => {
    const guide = getGuide();
    for (let j = 11; j < 18; j++) {
      const r = classer(guide.filter(estBar), a(20, `2027-01-${j}`));
      expect(r.ouverts.length, `${j}`).toBeGreaterThan(10);
      expect(classer(guide.filter(estRestaurant), a(20, `2027-01-${j}`)).ouverts.length, `${j}`).toBeGreaterThan(10);
    }
    expect(guide.filter(estSortie).some((l) => /strip/i.test(l.nom))).toBe(false);
  });
});

describe("the choice of the day", () => {
  const lieux = Array.from({ length: 60 }, (_, i) => ({ id: `lieu-${i}` }));

  it("is stable within an evening and changes the next day", () => {
    expect(choisir(lieux, JEUDI, 4)).toEqual(choisir([...lieux].reverse(), JEUDI, 4));
    expect(noms(choisir(lieux, JEUDI, 4))).not.toEqual(noms(choisir(lieux, "2027-01-15", 4)));
  });

  it("only replaces the place that closes", () => {
    const [ferme, ...reste] = choisir(lieux, JEUDI, 4);
    const apres = choisir(
      lieux.filter((l) => l !== ferme),
      JEUDI,
      4,
    );
    expect(apres.slice(0, 3)).toEqual(reste);
  });

  it("shows most places over a month, the more interesting ones more often", () => {
    const vus = new Map<string, number>();
    for (let d = 1; d <= 300; d++)
      for (const { id } of choisir(lieux, `jour ${d}`, 4, (l) => (l.id === "lieu-7" ? 5 : 1)))
        vus.set(id, (vus.get(id) ?? 0) + 1);
    expect(vus.size).toBe(60);
    expect(Math.max(...vus.values())).toBe(vus.get("lieu-7"));
    expect(getGuide().every((l) => interet(l) >= 1)).toBe(true);
  });
});

describe("the events of the evening", () => {
  const ev = (id: string, date: string, heure_debut: string | null, over: Partial<Evenement> = {}) =>
    ({ id, titre: id, date, heure_debut, heure_fin: null, categories: [], ...over }) as unknown as Evenement;
  const liste = [
    ev("matinee", JEUDI, "14:00"),
    ev("concert", JEUDI, "20:00"),
    ev("club", JEUDI, "23:30", { heure_fin: "05:00", categories: ["soiree"] } as Partial<Evenement>),
    ev("apres-minuit", "2027-01-15", "00:30"),
    ev("demain", "2027-01-15", "20:00"),
  ];

  it("runs from late afternoon to the small hours", () => {
    expect(noms(evenementsDuSoir(liste, a(18)))).toEqual(["concert", "club", "apres-minuit"]);
  });

  it("drops what started too long ago, and keeps a party after midnight", () => {
    expect(noms(evenementsDuSoir(liste, a(20.25)))).toContain("concert");
    expect(noms(evenementsDuSoir(liste, a(21)))).not.toContain("concert");
    expect(noms(evenementsDuSoir(liste, a(26)))).toEqual(["club"]);
    expect(evenementsDuSoir(liste, a(28.5))).toEqual([]);
  });
});

describe("the way home", () => {
  it("gives the late metro on Friday and Saturday, the night buses from Thursday", () => {
    expect(retour({ date: "2027-01-13", minute: 1200 })).toEqual({ metroTard: false, departs: [] });
    expect(retour({ date: JEUDI, minute: 1200 })).toMatchObject({ metroTard: false, departs: [1520, 1590, 1660, 1730] });
    expect(retour({ date: "2027-01-16", minute: 1600 })).toEqual({ metroTard: true, departs: [1660, 1730] });
    expect(retour({ date: "2027-01-17", minute: 1200 }).departs).toEqual([]);
    expect(retour({ date: "2027-07-16", minute: 1200 })).toEqual({ metroTard: true, departs: [] });
  });
});

describe("an evening somewhere", () => {
  const bars = () => classer(getGuide().filter(estBar), a(21)).ouverts;

  it("reads a quarter or a point, and nothing else", () => {
    expect(ouDe({ quartier: "guillotiere" })?.quartier?.nom).toBe("Guillotière");
    expect(ouDe({ pres: "45.757,4.832" })).toEqual({ quartier: null, point: { lat: 45.757, lng: 4.832 } });
    for (const bad of [{}, { quartier: "paris" }, { pres: "ici" }, { pres: ["1,2"] }]) expect(ouDe(bad)).toBeNull();
  });

  it("every quarter offered has open bars on foot, the nearest first", () => {
    for (const { nom, lat, lng } of PROPOSES) {
      const choix = choisirPres(bars(), { lat, lng }, JEUDI, 4, interet);
      const km = choix.map((l) => kmDe(l, { lat, lng }));
      expect(km, nom).toHaveLength(4);
      expect(km[0], nom).toBeLessThanOrEqual(A_PIED);
      expect([...km].sort((x, y) => x - y), nom).toEqual(km);
    }
  });

  it("gives no place across the town", () => {
    expect(choisirPres(bars(), { lat: 45.9, lng: 4.6 }, JEUDI, 4, interet)).toEqual([]);
  });
});
