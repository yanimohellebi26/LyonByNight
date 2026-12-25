import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { classer } from "./categories";
import type { Client } from "./client";
import { collecter, compteRendu, tropDePannes } from "./collecter";
import { fusionner } from "./fusion";
import { rattacher, zoneDe, type LieuGuide } from "./lieux";
import { normaliser, titreRefuse, type Candidat } from "./normaliser";
import { lirePrix } from "./prix";
import { visiterLyon } from "./sources/visiter-lyon";
import type { Evenement, Lu, Source } from "./types";
import { valider } from "./valider";

const JOUR = "2026-12-24";
const GUIDE: LieuGuide[] = [
  { id: "auditorium", nom: "Auditorium de Lyon", adresse: "149 Rue Garibaldi, 69003 Lyon", coordonnees: { lat: 45.761, lng: 4.852 } },
  { id: "transbordeur", nom: "Le Transbordeur", adresse: "3 Boulevard de Stalingrad, 69100 Villeurbanne", coordonnees: { lat: 45.784, lng: 4.861 } },
];

const source = (id: string, lus: Lu[] | (() => never), reste: Partial<Source> = {}): Source => ({
  id,
  nom: `Source ${id}`,
  page: `https://${id}.fr/agenda`,
  condition: "libre",
  hote: `${id}.fr`,
  lire: async () => (typeof lus === "function" ? lus() : lus),
  ...reste,
});
const lu = (titre: string, date: string, reste: Partial<Lu> = {}): Lu => ({
  titre,
  url: `https://ex.fr/${encodeURIComponent(titre)}`,
  seances: [{ date, heure_debut: "" }],
  ...reste,
});
const candidat = (id: string, l: Lu): Candidat => normaliser(l, source(id, []), { aujourdhui: JOUR, guide: GUIDE })!;
const fusion = (...paires: [string, Lu][]) => fusionner(paires.map(([id, l]) => candidat(id, l)), JOUR);

const client = {} as Client;
const lancer = (sources: Source[], precedents: Evenement[] = [], reste = {}) =>
  collecter({
    sources, client, precedents, etatPrecedent: null, guide: GUIDE, aujourdhui: JOUR,
    maintenant: new Date("2026-12-24T07:00:00Z"), fichesMax: 0, ...reste,
  });

describe("prices", () => {
  it.each([
    ["Gratuit pour toutes et tous", { prix_entree: "Gratuit", gratuit: true }],
    ["Entrée libre et gratuite - inscription conseillée", { prix_entree: "Gratuit", gratuit: true }],
    ["7 € - 30 € (selon la catégorie)", { prix_entree: "7 à 30 €", gratuit: false }],
    ["De 10 à 44 €.", { prix_entree: "10 à 44 €", gratuit: false }],
    ["12,50 euros", { prix_entree: "12,50 €", gratuit: false }],
    ["8 €, gratuit étudiants", { prix_entree: "8 €", gratuit: false, gratuit_etudiants: true }],
    ["Gratuit pour les moins de 12 ans, 10 €", { prix_entree: "10 €", gratuit: false }],
    ["Prix libre", { prix_entree: "Prix libre", gratuit: true }],
    ["Sur réservation", {}],
    ["", {}],
  ])("%s", (texte, attendu) => expect(lirePrix(texte)).toEqual(attendu));

  it("reads its own output the same: prices kept from the last run are read again", () => {
    for (const texte of ["Plein tarif : de 8 à 42 €.", "Plein tarif : 20,99 €, tarif réduit : 16,99 €", "12 €", "Entrée libre", "Prix libre"]) {
      const premier = lirePrix(texte);
      expect(lirePrix(premier.prix_entree)).toEqual(premier);
    }
    expect(lirePrix("Plein tarif : de 20 à 30 €. 5€ de remise avec la carte").prix_entree).toBe("20 à 30 €");
    expect(lirePrix("de 10 à 12 ans")).toEqual({});
  });
});

