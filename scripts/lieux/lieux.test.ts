import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { creerClient } from "../agenda/client";
import { getGuide } from "@/lib/data/guide";
import { filterGuide, parseFilters } from "@/lib/guide/filters";
import { APIDAE_UNIVERS, UNIVERS_OSM, dateSource, estBar, genresNuit, vegetarien } from "../guide/classer.mjs";
import { cle } from "../guide/commun.mjs";
import { MEME_LIEU, memeLieu } from "../guide/doublons.mjs";
import { sansCoupure, semaineOrdinaire } from "../guide/ouvertures.mjs";
import { champs, domainePerdu } from "./deriver";
import { choisir, ecart, joursSpeciaux, normaliserOsm, semaine } from "./horaires";
import { lireHoraires } from "./horaires-fr";
import { FERMETURE } from "./liens";
import { SANS_DECISION, mettreAJour, refus, type Guide, type Lectures } from "./maj";
import { plusMontrees } from "./montrees";
import { blocsHoraires, horairesDansPage, lireSite, lireSpecification, siteOfficiel } from "./sites";
import { elements, type Polygones } from "./sources";
import type { ElementOsm, Fiche, Horaires, LieuTourisme, Suivi } from "./types";

const JOUR = "2027-03-10";

describe("lireHoraires", () => {
  const lit = (texte: string) => lireHoraires(texte, JOUR);

  it.each([
    ["Toute l'année du lundi au vendredi de 11h à 20h.", "Mo-Fr 11:00-20:00"],
    ["Ouvert tous les jours, 24h/24.", "Mo-Su 00:00-24:00"],
    ["Du mar. au ven. de 12h à 14h et de 19h30 à 22h, le sam. de 19h à 1h. Fermé le lundi.", "Tu-Fr 12:00-14:00,19:30-22:00; Sa 19:00-01:00"],
    ["Ouvert tous les jours de 7h à 19h (jusqu'à 20h l'été).", "Mo-Su 07:00-19:00"],
    ["Toute l'année : ouvert tous les jours de 10h à 18h30 sauf les lundis.", "Tu-Su 10:00-18:30"],
    ["Toute l'année le lundi de 12h à 18h. Fermé du 1er au 25 août.", "Mo 12:00-18:00; Aug 01-Aug 25 off"],
    ["Midi : du lundi au vendredi de 12h à 14h\nSoir : du lundi au jeudi de 19h à 22h", "Mo-Th 12:00-14:00,19:00-22:00; Fr 12:00-14:00"],
    ["Du 01/03 au 31/10 du mardi au samedi de 13h à 18h. Du 01/11 au 28/02 du mardi au vendredi de 13h à 18h.", "Mar 01-Oct 31 Tu-Sa 13:00-18:00; Nov 01-Feb 28 Tu-Fr 13:00-18:00"],
    ["Du 01/01 au 31/12, tous les jours. Lundi, Mardi : 12h à 14h30 Mercredi au dimanche : 12h à 23h", "Mo,Tu 12:00-14:30; We-Su 12:00-23:00"],
  ])("%s", (texte, attendu) => expect(lit(texte)).toBe(attendu));

  it.each([
    "Toute l'année.",
    "Du lundi au vendredi.",
    "Ouvert tous les jours sur réservation.",
    "Du lundi au vendredi, midi et soir.",
    "Le mardi à partir de 15h30.",
    "Du mardi au samedi de 10h à 18h. Fermé le mardi.",
    "Du 03/08 au 24/08/2026 du lundi au samedi de 19h à 21h30.",
    "Toute l'année de 10h à 20h.",
    "Chaque 1er jeudi du mois de 18h30 à 20h30",
    "Du lundi au samedi de 10h30 à 20h, nocturne le jeudi jusqu'à 21h30.",
    "Fermé temporairement",
    "",
  ])("ne devine pas : %s", (texte) => expect(lit(texte)).toBeNull());
});

describe("horaires OpenStreetMap", () => {
  it("corrige les écritures claires", () => {
    expect(normaliserOsm("24/7 open")).toBe("24/7");
    expect(normaliserOsm("Lu-Ve 06:00-22:00, Sa-Di 08:00-20:00")).toBe("Mo-Fr 06:00-22:00, Sa-Su 08:00-20:00");
    expect(semaine(normaliserOsm("Fr 15:00-24:30"), JOUR)).toEqual([[6660, 7230]]);
  });

  it("suit la saison et saute les semaines de jours fériés", () => {
    const parc = "Oct-Mar 08:00-19:00; Apr-Sep 08:00-22:00";
    expect(semaine(parc, "2027-01-20")![0]).toEqual([480, 1140]);
    expect(semaine(parc, "2027-06-15")![0]).toEqual([480, 1320]);
    expect(semaineOrdinaire("2026-12-24")).toEqual(new Date(2027, 0, 4));
    expect(semaineOrdinaire("2027-05-06")).toEqual(new Date(2027, 4, 10));
  });

  it("ne décale rien la semaine du changement d'heure", () =>
    expect(semaine("Su 10:00-18:00", "2027-10-28")).toEqual([[9240, 9720]].map(([a, b]) => [a, b])));

  it("n'étend pas à chaque semaine un rendez-vous mensuel", () => expect(semaine("Sa[2] 08:00-18:00", JOUR)).toBeNull());
});

