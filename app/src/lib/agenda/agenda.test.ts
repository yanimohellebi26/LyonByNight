import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { getAssociations } from "@/lib/data/agenda";
import { toIcs } from "@/lib/calendar/ics";
import { addDays } from "@/lib/calendar/paris";
import { eventPrice } from "@/lib/utils/event-time";
import type { Evenement } from "@/types";
import { THEMES, type Association, type RendezVous } from "@/types/associations";
import { entrees } from "./calendrier";
import { adresseFiltres, aJour, correspond, fenetre, lireFiltres, selectionner, type FiltresAgenda } from "./filtres";
import { maintenantALyon } from "./maintenant";
import { adresseProposition, verifier, type Proposition } from "./proposition";
import { filtrerGroupes, lireFiltresGroupes, prochaineDate, prochains } from "./rendez-vous";

// 24 December 2026 is a Thursday.
const JEUDI = { date: "2026-12-24", heure: "12:00" };
const evenement = (over: Partial<Evenement>): Evenement => ({
  id: "x", lieu_id: "", titre: "Concert", description: "", date: "2026-12-26", heure_debut: "20:00", type: "concert",
  categories: ["concert"], url: "https://ex.fr", source: "a", liens: [{ source: "a", nom: "Source A", url: "https://ex.fr" }], ...over,
});
const filtres = (adresse = ""): FiltresAgenda => {
  const params = new URLSearchParams(adresse);
  return lireFiltres((c) => params.get(c));
};
const ids = (liste: readonly Evenement[]) => liste.map((e) => e.id);

describe("windows of days", () => {
  it.each([
    ["ce-soir", "2026-12-24", "2026-12-24", "2026-12-24"],
    ["week-end", "2026-12-24", "2026-12-25", "2026-12-27"], // Thursday
    ["week-end", "2026-12-26", "2026-12-26", "2026-12-27"], // Saturday
    ["week-end", "2026-12-27", "2026-12-27", "2026-12-27"], // Sunday
    ["semaine-prochaine", "2026-12-24", "2026-12-28", "2027-01-03"],
    ["semaine-prochaine", "2026-12-28", "2027-01-04", "2027-01-10"], // Monday
    ["7-jours", "2026-12-24", "2026-12-24", "2026-12-30"],
    ["30-jours", "2026-12-24", "2026-12-24", "2027-01-22"],
  ] as const)("%s on %s", (quand, aujourdhui, du, au) => expect(fenetre(quand, aujourdhui)).toEqual({ du, au }));

  it("tells the time in Lyon, whatever the clock of the server", () => {
    expect(maintenantALyon(new Date("2026-12-31T23:30:00Z"))).toEqual({ date: "2027-01-01", heure: "00:30" });
    expect(maintenantALyon(new Date("2027-07-01T10:05:00Z"))).toEqual({ date: "2027-07-01", heure: "12:05" });
  });
});

describe("filters in the address", () => {
  it("come back the same, defaults left out, nonsense ignored", () => {
    const adresse = "?quand=week-end&cat=concert,langues&gratuit=1&zone=7e&q=jazz&source=aldil";
    expect(adresseFiltres(filtres(adresse.slice(1)))).toBe(adresse);
    expect(adresseFiltres(filtres(""))).toBe("");
    expect(adresseFiltres(filtres("quand=hier&cat=opera,concert&zone=20e&gratuit=oui&source=../x"))).toBe("?cat=concert");
  });
});