describe("categories", () => {
  const de = (titre: string, mots: string[] = [], reste: Partial<Lu> = {}) => classer({ ...lu(titre, JOUR), mots, ...reste }, {});
  it("reads the title first, the labels next", () => {
    expect(de("Café des langues")).toEqual({ type: "erasmus", categories: ["langues"] });
    expect(de("Soirée étudiante au Transbordeur").categories.sort()).toEqual(["etudiant", "soiree"]);
    expect(de("Muse", ["Musique & Concerts"])).toEqual({ type: "concert", categories: ["concert"] });
    expect(de("Rien de reconnaissable")).toEqual({ type: "autre", categories: [] });
  });

  it("sends children's and teenagers' events to the family category, out of nights out", () => {
    expect(de("Soirée jeux", [], { age_max: 17 }).categories).toEqual(["famille"]);
    expect(de("Contes, spécial langues du monde")).toEqual({ type: "cultural", categories: ["famille", "culture"] });
    expect(de("Contes de Noël").categories).toContain("famille");
    expect(de("Atelier", ["enfants", "adultes"]).categories).not.toContain("famille");
  });
});

describe("places", () => {
  it("knows the arrondissements, the Métropole and what is out of reach", () => {
    expect(["69001", "69009", "69100", "69150", "42000", "69000"].map((code_postal) => zoneDe({ titre: "", code_postal }))).toEqual([
      "1er", "9e", "villeurbanne", "metropole", "ailleurs", undefined,
    ]);
    expect(zoneDe({ titre: "Yoga", ville: "Saint-Étienne" })).toBe("ailleurs");
  });

  it("links to the guide when name and address agree, never on the name alone", () => {
    const fiche = (lieu_nom: string, adresse?: string) => rattacher({ lieu_nom, adresse }, GUIDE)?.id;
    expect(fiche("Auditorium de Lyon - Orchestre national de Lyon (ONL)", "149 rue Garibaldi, 69003 Lyon")).toBe("auditorium");
    expect(fiche("Transbordeur", "3 bd de Stalingrad, 69100 Villeurbanne")).toBe("transbordeur");
    expect(fiche("Auditorium de Lyon")).toBeUndefined();
    expect(fiche("Auditorium de Lyon", "4 rue Charles Dullin, 69002 Lyon")).toBeUndefined();
    expect(rattacher({ lieu_nom: "Auditorium de Lyon", coordonnees: { lat: 45.7611, lng: 4.852 } }, GUIDE)?.id).toBe("auditorium");
  });
});

describe("what is kept of an event", () => {
  it("drops the past, the year-round, the far away and the buttons of a page", () => {
    const rien = (l: Lu) => normaliser(l, source("a", []), { aujourdhui: JOUR, guide: [] });
    expect(rien(lu("Hier", "2026-12-23"))).toBeNull();
    expect(rien(lu("Dans deux ans", "2028-12-24"))).toBeNull();
    expect(rien({ titre: "Marché", url: "https://ex.fr", du: "2026-01-01", au: "2026-12-31" })).toBeNull();
    expect(rien(lu("Freesport", "2027-01-02", { ville: "Roanne" }))).toBeNull();
    expect(rien(lu("En savoir plus", "2027-01-02"))).toBeNull();
    expect(rien(lu("Lien douteux", "2027-01-02", { url: "javascript:alert(1)" }))).toBeNull();
  });

  it("refuses the title of an error page, of an event called off, and one without words", () => {
    for (const titre of [
      "Page introuvable - Ville de Lyon", "La page n’existe pas : page non trouvée", "404 Not Found", "Erreur 500", "« »", "[théâtre, musique]", "...",
      "L’inégalité sociale à l’école [cycle UTA Lyon 2] - REPORTÉ", "ANNULÉ : Concert de Noël", "Concert annulé", "Bal du port (reportée)", "[Reporté] Kyo",
    ]) expect([titre, titreRefuse(titre)]).not.toEqual([titre, null]);
    for (const titre of ["LAC", "L2B", "P.L.L", "! Soirée Panique !!", "Le mariage annulé de Lucie", "[théâtre] Médée", "Erreurs et merveilles", "Les Reporters", "Comédie des erreurs", "1984"])
      expect([titre, titreRefuse(titre)]).toEqual([titre, null]);
  });

  it("shows a period by its first day, then by its last once begun", () => {
    const date = (du: string, au: string) => candidat("a", { titre: "Exposition", du, au }).date;
    expect(date("2027-01-05", "2027-02-01")).toBe("2027-01-05");
    expect(date("2026-12-01", "2027-02-01")).toBe("2027-02-01");
  });
});