describe("une nuit qui finit le lendemain", () => {
  it("n'est pas coupée à minuit par l'horaire du jour suivant", () => {
    const nuit = (h: string, jour: number) => semaine(h, JOUR)!.filter(([a]) => Math.floor(a / 1440) === jour).map(([a, b]) => [a % 1440, b - jour * 1440]);
    expect(nuit("Su-We 18:30-01:00; Th-Sa 18:30-03:00", 2)).toEqual([[1110, 1500]]);
    expect(nuit("Mo-Sa 18:00-01:00; Su off; PH off", 5)).toEqual([[1080, 1500]]);
    // A day named twice: the last rule is right about it.
    expect(nuit("Mo-Su 10:00-20:00; Th 10:00-15:00", 3)).toEqual([[600, 900]]);
    for (const h of ["24/7", "Mo-Su 10:00-20:00", "Jan-Mar Mo-Fr 10:00-12:00; Sa 10:00-12:00"]) expect(sansCoupure(h)).toBe(h);
  });

  it("garde le midi quand une autre règle donne le soir", () => {
    const lundi = (h: string) => semaine(h, JOUR)!.filter(([a]) => a < 1440);
    expect(lundi("Mo-Sa 12:00-14:30; Mo-Su 19:00-22:30")).toEqual([[720, 870], [1140, 1350]]);
    expect(lundi("Mo-Fr 14:00-19:00; Mo-Tu 09:00-13:00")).toEqual([[540, 780], [840, 1140]]);
    // Hours that touch or overlap replace the first ones, as the notation says.
    expect(lundi("Mo-Su 10:00-24:00; Mo 10:00-01:00")).toEqual([[600, 1500]]);
  });

  it("ne lit pas un jour entier dans une plage sans durée", () => {
    expect(semaine("Fr 13:45-13:45, 17:00-19:00", JOUR)).toEqual([[4 * 1440 + 1020, 4 * 1440 + 1140]]);
    expect(semaine("Fr 00:00-00:00", JOUR)).toEqual([[4 * 1440, 5 * 1440]]);
  });
});

describe("choisir", () => {
  const h = (nom: string, osm: string, du: string | null, modifie?: string): Horaires => ({ osm, du, modifie, source: { nom, url: "https://exemple.fr", date: du, lu_le: JOUR } });
  const [a, b] = ["Mo-Fr 09:00-18:00", "Mo-Fr 10:00-19:00"];
  const nom = (c: ReturnType<typeof choisir>) => [c?.horaires.source.nom, c?.aVerifier];

  it("prend la plus récente des sources datées", () => {
    expect(nom(choisir([h("osm", a, "2025-01-01"), h("office", b, "2026-01-01")], JOUR))).toEqual(["office", false]);
    expect(nom(choisir([h("osm", a, "2026-06-01"), h("office", b, "2026-01-01")], JOUR))).toEqual(["osm", false]);
  });
  it("écarte une source sans date qui n'a pas bougé depuis", () =>
    expect(nom(choisir([h("osm", a, null, "2023-01-01"), h("office", b, "2026-01-01")], JOUR))).toEqual(["office", false]));
  it("signale ce qu'aucune date ne tranche", () =>
    expect(nom(choisir([h("osm", a, null, "2026-05-01"), h("office", b, "2026-01-01")], JOUR))).toEqual(["osm", true]));
  it("ne voit pas de contradiction dans deux écritures du même horaire", () =>
    expect(nom(choisir([h("osm", a, null, "2026-05-01"), h("office", "Mo,Tu,We,Th,Fr 09:00-18:00", "2026-01-01")], JOUR))).toEqual(["osm", false]));
  it("passe une source illisible", () => expect(nom(choisir([h("osm", '"sur rendez-vous"', null), h("office", b, "2026-01-01")], JOUR))).toEqual(["office", false]));
});

// ── The update ─────────────────────────────────────────────────────────────

const carre = [[[4.7, 45.7], [4.9, 45.7], [4.9, 45.8], [4.7, 45.8], [4.7, 45.7]]];
const POLYGONES = [{ geometry: { type: "Polygon", coordinates: carre }, properties: { insee: "69381" } }] as unknown as Polygones;
const element = (id: number, t: Record<string, string>, plus: Partial<ElementOsm> = {}): ElementOsm => ({
  ref: `node/${id}`, nom: t.name ?? "", t, position: { lat: 45.76 + id / 100, lng: 4.83 }, modifie: "2026-01-01", ...plus,
});
const BAR = { name: "Le Zinc", amenity: "bar", opening_hours: "Mo-Fr 17:00-23:00", phone: "+33 4 00 00 00 00" };

function guide(modifier: (f: Fiche, s: Suivi) => void = () => {}): Guide {
  const fiche: Fiche = {
    id: "osm-node-1", nom: "Le Zinc", slug: "le-zinc", type: "bar", genres: [], adresse: "1 rue Neuve, 69001 Lyon", arrondissement: "1er", commune: "Lyon",
    coordonnees: { lat: 45.77, lng: 4.83 }, horaires_osm: BAR.opening_hours, horaires_texte: null, ouvertures: null, site_web: null, instagram: null,
    telephone: BAR.phone, acces_fauteuil: null, terrasse: null, wifi: null, cuisine: [], happy_hours_osm: null,
    sources: [{ nom: "OpenStreetMap", url: "https://www.openstreetmap.org/node/1", date: null }], date_maj: "2026-12-24",
  };
  const suivi: Suivi = { osm: { ref: "node/1", t: BAR, modifie: "2026-01-01" }, ecrit: { horaires_osm: BAR.opening_hours, telephone: BAR.phone } };
  modifier(fiche, suivi);
  return { soir: [fiche], jour: [], redirections: { "vieux-zinc": "le-zinc" }, fermes: [], aRelire: [], suivi: { vus: ["node/1"], fiches: { [fiche.id]: suivi } } };
}
const lectures = (osm: ElementOsm[] | null, plus: Partial<Lectures> = {}): Lectures => ({
  osm: osm && new Map(osm.map((e) => [e.ref, e])), relus: osm && new Map(), tourisme: null, piscines: null, polygones: POLYGONES, sites: new Map(), sirene: new Map(), ...plus,
});