describe("selection", () => {
  it("shows an event of several sessions once, at its first one in the window", () => {
    const e = evenement({ seances: ["2026-12-25", "2026-12-29", "2027-01-05"].map((date) => ({ date, heure_debut: "19:30" })) });
    expect(selectionner([e], filtres("quand=semaine-prochaine"), JEUDI).dates.map((x) => x.date)).toEqual(["2026-12-29"]);
    expect(selectionner([e], filtres("quand=ce-soir"), JEUDI).dates).toEqual([]);
  });

  it("keeps the evening for tonight and Friday, and what is still on", () => {
    const liste = [
      evenement({ id: "matin", date: "2026-12-24", heure_debut: "10:00" }),
      evenement({ id: "soir", date: "2026-12-24", heure_debut: "20:00" }),
      evenement({ id: "nuit", date: "2026-12-24", heure_debut: "18:00", heure_fin: "02:00" }),
      evenement({ id: "inconnue", date: "2026-12-24", heure_debut: "" }),
      evenement({ id: "vendredi-midi", date: "2026-12-25", heure_debut: "12:00" }),
      evenement({ id: "samedi-midi", date: "2026-12-26", heure_debut: "12:00" }),
    ];
    expect(ids(selectionner(liste, filtres("quand=ce-soir"), JEUDI).dates)).toEqual(["nuit", "soir", "inconnue"]);
    expect(ids(selectionner(liste, filtres("quand=ce-soir"), { ...JEUDI, heure: "22:30" }).dates)).toEqual(["nuit", "inconnue"]);
    expect(ids(selectionner(liste, filtres("quand=week-end"), JEUDI).dates)).toEqual(["samedi-midi"]);
    expect(ids(selectionner(liste, filtres(), { ...JEUDI, heure: "11:30" }).dates)).toContain("matin");
    expect(ids(selectionner(liste, filtres(), { ...JEUDI, heure: "12:00" }).dates)).not.toContain("matin");
  });

  it("separates what starts from what has started", () => {
    const liste = [
      evenement({ id: "debute", du: "2026-12-26", au: "2027-02-01", heure_debut: "" }),
      evenement({ id: "en-cours", du: "2026-11-01", au: "2027-01-03", date: "2027-01-03", heure_debut: "" }),
      evenement({ id: "fini", du: "2026-11-01", au: "2026-12-23", date: "2026-12-23", heure_debut: "" }),
    ];
    const { dates, enCours } = selectionner(liste, filtres(), JEUDI);
    expect([ids(dates), ids(enCours)]).toEqual([["debute"], ["en-cours"]]);
  });

  it("filters by category, price, district and words, and counts the children's events it hides", () => {
    const liste = [
      evenement({ id: "a", gratuit: true, zone: "7e", titre: "Jazz à la Guillotière" }),
      evenement({ id: "b", zone: "1er", lieu_nom: "Hôtel de Ville" }),
      evenement({ id: "c", categories: ["famille", "culture"] }),
    ];
    const pour = (q: string) => ids(selectionner(liste, filtres(q), JEUDI).dates);
    expect(pour("gratuit=1")).toEqual(["a"]);
    expect(pour("zone=1er")).toEqual(["b"]);
    expect(pour("q=ville hotel")).toEqual(["b"]);
    expect(pour("cat=famille")).toEqual(["c"]);
    expect(pour("cat=concert,sport")).toEqual(["a", "b"]);
    expect(selectionner(liste, filtres(), JEUDI).enfants).toBe(1);
  });

  it("moves an event on to its next session as days go by", () => {
    const e = evenement({ seances: [{ date: "2026-12-20", heure_debut: "20:00" }, { date: "2026-12-26", heure_debut: "18:00" }] });
    expect(aJour(e, "2026-12-24")).toMatchObject({ date: "2026-12-26", heure_debut: "18:00", seances: undefined });
    expect(aJour(e, "2026-12-27")).toBeNull();
    expect(aJour(evenement({ du: "2026-12-01", au: "2026-12-30" }), "2026-12-24")?.date).toBe("2026-12-30");
  });
});