describe("the same event in two sources", () => {
  const onl = { lieu_nom: "Auditorium de Lyon", adresse: "149 rue Garibaldi", code_postal: "69003" };

  it("is kept once, with the first title and both links, each filling the gaps of the other", () => {
    const [e, ...reste] = fusion(
      ["a", lu("Lucas Debargue", "2027-01-22", { ...onl, url: "https://a.fr/1" })],
      ["b", lu("Récital Lucas Debargue", "2027-01-22", { ...onl, url: "https://b.fr/2", prix: "De 10 à 44 €", seances: [{ date: "2027-01-22", heure_debut: "20:00" }] })]
    );
    expect(reste).toEqual([]);
    expect(e).toMatchObject({ titre: "Lucas Debargue", heure_debut: "20:00", prix_entree: "10 à 44 €", source: "a", url: "https://a.fr/1", lieu_id: "auditorium" });
    expect(e.liens?.map((l) => l.url)).toEqual(["https://a.fr/1", "https://b.fr/2"]);
  });

  it("stays two events on another day, in another place, at another time, or under another title", () => {
    const base = lu("Quatuor Debussy joue Ravel", "2027-01-22", onl);
    const autre = (l: Partial<Lu>) => fusion(["a", base], ["b", { ...base, ...l }]).length;
    expect(autre({ seances: [{ date: "2027-01-23", heure_debut: "" }] })).toBe(2);
    expect(autre({ lieu_nom: "Le Transbordeur", adresse: "3 boulevard de Stalingrad", code_postal: "69100" })).toBe(2);
    expect(autre({ titre: "Brunch au piano" })).toBe(2);
    expect(
      fusion(
        ["a", lu("Visite guidée du quartier", "2027-01-22", { ...onl, seances: [{ date: "2027-01-22", heure_debut: "10:00" }] })],
        ["b", lu("Visite guidée du quartier ancien", "2027-01-22", { ...onl, seances: [{ date: "2027-01-22", heure_debut: "15:00" }] })]
      )
    ).toHaveLength(2);
  });

  it("gathers the dates of one source into sessions, and keeps the id when a date goes by", () => {
    const seance = (d: string) => lu("Freesport Yoga", d, { lieu_nom: "Résidence", code_postal: "69008" });
    const [e] = fusion(["a", seance("2026-12-26")], ["a", seance("2027-01-02")]);
    expect(e.seances?.map((s) => s.date)).toEqual(["2026-12-26", "2027-01-02"]);
    expect(fusion(["a", seance("2027-01-02")])[0].id).toBe(e.id);
  });
});