describe("mettreAJour", () => {
  it("ne change rien quand la source n'a pas changé, d'une exécution à l'autre", () => {
    const un = mettreAJour(guide(), lectures([element(1, BAR)]), JOUR);
    expect(un.bilan).toEqual({ avant: 1, nouveaux: [], fermes: [], modifies: [] });
    expect(un.soir[0].horaires_source).toMatchObject({ nom: "OpenStreetMap", lu_le: JOUR });
    const deux = mettreAJour({ ...un, aRelire: un.aRelire }, lectures([element(1, BAR)]), "2027-03-17");
    expect(deux.soir).toEqual(un.soir);
    expect(deux.suivi).toEqual(un.suivi);
  });

  it("reprend un nouvel horaire et le date", () => {
    const { soir, bilan } = mettreAJour(guide(), lectures([element(1, { ...BAR, opening_hours: "Tu-Sa 18:00-02:00", "check_date:opening_hours": "2027-03-01" })]), JOUR);
    expect(soir[0]).toMatchObject({ horaires_osm: "Tu-Sa 18:00-02:00", date_maj: "2027-03-01", horaires_source: { date: "2027-03-01", lu_le: JOUR } });
    expect(soir[0].ouvertures).toHaveLength(5);
    expect(bilan.modifies).toEqual([{ slug: "le-zinc", champs: ["horaires"] }]);
  });

  it("n'écrase jamais une correction faite à la main", () => {
    const g = guide((f) => Object.assign(f, { horaires_osm: "Mo 10:00-12:00", telephone: "corrigé" }));
    const { soir } = mettreAJour(g, lectures([element(1, { ...BAR, opening_hours: "24/7", phone: "autre" })]), JOUR);
    expect(soir[0]).toMatchObject({ horaires_osm: "Mo 10:00-12:00", telephone: "corrigé", date_maj: "2026-01-01" });
  });

  it("rend la main à la source après la fin d'un horaire vérifié", () => {
    const g = guide((f) => Object.assign(f, { horaires_osm: "Mo 10:00-12:00", horaires_source: { nom: "x", url: "x", date: null, lu_le: "2026-12-24", jusquau: "2027-03-01" } }));
    expect(mettreAJour(g, lectures([element(1, BAR)]), JOUR).soir[0].horaires_osm).toBe(BAR.opening_hours);
  });

  it("garde tout quand la source est en panne", () => {
    const { soir, bilan, aRelire } = mettreAJour(guide(), lectures(null), JOUR);
    expect(soir[0].horaires_osm).toBe(BAR.opening_hours);
    expect(bilan.fermes).toEqual([]);
    expect(aRelire).toEqual([]);
  });

  it("retire un lieu signalé fermé, et ses redirections", () => {
    const r = mettreAJour(guide(), lectures([element(1, { name: "Le Zinc", "disused:amenity": "bar" })]), JOUR);
    expect(r.soir).toEqual([]);
    expect(r.fermes[0]).toMatchObject({ slug: "le-zinc", source: "OpenStreetMap", refs: ["node/1"], date: JOUR });
    expect(r.redirections).toEqual({});
    expect(r.suivi.fiches).toEqual({});
  });

  it("ne retire pas un lieu supprimé de la carte, il le signale", () => {
    const r = mettreAJour(guide(), lectures([]), JOUR);
    expect(r.soir).toHaveLength(1);
    expect(r.aRelire[0]).toMatchObject({ slug: "le-zinc", motif: "supprimé d'OpenStreetMap" });
  });

  it("laisse à une personne le retrait d'un incontournable", () => {
    const r = mettreAJour(guide((f) => Object.assign(f, { visite: {} })), lectures([element(1, { "disused:amenity": "bar" })]), JOUR);
    expect(r.soir).toHaveLength(1);
    expect(r.aRelire).toHaveLength(1);
  });

  it("ne croit pas le registre seul contre la carte", () => {
    const sirene = new Map([["osm-node-1", { lu_le: JOUR, etat: "ferme" as const, siret: "1", fermeture: "2026-06-01" }]]);
    const r = mettreAJour(guide(), lectures([element(1, BAR)], { sirene }), JOUR);
    expect(r.soir).toHaveLength(1);
    expect(r.aRelire[0].motif).toContain("registre");
    const seul = mettreAJour(guide((_, s) => delete s.osm), lectures(null, { sirene }), JOUR);
    expect(seul.fermes[0].source).toBe("Répertoire SIRENE");
  });

  it("ajoute un lieu nouveau une seule fois, et jamais un lieu fermé", () => {
    const nouveau = element(2, { name: "Le Comptoir", amenity: "pub", opening_hours: "Mo-Su 18:00-01:00" });
    const un = mettreAJour(guide(), lectures([element(1, BAR), nouveau]), JOUR);
    expect(un.bilan.nouveaux).toEqual(["le-comptoir"]);
    expect(un.soir[1]).toMatchObject({ id: "osm-node-2", genres: ["pub"], commune: "Lyon", horaires_osm: "Mo-Su 18:00-01:00", horaires_source: { nom: "OpenStreetMap" } });
    expect(mettreAJour(un, lectures([element(1, BAR), nouveau]), JOUR).bilan.nouveaux).toEqual([]);
    const ferme = { id: "x", slug: "le-comptoir", nom: "Le Comptoir", raison: "", source: "", url: "", refs: ["node/2"], date: JOUR };
    expect(mettreAJour({ ...guide(), fermes: [ferme] }, lectures([element(1, BAR), nouveau]), JOUR).bilan.nouveaux).toEqual([]);
  });

  it("ajoute Villeurbanne, sans les commerces oubliés sur la carte", () => {
    const la = { position: { lat: 45.77, lng: 4.92 } };
    const r = mettreAJour(guide(), lectures([
      element(1, BAR),
      element(2, { name: "Parc Test", leisure: "park", "addr:housenumber": "1", "addr:street": "Rue Test" }, { ...la, modifie: "2015-01-01" }),
      element(3, { name: "Fournil", shop: "bakery", opening_hours: "Mo-Sa 07:00-19:00" }, { position: { lat: 45.775, lng: 4.92 }, modifie: "2015-01-01" }),
    ], { piscines: [{ genre: "parc", nom: "Parc Test", position: la.position, horaires: "Oct-Mar 08:00-19:00; Apr-Sep 08:00-22:00", date: "2022-06-07" }] }), JOUR);
    expect(r.jour).toMatchObject([{ nom: "Parc Test", adresse: "1 Rue Test, 69100 Villeurbanne", commune: "Villeurbanne", arrondissement: null, genre: "parc", horaires_source: { nom: "Métropole de Lyon", date: "2022-06-07" } }]);
    expect(r.jour[0].ouvertures?.[0]).toEqual([480, 1140]);
  });

  it("retrouve un lieu redessiné sous un autre numéro", () => {
    const r = mettreAJour(guide(), lectures([element(9, BAR, { position: { lat: 45.7701, lng: 4.83 } })]), JOUR);
    expect(r.bilan.nouveaux).toEqual([]);
    expect(r.soir[0].sources[0].url).toBe("https://www.openstreetmap.org/node/9");
    expect(r.aRelire).toEqual([]);
  });

  it("complète par l'office du tourisme, puis par le site officiel", () => {
    const p = { nom: "Le Zinc", datemaj: "2026-11-02", theme: [], ouvertureenclair: "Du lundi au vendredi de 11h à 20h.", idsitra: 7 };
    const office: LieuTourisme = { id: "apidae-7", nom: "Le Zinc", p, position: { lat: 45.77, lng: 4.83 } };
    const sansHoraires = guide((f, s) => {
      f.horaires_osm = null;
      delete s.ecrit.horaires_osm;
      s.osm = { ref: "node/1", t: { name: "Le Zinc", amenity: "bar" }, modifie: null };
    });
    const nu = element(1, { name: "Le Zinc", amenity: "bar" });
    const r = mettreAJour(sansHoraires, lectures([nu], { tourisme: new Map([[office.id, office]]) }), JOUR);
    expect(r.soir[0]).toMatchObject({ horaires_osm: "Mo-Fr 11:00-20:00", horaires_source: { nom: "ONLYLYON Tourisme", date: "2026-11-02" } });
    const site = { lu_le: JOUR, statut: "horaires" as const, horaires: "Sa 10:00-12:00", url: "https://www.lezinc.fr/horaires" };
    const s = mettreAJour(sansHoraires, lectures([nu], { sites: new Map([["osm-node-1", site]]) }), JOUR);
    expect(s.soir[0].horaires_source).toEqual({ nom: "lezinc.fr", url: site.url, date: null, lu_le: JOUR });
    const panne = new Map([["osm-node-1", { lu_le: "2027-04-10", statut: "panne" as const }]]);
    expect(mettreAJour(s, lectures([nu], { sites: panne }), "2027-04-10").soir[0].horaires_osm).toBe("Sa 10:00-12:00");
  });
});