describe("calendar feed", () => {
  it("has an entry per session to come, with the source, for the same filters", () => {
    const liste = [
      evenement({ id: "yoga", categories: ["sport"], prix_entree: "Gratuit", seances: ["2026-12-20", "2026-12-26", "2027-01-02", "2027-06-01"].map((date) => ({ date, heure_debut: "10:30", heure_fin: "12:30" })) }),
      evenement({ id: "concert" }),
      evenement({ id: "conte", categories: ["famille"] }),
    ];
    const options = { locale: "fr", genereLe: new Date("2026-12-24T05:00:00Z") };
    const sport = entrees(liste, filtres("cat=sport&quand=ce-soir"), JEUDI, options);
    expect(sport.map((e) => e.date)).toEqual(["2026-12-26", "2027-01-02"]);
    expect(new Set(sport.map((e) => e.uid)).size).toBe(2);
    expect(sport[0].description).toBe("gratuit\nSource : Source A, https://ex.fr");
    expect(entrees(liste, filtres(), JEUDI, options).some((e) => e.uid.includes("conte"))).toBe(false);
    const [parti] = entrees([evenement({ url: undefined, liens: [{ source: "a", nom: "Source A", url: "https://ex.fr", disparu: true }] })], filtres(), JEUDI, options);
    expect([parti.description, parti.url]).toEqual(["Source : Source A", null]);
    expect(toIcs(sport).match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
});

describe("regular meetings", () => {
  const quoi = { fr: "Rencontre", en: "Meetup" };
  const date = (r: Partial<RendezVous>, maintenant = JEUDI) => prochaineDate({ quoi, ...r }, maintenant);

  it("works out weekly and monthly dates from the stated rhythm", () => {
    const midi = { date: "2027-01-14", heure: "12:00" }; // Thursday
    expect(date({ frequence: "semaine", jours: [2] }, midi)).toBe("2027-01-19");
    expect(date({ frequence: "semaine", jours: [4], heure_debut: "19:00" }, midi)).toBe("2027-01-14");
    expect(date({ frequence: "semaine", jours: [4], heure_debut: "11:00" }, midi)).toBe("2027-01-21");
    expect(date({ frequence: "mois", jours: [2], semaines: [1] })).toBe("2027-01-05");
    expect(date({ frequence: "mois", jours: [3], semaines: [3] })).toBe("2027-01-20");
  });

  it("skips school and public holidays, but not a date the association announced", () => {
    expect(date({ frequence: "semaine", jours: [4] })).toBe("2027-01-07");
    expect(date({ frequence: "semaine", jours: [1] }, { date: "2027-03-27", heure: "12:00" })).toBe("2027-04-05");
    expect(date({ frequence: "semaine", jours: [2] }, { date: "2027-07-03", heure: "12:00" })).toBe("2027-09-07");
    expect(date({ dates: ["2026-12-30"] })).toBe("2026-12-30");
  });

  it("gives no date when the rhythm is not explicit", () => {
    expect(date({ jours: [2] })).toBeNull();
    expect(date({ frequence: "semaine" })).toBeNull();
    expect(date({ frequence: "mois", jours: [2] })).toBeNull();
    expect(date({ dates: ["2026-12-01"] })).toBeNull();
    expect(date({ dates: ["2027-02-01", "2027-01-08"] })).toBe("2027-01-08");
  });

  it("filters: unknown is not a yes, and a chosen day gives dates of that day", () => {
    const base = { id: "a", nom: "A", theme: "sport", description: quoi, ouvert_a_tous: true, site: null, instagram: null, source: "https://a.fr", verifie_le: "2026-12-24", rendez_vous: [{ quoi, frequence: "semaine", jours: [2, 4] }] } as const satisfies Association;
    const liste: Association[] = [base, { ...base, id: "b", ouvert_a_tous: null, rendez_vous: [] }];
    const lire = (q: string) => { const p = new URLSearchParams(q); return lireFiltresGroupes((c) => p.get(c)); };
    expect(filtrerGroupes(liste, lire("ouvert=1")).map((a) => a.id)).toEqual(["a"]);
    expect(filtrerGroupes(liste, lire("langue=1"))).toEqual([]);
    expect(filtrerGroupes(liste, lire("jour=4&theme=sport")).map((a) => a.id)).toEqual(["a"]);
    expect(prochains(liste, lire("jour=2"), JEUDI).map((r) => r.date)).toEqual(["2027-01-05"]);
    expect(lire("jour=9&theme=magie")).toMatchObject({ jour: null, theme: null });
  });
});

describe("data/associations.json", () => {
  const liste = getAssociations();

  it("names a source and a day of checking for each entry, in both languages", () => {
    expect(new Set(liste.map((a) => a.id)).size).toBe(liste.length);
    for (const a of liste) {
      expect(THEMES).toContain(a.theme);
      expect(a.source).toMatch(/^https?:\/\//);
      expect(a.verifie_le).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.description.fr && a.description.en).toBeTruthy();
      expect(a.ouvert_a_tous === false).toBe(a.reserve !== undefined);
    }
  });

  it("has readable meetings", () => {
    for (const r of liste.flatMap((a) => a.rendez_vous)) {
      expect(r.quoi.fr && r.quoi.en).toBeTruthy();
      expect(r.jours?.every((j) => j >= 1 && j <= 7) ?? true).toBe(true);
      for (const h of [r.heure_debut, r.heure_fin]) expect(h ?? "00:00").toMatch(/^\d{2}:\d{2}$/);
      expect(r.frequence === "mois").toBe(r.semaines !== undefined);
      if (r.frequence) expect(r.jours?.length).toBeGreaterThan(0);
    }
  });
});

describe("suggesting an event", () => {
  const bonne: Proposition = {
    titre: "Bal folk", date: "2027-01-15", heure: "20:30", lieu: "Le Rhizome", adresse: "Lyon 7e", lien: "https://ex.fr/bal", categorie: "Concerts", prix: "5 €",
  };

  it("opens an issue already filled in", () => {
    expect(verifier(bonne, JEUDI.date)).toEqual({});
    const url = new URL(adresseProposition({ ...bonne, titre: "Bal @quelquun\n# folk" }));
    expect(url.origin + url.pathname).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/new$/);
    expect(url.searchParams.get("title")).toBe("Événement : Bal @\u200bquelquun # folk, 2027-01-15");
    expect(url.searchParams.get("body")).toContain("**Date** : 2027-01-15 à 20:30");
  });

  it.each([
    [{ titre: "a" }, { titre: "titre" }],
    [{ date: "2026-12-23" }, { date: "date" }],
    [{ date: "2027-02-30" }, { date: "date" }],
    [{ heure: "25:00" }, { heure: "heure" }],
    [{ lieu: " " }, { lieu: "lieu" }],
    [{ lien: "http://ex.fr" }, { lien: "lien" }],
    [{ lien: "javascript:alert(1)" }, { lien: "lien" }],
    [{ titre: "Bal, écrire à a.b@ex.fr" }, { titre: "contact" }],
    [{ adresse: "06 12 34 56 78" }, { adresse: "contact" }],
  ])("refuses %o", (over, attendu) => expect(verifier({ ...bonne, ...over }, JEUDI.date)).toEqual(attendu));
});

describe("languages and Erasmus", () => {
  const conte = evenement({ id: "conte", categories: ["langues", "famille"] });
  const cafe = evenement({ id: "cafe", categories: ["langues"] });
  const lire = (cat: string) => lireFiltres((cle) => (cle === "cat" ? cat : null));

  it("leaves out story times for children, which keep their own category", () => {
    expect([conte, cafe].filter((e) => correspond(e, lire("langues"))).map((e) => e.id)).toEqual(["cafe"]);
    expect([conte, cafe].filter((e) => correspond(e, lire("langues,famille"))).map((e) => e.id)).toEqual(["conte", "cafe"]);
  });
});

describe("the price in the language of the page", () => {
  it.each([
    ["Gratuit", "Free"],
    ["Prix libre", "Pay what you want"],
    ["7 à 30 €", "€7 to €30"],
    ["12,50 €", "€12.50"],
    ["5 € avec la carte", "5 € avec la carte"],
  ])("%s", (fr, en) => {
    expect(eventPrice(fr, "en")).toBe(en);
    expect(eventPrice(fr, "fr")).toBe(fr);
  });
});

describe("the events of the Crous, whose site no longer answers", () => {
  const { sources } = JSON.parse(readFileSync(join(process.cwd(), "..", "data", "etat-agenda.json"), "utf-8"));
  const tous = JSON.parse(readFileSync(join(process.cwd(), "..", "data", "events.json"), "utf-8")) as Evenement[];
  const crous = tous.filter((e) => e.liens?.some((l) => l.source === "crous"));

  it("keep the day they were read", () => {
    expect(sources.find((s: { id: string }) => s.id === "crous")?.lu_le).toMatch(/^\d{4}-\d\d-\d\d$/);
  });

  it("leave the agenda once over", () => {
    for (const e of crous) {
      const derniere = e.au ?? e.seances?.at(-1)?.date ?? e.date;
      expect(aJour(e, derniere), e.id).not.toBeNull();
      expect(aJour(e, addDays(derniere, 1)), e.id).toBeNull();
    }
  });
});