describe("a run", () => {
  const cinq = Array.from({ length: 5 }, (_, i) => lu(`Concert ${["Alma", "Brume", "Cobalt", "Delta", "Ecume"][i]}`, `2027-01-0${i + 1}`));

  it("keeps what a broken source gave last time, except the past, and says so", async () => {
    const sources = [source("a", cinq), source("b", [lu("Bal de quartier", "2026-12-24"), lu("Bal de mars", "2027-03-01")])];
    const premier = await lancer(sources);
    expect(premier.evenements).toHaveLength(7);
    expect(premier.etat.sources.map((s) => [s.statut, s.nombre, s.lu_le])).toEqual([["ok", 5, JOUR], ["ok", 2, JOUR]]);

    const panne = source("b", () => { throw new Error("réponse 503"); });
    const second = await lancer([sources[0], panne], premier.evenements, { etatPrecedent: premier.etat, aujourdhui: "2026-12-28" });
    expect(second.evenements.filter((e) => e.source === "b").map((e) => e.titre)).toEqual(["Bal de mars"]);
    expect(second.etat.sources[1]).toMatchObject({ statut: "panne", nombre: 1, lu_le: JOUR, erreur: "réponse 503" });
    expect(compteRendu(second.etat)).toContain("réponse 503");
  });

  it("takes a source that suddenly shows nothing for a broken one", async () => {
    const { evenements } = await lancer([source("a", cinq)]);
    const { etat, evenements: apres } = await lancer([source("a", [])], evenements);
    expect(etat.sources[0]).toMatchObject({ statut: "panne", erreur: "aucun événement lu" });
    expect(apres.map((e) => e.id)).toEqual(evenements.map((e) => e.id));
  });

  const vingt = Array.from({ length: 24 }, (_, i) => lu(`Concert numéro ${i}`, "2027-03-01", { lieu_nom: `Salle ${i}`, adresse: `${i} rue du Lac` }));

  it("takes a source that loses a third of its events for a broken one, until it has said so three times", async () => {
    const moitie = [source("a", vingt.slice(0, 12))];
    let avant = await lancer([source("a", vingt)]);
    for (const statut of ["panne", "panne", "panne", "ok"]) {
      avant = await lancer(moitie, avant.evenements, { etatPrecedent: avant.etat });
      expect([avant.etat.sources[0].statut, avant.evenements.length]).toEqual([statut, statut === "ok" ? 12 : 24]);
    }
    const peu = await lancer([source("a", vingt.slice(0, 20))], (await lancer([source("a", vingt)])).evenements);
    expect(peu.etat.sources[0]).toMatchObject({ statut: "ok", nombre: 20 });
  });

  it("does not take the title of the site for that of its events", async () => {
    const { evenements } = await lancer([source("a", vingt)]);
    const pareils = vingt.map((l, i) => ({ ...l, titre: "Agenda de la salle", url: `https://ex.fr/${i}` }));
    const { etat, evenements: apres } = await lancer([source("a", pareils)], evenements);
    expect(etat.sources[0].erreur).toMatch(/même titre pour 24 pages/);
    expect(apres).toHaveLength(24);
    const vides = Array.from({ length: 6 }, (_, i) => lu("Mon événement", "2027-03-02", { url: `https://ex.fr/vide-${i}` }));
    expect((await lancer([source("a", [...vingt, ...vides])])).evenements).toHaveLength(24);
  });

  it("keeps a month the events of a source whose pages are gone, without their dead links", async () => {
    const demandes: string[] = [];
    const parti = {
      texte: async (url: string) => {
        demandes.push(url);
        if (url.endsWith("Alma")) return "<html>";
        throw new Error("réponse 404");
      },
    } as unknown as Client;
    const panne = [source("a", () => { throw new Error("réponse 404"); })];
    let r = await lancer([source("a", cinq)]);
    for (let i = 0; i < 2; i++) r = await lancer(panne, r.evenements, { etatPrecedent: r.etat, client: parti });
    expect([demandes.length, r.evenements.some((e) => e.liens![0].disparu)]).toEqual([0, false]);
    for (let i = 0; i < 2; i++) r = await lancer(panne, r.evenements, { etatPrecedent: r.etat, client: parti });
    expect(r.etat.sources[0]).toMatchObject({ statut: "panne", disparue: true, nombre: 5, lu_le: JOUR });
    expect(r.evenements.filter((e) => e.liens![0].disparu)).toHaveLength(4);
    expect(demandes).toHaveLength(6);

    const loin = [...cinq, lu("Bal de mars", "2027-03-01")];
    const tard = { etatPrecedent: r.etat, client: parti, aujourdhui: "2027-01-25" };
    const { evenements } = await lancer([source("a", loin)]);
    expect((await lancer([...panne, source("b", [lu("Bal", "2027-03-03")])], evenements, tard)).evenements.map((e) => e.titre)).toEqual(["Bal"]);
  });

  it("lets go of the events of a source that was removed", async () => {
    const { evenements } = await lancer([source("a", cinq), source("b", [lu("Bal", "2027-01-09")])]);
    expect((await lancer([source("a", cinq)], evenements)).evenements.map((e) => e.source)).not.toContain("b");
  });

  it("refuses to replace the file by nothing, or by far less", async () => {
    await expect(lancer([source("a", [])])).rejects.toThrow(/aucun événement/);
    const { evenements } = await lancer([source("a", cinq), source("b", cinq.map((l) => ({ ...l, titre: `Autre ${l.titre}`, lieu_nom: "Ici" })))]);
    await expect(lancer([source("a", cinq.slice(0, 1)), source("b", [cinq[0]])], evenements)).rejects.toThrow(/laissé tel quel/);
  });

  it("fails when half of the sites are down, counting a site once", async () => {
    const panne = () => { throw new Error("réponse 500"); };
    const sources = [
      source("a", cinq), source("b", [], { hote: "b.fr" }),
      source("c", panne, { hote: "oa" }), source("d", panne, { hote: "oa" }), source("e", [], { hote: "local" }),
    ];
    const { etat } = await lancer(sources);
    expect(tropDePannes(etat, sources)).toBe(false);
    const pires = [...sources.slice(0, 1), ...sources.slice(2)];
    expect(tropDePannes((await lancer(pires)).etat, pires)).toBe(true);
  });

  it("checks each event before anything is written", () => {
    const [bon] = fusion(["a", cinq[0]]);
    const essai = (over: Partial<Evenement>) => () =>
      valider([{ ...bon, ...over }], { sources: new Set(["a"]), precedents: 0, aujourdhui: JOUR });
    expect(essai({})).not.toThrow();
    for (const over of [{ date: "2026-01-01" }, { heure_debut: "8h" }, { liens: [] }, { description: "copié" }, { source: "z" }, { coordonnees: { lat: 48.8, lng: 2.3 } }]) {
      expect(essai(over)).toThrow(/refusés/);
    }
  });
});