describe("ce que le guide met en doute", () => {
  const SITE = "https://www.lezinc.fr/";
  const avecSite = (plus: (f: Fiche, s: Suivi) => void = () => {}) => guide((f, s) => { f.site_web = SITE; s.ecrit.site_web = SITE; plus(f, s); });
  const lire = (horaires: string) => new Map([["osm-node-1", { lu_le: JOUR, statut: "horaires" as const, horaires, url: `${SITE}infos` }]]);
  const osm = [element(1, { ...BAR, website: SITE })];

  it("mesure l'écart entre deux horaires, et ne compte pas moins d'une heure", () => {
    expect(ecart("Mo-Fr 17:00-23:00", "Mo,Tu,We,Th,Fr 17:00-23:00", JOUR)).toBe(0);
    expect(ecart("Mo-Fr 17:00-23:00", "Mo-Fr 17:30-23:00", JOUR)).toBe(30);
    expect(ecart("Mo-Fr 17:00-23:00", "Tu-Fr 17:00-23:00", JOUR)).toBe(360);
    expect(ecart("Su 22:00-02:00", "Su 22:00-24:00", JOUR)).toBe(120);
    expect(ecart("Mo-Fr 17:00-23:00", '"sur rendez-vous"', JOUR)).toBeNull();
  });

  it("ne compte pas les jours de fête, que beaucoup de sites écrivent dans la semaine", () => {
    // 25 December 2026 is a Friday, 1 January 2027 too.
    expect([...joursSpeciaux("2026-12-25")].sort()).toEqual([3, 4]);
    expect([...joursSpeciaux("2026-12-28")].sort()).toEqual([3, 4]);
    expect([...joursSpeciaux("2027-03-10")]).toEqual([]);
    const [usuel, noel] = ["Mo-Su 10:00-02:00", "Mo-We,Sa,Su 10:00-02:00; Th 10:00-15:00; Fr 18:00-02:00"];
    expect(ecart(usuel, noel, JOUR)).toBe(660);
    expect(ecart(usuel, noel, JOUR, joursSpeciaux("2026-12-25"))).toBe(0);
    expect(ecart("Mo off; Tu-Su 10:00-02:00", noel, JOUR, joursSpeciaux("2026-12-25"))).toBe(960);
  });

  it("garde l'horaire affiché et le dit à confirmer quand le site du lieu en donne un autre", () => {
    const r = mettreAJour(avecSite(), lectures(osm, { sites: lire("Tu-Sa 18:00-24:00") }), JOUR);
    expect(r.soir[0]).toMatchObject({ horaires_osm: BAR.opening_hours, horaires_site: { url: `${SITE}infos`, lu_le: JOUR } });
    expect(r.aRelire).toEqual([expect.objectContaining({ slug: "le-zinc", genre: "horaires", montree: true, motif: expect.stringContaining("Tu-Sa 18:00-24:00") })]);
    const suite = mettreAJour(r, lectures(osm, { sites: lire(BAR.opening_hours) }), "2027-03-17");
    expect([suite.soir[0].horaires_site, suite.aRelire]).toEqual([undefined, []]);
  });

  it("compare aussi un horaire corrigé à la main, et se tait quand une personne a tranché", () => {
    const main = avecSite((f) => { f.horaires_osm = "Mo-Su 10:00-20:00"; });
    const lu = lectures(osm, { sites: lire("Tu-Sa 18:00-24:00") });
    expect(mettreAJour(main, lu, JOUR).soir[0]).toMatchObject({ horaires_osm: "Mo-Su 10:00-20:00", horaires_site: { lu_le: JOUR } });
    const tranche = { ...main, decisions: { ...SANS_DECISION, horaires: { "le-zinc": "Tu-Sa 18:00-24:00" } } };
    expect(mettreAJour(tranche, lu, JOUR).soir[0].horaires_site).toBeUndefined();
    // The site changed since: the decision was about something else.
    expect(mettreAJour(tranche, lectures(osm, { sites: lire("Tu-Sa 19:00-24:00") }), JOUR).soir[0].horaires_site).toBeDefined();
  });

  it("masque un lien perdu sans l'effacer, et le rend quand il revient ou qu'une personne l'accepte", () => {
    const liens = new Map([["osm-node-1", { url: SITE, lu_le: JOUR, motif: "jeux" as const, depuis: JOUR, masque: true as const }]]);
    const r = mettreAJour(avecSite(), lectures(osm, { liens }), JOUR);
    expect(r.soir[0]).toMatchObject({ site_web: SITE, site_masque: "jeux" });
    expect(r.aRelire[0]).toMatchObject({ genre: "lien", motif: "son site montre des jeux d'argent" });
    expect(mettreAJour(r, lectures(null), "2027-03-17").soir[0].site_masque).toBe("jeux");
    const bon = new Map([["osm-node-1", { url: SITE, lu_le: "2027-04-07" }]]);
    expect(mettreAJour(r, lectures(osm, { liens: bon }), "2027-04-07").soir[0].site_masque).toBeUndefined();
    const accepte = { ...r, decisions: { ...SANS_DECISION, liens: { "le-zinc": SITE } } };
    expect(mettreAJour(accepte, lectures(osm), JOUR).soir[0].site_masque).toBeUndefined();
    const fini = new Map([["osm-node-1", { url: SITE, lu_le: JOUR, doute: FERMETURE }]]);
    expect(mettreAJour(avecSite(), lectures(osm, { liens: fini }), JOUR).aRelire[0]).toMatchObject({ genre: "carte", motif: FERMETURE });
    // A domain accepted by a person counts at the next run, before the link is read again.
    const demenage = mettreAJour(avecSite(), lectures(osm, { liens: new Map([["osm-node-1", { url: SITE, lu_le: JOUR, motif: "ailleurs" as const, detail: "www.nouveau.fr", depuis: JOUR, masque: true as const }]]) }), JOUR);
    expect(demenage.soir[0].site_masque).toBe("ailleurs");
    const connu = mettreAJour({ ...demenage, decisions: { ...SANS_DECISION, domaines: { "nouveau.fr": "vu" } } }, lectures(osm), JOUR);
    expect([connu.soir[0].site_masque, connu.aRelire]).toEqual([undefined, []]);
    const ailleurs = [element(1, { ...BAR, website: "https://zinc-lyon.fr/" })];
    expect(mettreAJour(r, lectures(ailleurs), JOUR).soir[0]).toMatchObject({ site_web: "https://zinc-lyon.fr/" });
    expect(mettreAJour(r, lectures(ailleurs), JOUR).soir[0].site_masque).toBeUndefined();
  });

  it("signale la fermeture du registre sur la fiche, sauf si le lieu a été vu ouvert depuis", () => {
    const registre = new Map([["osm-node-1", { siret: "12345678900011", etat: "ferme" as const, fermeture: "2026-10-01", lu_le: JOUR }]]);
    const r = mettreAJour(guide(), lectures([element(1, BAR)], { sirene: registre }), JOUR);
    expect(r.soir[0].fermeture_signalee).toEqual({ date: "2026-10-01", url: expect.stringContaining("12345678900011") });
    expect(r.aRelire[0].genre).toBe("fermeture");
    const vu = mettreAJour(guide(), lectures([element(1, { ...BAR, check_date: "2027-01-05" })], { sirene: registre }), JOUR);
    const dit = mettreAJour({ ...r, decisions: { ...SANS_DECISION, ouverts: { "le-zinc": "2027-03-01" } } }, lectures([element(1, BAR)]), JOUR);
    for (const x of [mettreAJour(vu, lectures(null), JOUR), dit]) expect([x.soir[0].fermeture_signalee, x.aRelire]).toEqual([undefined, []]);
  });
});

describe("les lieux les plus montrés", () => {
  it("sont ceux que les listes du site donnent d'abord", () => {
    const lire = (nom: string) => JSON.parse(readFileSync(new URL(`../../data/${nom}.json`, import.meta.url), "utf-8")) as Fiche[];
    const fiches = [...lire("lieux"), ...lire("adresses")];
    const montrees = plusMontrees(fiches);
    expect(montrees.size).toBeLessThan(700);
    for (const univers of ["sortir", "manger", "culture", "patrimoine", "loisirs"] as const) {
      const { lieux } = filterGuide(getGuide(), parseFilters(new URLSearchParams({ univers })), 0);
      // A place or two may differ at the edge: this order only says which hours are read first.
      expect(lieux.slice(0, 48).filter(({ lieu }) => !montrees.has(lieu.slug)).length, univers).toBeLessThanOrEqual(2);
    }
  });
});

describe("le rangement des lieux", () => {
  type T = Record<string, string>;
  const osm = (t: T) => (UNIVERS_OSM.find(([, , f]) => (f as (t: T) => unknown)(t)) ?? []).slice(0, 2).join("/");
  const office = (nom: string, type: string, descrcourtfr = "", theme = "Culture & Musées") => (APIDAE_UNIVERS({ nom, type, descrcourtfr, theme: [theme] }) ?? []).join("/");

  it("range une table d'après ce qu'elle est, pas d'après son menu", () => {
    const menu = { "diet:vegetarian": "yes" };
    expect(osm({ amenity: "restaurant", ...menu })).toBe("manger/restaurant");
    expect(osm({ amenity: "fast_food", ...menu })).toBe("manger/restauration-rapide");
    expect(osm({ amenity: "cafe", "diet:vegan": "only" })).toBe("manger/cafe");
    expect(osm({ amenity: "restaurant" })).toBe("");
    expect([vegetarien(menu), vegetarien({ "diet:vegetarian": "no" }), vegetarien({})]).toEqual([true, null, null]);
  });

  it("sépare la danse, l'arcade et les commerces", () => {
    expect(osm({ leisure: "dance" })).toBe("loisirs/danse");
    expect(osm({ leisure: "amusement_arcade" })).toBe("loisirs/salle-de-jeux");
    expect(osm({ shop: "sports", sport: "skateboard" })).toBe("");
  });

  it("ne prend pas une boutique pour un musée", () => {
    expect(office("Boutique Opinel", "COMMERCE_ET_SERVICE")).toBe("shopping/boutique");
    expect(office("La BF15", "EQUIPEMENT", "Un espace d'art contemporain")).toBe("culture/galerie");
    expect(office("Musée des Beaux-Arts", "PATRIMOINE_CULTUREL")).toBe("culture/musee");
    expect(office("Parc Sisley", "PATRIMOINE_CULTUREL", "", "Activités, Loisirs et Bien-être")).toBe("nature/parc");
  });

  it("lit les genres du soir", () => {
    const genres = (t: T) => genresNuit({ t }, [], undefined);
    expect(genres({ name: "Strip Club", amenity: "bar" })).toEqual(["strip-club"]);
    expect(genres({ name: "Darts Club", amenity: "bar", opening_hours: "Mo-Su 18:00-23:00" })).toEqual([]);
    expect(genres({ name: "Barrio Club", amenity: "bar", opening_hours: "Tu-Sa 20:00-04:00" })).toEqual(["club"]);
    expect([estBar({ amenity: "bar" }), estBar({ amenity: "bar", shop: "beauty" })]).toEqual([true, false]);
  });

  it("date une fiche par sa source la plus récente", () => {
    const sources = [{ date: "2025-05-02" }, { date: null }, { date: "2022-11" }];
    expect(dateSource({ sources })).toBe("2025-05-02");
    expect(dateSource({ sources, horaires_source: { date: "2026-01-03" } }, "2025-12-31")).toBe("2026-01-03");
    expect(dateSource({ sources: [{ date: null }] })).toBeNull();
  });
});