describe("addresses", () => {
  const adresse = (rue: string, ville: string) =>
    normaliser(lu("Jeu", "2026-12-30", { adresse: rue, code_postal: "69100", ville }), source("a", []), { aujourdhui: JOUR, guide: GUIDE })?.adresse;

  it("write the town once", () => {
    expect(adresse("23 Rue Valentin Hauy, Villeurbanne", "Villeurbanne")).toBe("23 Rue Valentin Hauy, 69100 Villeurbanne");
    expect(adresse("21, place des Maisons Neuves VILLEURBANNE", "Villeurbanne")).toBe("21, place des Maisons Neuves, 69100 Villeurbanne");
    expect(adresse("12 avenue de Villeurbanne", "Villeurbanne")).toBe("12 avenue de Villeurbanne, 69100 Villeurbanne");
  });
});

describe("two runs in a row", () => {
  it("give the same events, the second without opening the pages again", async () => {
    const extrait = (nom: string) => readFileSync(join(__dirname, "echantillons", nom), "utf-8");
    const ouvertes: string[] = [];
    const client: Client = {
      texte: async (url) => {
        if (url.includes("?page=")) return "";
        if (url === visiterLyon.page) return extrait("visiter-lyon-liste.html");
        ouvertes.push(url);
        return extrait("visiter-lyon-fiche.html");
      },
      json: () => Promise.reject(new Error("inattendu")),
    };
    const lancer = (precedents: Evenement[]) =>
      collecter({ sources: [visiterLyon], client, precedents, etatPrecedent: null, guide: GUIDE, aujourdhui: JOUR, maintenant: new Date(`${JOUR}T05:00:00Z`), fichesMax: 50 });
    const premier = await lancer([]);
    expect(premier.evenements.map((e) => e.prix_entree)).toContain("10 à 44 €");
    const lues = ouvertes.length;
    expect(lues).toBeGreaterThan(0);
    expect((await lancer(premier.evenements)).evenements).toEqual(premier.evenements);
    expect(ouvertes).toHaveLength(lues);
  });
});