it("refuse d'écrire au-delà de 5 %", () => {
  const n = (k: number) => Array.from({ length: k }, (_, i) => `${i}`);
  const bilan = (m: number, f: number, plus: number) => ({ avant: 100, nouveaux: n(plus), fermes: n(f), modifies: n(m).map((slug) => ({ slug, champs: [] })) });
  expect(refus(bilan(4, 1, 5))).toBeNull();
  expect(refus(bilan(4, 2, 0))).toContain("5 %");
  expect(refus(bilan(0, 0, 6))).toContain("nouveaux");
});

it("ne garde pas le nom des contributeurs, et refuse une réponse incomplète", () => {
  const e = { type: "node", id: 1, lat: 45.7, lon: 4.8, timestamp: "2026-02-03T10:00:00Z", user: "quelqu'un", uid: 5, tags: { name: "X" } };
  expect(JSON.stringify(elements({ elements: [e] }))).not.toContain("quelqu'un");
  expect(() => elements({ elements: [e], remark: "runtime error: timeout" })).toThrow("incomplète");
  expect(champs({ osm: { ref: "node/1", modifie: null, t: { website: "https://www.yelp.fr/biz/x" } }, ecrit: {} }, {}, JOUR).site_web).toBeNull();
});

// ── Official sites ─────────────────────────────────────────────────────────

const ICI = { adresse: "12 rue Mercière, 69002 Lyon" };
const page = (corps: string, ld?: unknown) => ({ html: `<html><body>${ld ? `<script type="application/ld+json">${JSON.stringify(ld)}</script>` : ""}${corps}</body></html>` });
const spec = (dayOfWeek: unknown, opens: string, closes: string) => ({ "@type": "OpeningHoursSpecification", dayOfWeek, opens, closes });

describe("sites officiels", () => {
  it("lit schema.org", () => {
    expect(lireSpecification([spec(["Monday", "https://schema.org/Tuesday"], "18:00", "02:00"), spec("Sunday", "00:00", "00:00")])).toBe("Mo,Tu 18:00-02:00");
    expect(lireSpecification([spec("Lundi", "10:00", "12:00")])).toBeNull();
  });

  it("choisit la bonne adresse d'une enseigne, ou aucune", () => {
    const lieu = (rue: string, opens: string) => ({ "@type": "Restaurant", address: { streetAddress: rue, postalCode: "69002", addressLocality: "Lyon" }, openingHoursSpecification: [spec("Friday", opens, "23:00")] });
    expect(horairesDansPage(page("", [lieu("3 quai Tilsitt", "10:00"), lieu("12, rue Mercière", "11:00")]), ICI, JOUR)).toBe("Fr 11:00-23:00");
    expect(horairesDansPage(page("", [lieu("3 quai Tilsitt", "10:00")]), ICI, JOUR)).toBeNull();
  });

  it("écarte l'horaire par défaut des logiciels", () =>
    expect(["Mo-Su 09:00-17:00", "Mo,Tu,We,Th,Fr,Sa,Su 09:00-17:00"].map((openingHours) => horairesDansPage(page("12 rue Mercière 69002 Lyon", { openingHours }), ICI, JOUR))).toEqual([null, null]));

  it("écarte ce que des pages réelles ont fait lire de travers", () => {
    // Meals, and a season: neither is the ordinary week.
    expect(lireSpecification([{ ...spec("Monday", "06:00", "10:00"), name: "Petit déjeuner" }])).toBeNull();
    expect(lireSpecification([{ ...spec("Monday", "06:00", "10:00"), description: "Petit déjeuner" }])).toBeNull();
    const datee = (validThrough: string) => lireSpecification([spec("Sunday", "11:00", "17:00"), { ...spec("Friday", "11:30", "22:30"), validFrom: "2027-01-01", validThrough }]);
    expect([datee("2027-06-30"), datee("2027-01-01")]).toEqual([null, "Su 11:00-17:00"]);

    const lit = (corps: string, jsonLd?: object) => horairesDansPage(page(`<p>12 rue Mercière, 69002 Lyon</p>${corps}`, jsonLd), ICI, JOUR);
    const tableau = "<p>Horaires</p><p>Du lundi au samedi : 12h – 19h</p><p>Dimanche : 11h – 19h</p>";
    expect(lit(tableau, { openingHours: "Mo-Fr 11:00-18:00; Sa,Su 10:00-19:00" })).toBeNull();
    expect(lit(tableau, { openingHours: "Mo-Sa 12:00-19:00; Su 11:00-19:00" })).toBe("Mo-Sa 12:00-19:00; Su 11:00-19:00");
    expect(lit("", { openingHours: ["Mo-Sa 11:30-14:30", "Mo-Sa 18:00-23:00", "Mo-Su 18:30-22:00"] })).toBeNull();
    expect(lit("", { openingHours: ["Mo-Sa 11:30-14:30", "Mo-Sa 18:00-23:00"] })).toBe("Mo-Sa 11:30-14:30, Mo-Sa 18:00-23:00");
    expect(lit("<p>Horaires des visites</p><p>Du lundi au vendredi</p><p>10h – 14h</p>")).toBeNull();
    expect(lit("<p>Ouvert</p><p>7j/7</p><p>De 11h00 à 14h30</p><p>&amp;</p><p>De 18h00 à 23h00</p>")).not.toBe("Mo-Su 11:00-14:30");
    expect(lit(`<p>Notre salle a définitivement fermé.</p>${tableau}`)).toBeNull();
    expect(siteOfficiel("https://www.privateaser.com/lieu/1-x")).toBeNull();
  });

  it("lit un tableau de jours et d'heures", () => {
    const corps = `<p>12 rue Mercière, 69002 Lyon</p><h3>Horaires d'ouverture</h3><table><tr><td>Lundi</td><td>Fermé</td></tr><tr><td>Mardi – Vendredi</td><td>12h00 – 14h00</td></tr><tr><td>Samedi</td><td>19h – 23h30</td></tr><tr><td>Dimanche</td><td>fermé</td></tr></table>`;
    expect(horairesDansPage(page(corps), ICI, JOUR)).toBe("Tu-Fr 12:00-14:00; Sa 19:00-23:30");
    expect(horairesDansPage(page(corps.replace("12 rue Mercière, 69002", "4 rue Basse, 75011")), ICI, JOUR)).toBeNull();
  });

  it("laisse les horaires du téléphone et ceux qui se contredisent", () => {
    expect(blocsHoraires(["Horaires du service client par téléphone", "Du lundi au vendredi de 9h à 18h"])).toEqual([]);
    const deux = "<p>12 rue Mercière</p><p>Horaires</p><p>Du mardi au samedi de 10h à 19h</p><p>x</p><p>x</p><p>x</p><p>Horaires</p><p>Du mardi au samedi de 11h à 19h</p>";
    expect(horairesDansPage(page(deux), ICI, JOUR)).toBeNull();
  });

  it("n'interroge ni plateforme ni site de la ville", () => {
    for (const u of ["https://www.facebook.com/x", "https://maps.google.fr/x", "https://www.instagram.com/x", "https://www.yelp.fr/x", "https://www.tripadvisor.fr/x", "https://www.lyon.fr/lieu/x", "pas une adresse"])
      expect(siteOfficiel(u)).toBeNull();
    expect(siteOfficiel("https://www.lezinc.fr")).toBe("https://www.lezinc.fr");
  });

  const reponse = (corps: string, status = 200, entetes: Record<string, string> = {}) => new Response(corps, { status, headers: { "content-type": "text/html", ...entetes } });
  const lire = (routes: Record<string, () => Response>) => {
    const appels = vi.fn(async (url: string) => (routes[url] ?? (() => reponse("", 404)))());
    const client = creerClient({ fetch: appels as unknown as typeof fetch, attendre: async () => {} });
    return { appels, lu: lireSite(client, { ...ICI, site: "https://a.fr/" }, JOUR) };
  };

  it("respecte robots.txt, y compris après une redirection", async () => {
    const { appels, lu } = lire({
      "https://a.fr/": () => reponse("", 301, { location: "https://b.fr/" }),
      "https://b.fr/robots.txt": () => reponse("User-agent: *\nDisallow: /"),
    });
    expect(await lu).toMatchObject({ statut: "refus" });
    expect(appels).not.toHaveBeenCalledWith("https://b.fr/", expect.anything());
  });

  it("respecte la réserve de fouille et n'insiste pas après un refus", async () => {
    expect(await lire({ "https://a.fr/": () => reponse("x", 200, { "tdm-reservation": "1" }) }).lu).toMatchObject({ statut: "refus" });
    const { appels, lu } = lire({ "https://a.fr/": () => reponse("", 403) });
    expect(await lu).toMatchObject({ statut: "refus" });
    expect(appels).toHaveBeenCalledTimes(2);
  });

  it("ne croit pas un domaine revendu", async () => {
    const { lu } = lire({
      "https://a.fr/": () => reponse("", 302, { location: "https://casino.example/" }),
      "https://casino.example/": () => reponse("<p>Horaires</p><p>Du lundi au samedi de 10h à 19h</p>"),
    });
    expect(await lu).toMatchObject({ statut: "rien", detail: "renvoie vers casino.example" });
  });
});

it("what a person put right in the guide stays when the sources repeat their mistake", () => {
  const lire = <T>(nom: string) => JSON.parse(readFileSync(new URL(`../../data/${nom}.json`, import.meta.url), "utf-8")) as T;
  const slugs = ["le-croiseur", "aperousse", "le-selcius", "fiston", "la-pure", "pathe-bellecour", "chez-carlo-gerland", "octopus", "ugc-part-dieu"];
  const jour = lire<Fiche[]>("adresses").filter((f) => slugs.includes(f.slug));
  const soir = lire<Fiche[]>("lieux").filter((f) => slugs.includes(f.slug));
  const suivi = lire<Guide["suivi"]>("suivi/lieux");
  const fiches = Object.fromEntries([...soir, ...jour].map((f) => [f.id, suivi.fiches[f.id]]));
  expect(Object.keys(fiches)).toHaveLength(slugs.length);

  const memes = [...soir, ...jour].map((f) => ({ ...fiches[f.id].osm!, nom: f.nom, position: f.coordonnees }));
  const apres = mettreAJour({ soir, jour, redirections: {}, fermes: [], aRelire: [], suivi: { vus: suivi.vus, fiches } }, lectures(memes), JOUR);
  const corriges = (l: Fiche[]) => l.map((f) => [f.slug, f.nom, f.site_web, f.horaires_osm, f.adresse, f.coordonnees]);
  expect(corriges([...apres.soir, ...apres.jour])).toEqual(corriges([...soir, ...jour]));
  expect(apres.bilan.fermes).toEqual([]);
  // Without the note of what was written, the mistake would come back.
  expect(memes.find((e) => e.nom === "Le Croiseur")!.t.website).not.toBe(jour.find((f) => f.slug === "le-croiseur")!.site_web);
});

it.skipIf(process.env.COLLECTE)("the guide holds one record for each place", () => {
  const lire = (nom: string) => JSON.parse(readFileSync(new URL(`../../data/${nom}.json`, import.meta.url), "utf-8")) as Fiche[];
  const fiches = [...lire("lieux"), ...lire("adresses")];
  const ids = new Set(fiches.map((f) => f.id));
  expect(MEME_LIEU.filter((groupe: string[]) => groupe.filter((id) => ids.has(id)).length > 1)).toEqual([]);

  const parNom = new Map<string, Fiche[]>();
  for (const f of fiches) {
    const nom = cle(f.nom).replace(/ /g, "");
    parNom.set(nom, [...(parNom.get(nom) ?? []), f]);
  }
  const doubles = [...parNom.values()].flatMap((l) => l.flatMap((a, i) => l.slice(i + 1).filter((b) => memeLieu(a, b)).map((b) => [a.slug, b.slug])));
  expect(doubles).toEqual([]);
});

describe("domains that changed owner", () => {
  it("are recognised however they are written, and only them", () => {
    for (const url of ["http://www.valseuses.com/info.html", "casaspano.com", "https://WWW.lulucomedy.fr"]) expect(domainePerdu(url)).toBe(true);
    for (const url of ["https://www.opera-lyon.com", "https://exemple.fr/?de=casaspano.com", "https://mes-valseuses.com"]) expect(domainePerdu(url)).toBe(false);
  });

  it("are not brought back by the open data", () => {
    const suivi: Suivi = { ecrit: {}, osm: { ref: "node/1", modifie: "2027-01-01", t: { website: "https://www.dikkenek-cafe.fr/" } } };
    expect(champs(suivi, {}, JOUR).site_web).toBeNull();
  });

  it("are not confused with an e-mail address written as a site", () => {
    const site_web = (website: string) => champs({ ecrit: {}, osm: { ref: "node/1", modifie: "2027-01-01", t: { website } } }, {}, JOUR).site_web;
    expect(site_web("https://contact@exemple.fr")).toBeNull();
    expect(site_web("https://exemple.fr/@lyon")).toBe("https://exemple.fr/@lyon");
  });

  it("are nowhere in the guide", () => {
    const liens = (nom: string) => readFileSync(new URL(`../../data/${nom}.json`, import.meta.url), "utf-8").match(/https?:\/\/[^"\s]+/g) ?? [];
    expect([...liens("lieux"), ...liens("adresses"), ...liens("events"), ...liens("associations")].filter(domainePerdu)).toEqual([]);
  });
});
