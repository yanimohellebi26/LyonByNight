/**
 * Brings the places of the guide up to date: data/lieux.json, data/adresses.json.
 *
 *   npm run scrape-lieux                reads the sources, once a week in the workflow
 *   npm run scrape-lieux -- --essai     reads them and writes nothing
 *   npm run scrape-lieux -- --accepter  writes even when more than 5 % of the records move
 *   npm run scrape-lieux -- --rattraper does nothing unless a source was down last time
 *   npm run scrape-lieux -- --detail    names every place that changed
 *   npm run scrape-lieux -- --amorcer <folder>  first run, from the raw files of construire.mjs
 *
 * What may change and what never does: scripts/lieux/maj.ts.
 */
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "fs";
import { creerClient, type ClientPages, type Page } from "./agenda/client";
import { lyonDateTime } from "./agenda/dates";
import { cle, memeAdresse } from "./guide/commun.mjs";
import { amorcer } from "./lieux/amorcer";
import { joursEntre } from "./lieux/dates";
import { aRelire as lienARelire, domaine, lireLien, lisibleParRobot, suivre } from "./lieux/liens";
import { SANS_DECISION, mettreAJour, refus, type Bilan, type Lectures } from "./lieux/maj";
import { plusMontrees } from "./lieux/montrees";
import { aVerifier, etat as etatSirene } from "./lieux/sirene";
import { lireSite, siteOfficiel } from "./lieux/sites";
import { adresseProche, chercherSirene, lireArrondissements, lireOsm, lireParcs, lirePiscines, lireTourisme, relireOsm } from "./lieux/sources";
import type { ARelire, Decisions, EtatLieux, Ferme, Fiche, LectureLien, LectureSite, Suivi, SuiviLieux } from "./lieux/types";

const donnees = (nom: string) => new URL(`../data/${nom}`, import.meta.url);

function lire<T>(nom: string, defaut?: T): T {
  try {
    return JSON.parse(readFileSync(donnees(nom), "utf-8")) as T;
  } catch (erreur) {
    if (defaut !== undefined && (erreur as NodeJS.ErrnoException).code === "ENOENT") return defaut;
    throw erreur;
  }
}

function ecrire(nom: string, contenu: unknown): void {
  const provisoire = donnees(`${nom}.tmp`);
  writeFileSync(provisoire, `${JSON.stringify(contenu, null, 1)}\n`);
  renameSync(provisoire, donnees(nom));
}

/** One record per line: a week of changes stays readable, and small in the history. */
function ecrireSuivi({ vus, fiches }: SuiviLieux): void {
  const lignes = Object.entries(fiches).map(([id, s]) => `${JSON.stringify(id)}:${JSON.stringify(s)}`);
  mkdirSync(donnees("suivi"), { recursive: true });
  writeFileSync(donnees("suivi/lieux.json"), `{"vus":[\n${vus.map((v) => JSON.stringify(v)).join(",\n")}\n],"fiches":{\n${lignes.join(",\n")}\n}}\n`);
}

const SOURCES = {
  osm: ["OpenStreetMap", "https://www.openstreetmap.org/copyright", "Licence ODbL, lu par les serveurs Overpass d'OpenStreetMap France ou de Private.coffee, ouverts à tout projet."],
  tourisme: ["ONLYLYON Tourisme", "https://data.grandlyon.com", "Licence Ouverte 2.0."],
  metropole: ["Métropole de Lyon, arrondissements, piscines et parcs", "https://data.grandlyon.com", "Licence Ouverte 2.0."],
  sirene: ["Répertoire SIRENE", "https://annuaire-entreprises.data.gouv.fr", "Données publiques, Licence Ouverte 2.0."],
  sites: ["Sites officiels des lieux", "https://schema.org/openingHours", "Horaires seulement, robots.txt et réserves de fouille respectés, relus une fois par mois, chaque semaine pour les lieux les plus montrés."],
  liens: ["Liens vers les sites des lieux", "https://lyon-inky.vercel.app", "Contrôle d'un lien par mois, rien n'est copié."],
} as const;
type Cle = keyof typeof SOURCES;

/** A source that suddenly holds far less than last time is broken, whatever it answers. */
const CHUTE = 0.7;
const DELAI_RELECTURE: Record<LectureSite["statut"], number> = { horaires: 28, rien: 56, panne: 7, refus: 84 };
/** The places most people see: their hours are read again at each weekly run. */
const DELAI_MONTREES: typeof DELAI_RELECTURE = { ...DELAI_RELECTURE, horaires: 6, rien: 28 };
/** Domains are lost a few at a time. So many links to hide at once is a network that lies, or a rule that is wrong. */
const PART_LIENS_MAX = 0.15;

async function main() {
  const maintenant = new Date();
  const aujourdhui = lyonDateTime(maintenant).date;
  const option = (nom: string) => process.argv.includes(`--${nom}`);
  const depart = process.argv.indexOf("--amorcer");

  const avant = lire<EtatLieux | null>("etat-lieux.json", null);
  if (option("rattraper") && avant?.sources.every((s) => s.statut === "ok")) return console.log("Lieux à jour : aucune source en panne la dernière fois.");

  let soir = lire<Fiche[]>("lieux.json");
  let jour = lire<Fiche[]>("adresses.json");
  let suivi: SuiviLieux;
  if (depart > 0) {
    const nuit = new Set(soir.map((f) => f.id));
    const a = amorcer(process.argv[depart + 1], [...soir, ...jour], aujourdhui);
    [suivi, soir, jour] = [a.suivi, a.fiches.filter((f) => nuit.has(f.id)), a.fiches.filter((f) => !nuit.has(f.id))];
    console.log(`Valeurs mises à la main, gardées : ${a.mains.length}`);
    if (option("detail")) console.log(a.mains.join("\n"));
  } else suivi = lire<SuiviLieux>("suivi/lieux.json");

  const compte = {} as Record<Cle, { nombre: number; erreur: string | null }>;
  async function source<T>(cle: Cle, faire: () => Promise<T>, taille: (lu: T) => number): Promise<T | null> {
    const ancien = avant?.sources.find((s) => s.id === cle);
    try {
      const lu = await faire();
      const nombre = taille(lu);
      if (ancien && ancien.nombre > 20 && nombre < ancien.nombre * CHUTE) throw new Error(`${nombre} éléments lus au lieu de ${ancien.nombre}`);
      if (nombre === 0) throw new Error("rien lu");
      compte[cle] = { nombre, erreur: null };
      return lu;
    } catch (erreur) {
      compte[cle] = { nombre: ancien?.nombre ?? 0, erreur: erreur instanceof Error ? erreur.message : String(erreur) };
      return null;
    }
  }

  const fiches = [...soir, ...jour];
  // One server each, so they run together.
  const [carte, tourisme, metropole, sirene] = await Promise.all([
    source(
      "osm",
      async () => {
        const osm = await lireOsm();
        const refs = Object.values(suivi.fiches).flatMap((s) => (s.osm ? [s.osm.ref] : []));
        const absents = refs.filter((r) => !osm.has(r));
        if (absents.length > refs.length / 10) throw new Error(`${absents.length} lieux du guide absents de la réponse`);
        return { osm, relus: await relireOsm(absents) };
      },
      (l) => l.osm.size
    ),
    source("tourisme", lireTourisme, (l) => l.size),
    source("metropole", async () => ({ polygones: await lireArrondissements(), piscines: [...(await lirePiscines()), ...(await lireParcs())] }), (l) => l.polygones.length + l.piscines.length),
    source("sirene", () => lireSirene(aVerifier(fiches, suivi.fiches), aujourdhui), (l) => l.size),
  ]);

  const lectures: Lectures = {
    osm: carte?.osm ?? null,
    relus: carte?.relus ?? null,
    tourisme,
    piscines: metropole?.piscines ?? null,
    polygones: metropole?.polygones ?? null,
    sites: new Map(),
    liens: new Map(),
    sirene: sirene ?? new Map(),
  };
  const decisions = lire<Decisions>("suivi/decisions.json", SANS_DECISION);
  const guide = { soir, jour, suivi, redirections: lire<Record<string, string>>("redirections.json"), fermes: lire<Ferme[]>("fermes.json", []), aRelire: lire<ARelire[]>("suivi/a-relire.json", []), decisions };

  // A first pass gives the links of the day, and the new places.
  const premier = mettreAJour(guide, lectures, aujourdhui);
  const { sites, liens } = await lireSites([...premier.soir, ...premier.jour], premier.suivi.fiches, decisions, aujourdhui);
  const lus = [...sites.values()];
  const repondus = lus.filter((s) => s.statut !== "panne").length;
  compte.sites = { nombre: 0, erreur: lus.length > 10 && repondus < lus.length / 4 ? `${lus.length - repondus} sites sur ${lus.length} ne répondent pas` : null };

  const suivables = [...premier.soir, ...premier.jour].filter((f) => lisibleParRobot(f.site_web)).length;
  const masques = [...liens].filter(([id, l]) => l.masque && !premier.suivi.fiches[id]?.lien?.masque).length;
  const muets = [...liens.values()].filter((l) => l.muet).length;
  compte.liens = {
    nombre: 0,
    erreur:
      masques > suivables * PART_LIENS_MAX ? `${masques} liens à masquer sur ${suivables}`
      : liens.size > 40 && muets > liens.size / 2 ? `${muets} liens sur ${liens.size} sans réponse`
      : null,
  };

  const lusSurSites = { sites: compte.sites.erreur ? new Map() : sites, liens: compte.liens.erreur ? new Map() : liens };
  const { bilan, ...resultat } = mettreAJour(guide, { ...lectures, ...lusSurSites }, aujourdhui);
  let toutes = [...resultat.soir, ...resultat.jour];
  compte.sites.nombre = Object.values(resultat.suivi.fiches).filter((s) => s.site?.statut === "horaires").length;
  compte.liens.nombre = Object.values(resultat.suivi.fiches).filter((s) => s.lien && !s.lien.masque).length;

  const nouveaux = new Set(bilan.nouveaux);
  for (const f of toutes.filter((x) => nouveaux.has(x.slug) && !x.adresse)) f.adresse = await adresseProche(f.coordonnees).catch(() => null);

  // Same name at the same address: a second element for a place already there, seen only once the address is known.
  const doubles = new Set(
    toutes.filter((f) => nouveaux.has(f.slug) && toutes.some((g) => g !== f && !nouveaux.has(g.slug) && cle(g.nom) === cle(f.nom) && memeAdresse(g.adresse, f.adresse))).map((f) => f.id)
  );
  bilan.nouveaux.splice(0, Infinity, ...bilan.nouveaux.filter((s) => !toutes.some((f) => f.slug === s && doubles.has(f.id))));
  const simples = (l: Fiche[]) => l.filter((f) => !doubles.has(f.id));
  [resultat.soir, resultat.jour, toutes] = [simples(resultat.soir), simples(resultat.jour), simples(toutes)];
  for (const id of doubles) delete resultat.suivi.fiches[id];

  const etat: EtatLieux = {
    genere_le: maintenant.toISOString(),
    total: toutes.length,
    avec_horaires: toutes.filter((f) => f.ouvertures).length,
    sources: (Object.keys(SOURCES) as Cle[]).map((id) => {
      const [nom, page, condition] = SOURCES[id];
      const { nombre, erreur } = compte[id];
      const ancien = avant?.sources.find((s) => s.id === id);
      return {
        id, nom, page, condition, statut: erreur ? "panne" : "ok", nombre,
        lu_le: erreur ? (ancien?.lu_le ?? null) : aujourdhui,
        erreur,
        pannes_de_suite: erreur ? (ancien?.pannes_de_suite ?? 0) + 1 : 0,
      };
    }),
  };

  const motif = option("accepter") ? null : refus(bilan);
  const rapport = compteRendu(etat, bilan, resultat.aRelire, motif);
  if (option("detail")) console.log(bilan.modifies.map((m) => `${m.slug} : ${m.champs.join(", ")}`).join("\n"));
  console.log(rapport);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, rapport);
  if (motif) throw new Error(`Garde-fou : ${motif} Rien n'est écrit.`);
  if (option("essai")) return;

  ecrire("lieux.json", resultat.soir);
  ecrire("adresses.json", resultat.jour);
  ecrire("redirections.json", resultat.redirections);
  ecrire("fermes.json", resultat.fermes);
  ecrireSuivi(resultat.suivi);
  ecrire("suivi/a-relire.json", resultat.aRelire);
  ecrire("etat-lieux.json", etat);
}

async function lireSirene(fiches: readonly Fiche[], aujourdhui: string) {
  const lus = new Map<string, NonNullable<Suivi["sirene"]>>();
  let echecs = 0;
  for (const f of fiches) {
    try {
      lus.set(f.id, etatSirene(f, await chercherSirene(f.nom, f.adresse!.match(/\b69\d{3}\b/)![0]), aujourdhui));
    } catch (erreur) {
      // One name the service does not like is nothing; several mean that it is down.
      if (++echecs > 5) throw erreur;
    }
  }
  return lus;
}

/** One request for a page that several questions are about: is the link right, does it give hours, for each shop of a chain. */
function avecMemoire(client: ClientPages): Pick<ClientPages, "page"> {
  const pages = new Map<string, Promise<Page>>();
  return {
    page: (url) => {
      const connue = pages.get(url) ?? client.page(url);
      pages.set(url, connue);
      return connue;
    },
  };
}

/** Opens the sites that are due, once for the link and for the hours. */
async function lireSites(fiches: readonly Fiche[], suivis: Readonly<Record<string, Suivi>>, decisions: Decisions, aujourdhui: string) {
  const client = creerClient({ delai: 20_000 });
  const montrees = plusMontrees(fiches);
  const acceptes = new Set(Object.keys(decisions.domaines).map((d) => domaine(`https://${d}`)));
  const [sites, liens] = [new Map<string, LectureSite>(), new Map<string, LectureLien>()];

  const parSite = new Map<string, Fiche[]>();
  for (const f of fiches) if (lisibleParRobot(f.site_web)) parSite.set(f.site_web, [...(parSite.get(f.site_web) ?? []), f]);
  const file = [...parSite];
  const visiter = async (site: string, lieux: readonly Fiche[]) => {
    const memoire = avecMemoire(client);
    for (const f of lieux) {
      const s = suivis[f.id];
      if (lienARelire(site, s.lien, aujourdhui)) liens.set(f.id, suivre(site, s.lien, await lireLien(memoire, { ...f, site }, acceptes), aujourdhui));
      const lien = liens.get(f.id) ?? s.lien;
      const delais = montrees.has(f.slug) ? DELAI_MONTREES : DELAI_RELECTURE;
      if (lien?.motif || !siteOfficiel(site) || (s.site && joursEntre(s.site.lu_le, aujourdhui) < delais[s.site.statut])) continue;
      sites.set(f.id, await lireSite(memoire, { adresse: f.adresse, site }, aujourdhui));
    }
  };
  // Twelve sites side by side; the client keeps to one request at a time on each.
  await Promise.all(
    Array.from({ length: 12 }, async () => {
      for (let suivant = file.shift(); suivant; suivant = file.shift()) await visiter(...suivant);
    })
  );
  return { sites, liens };
}

function compteRendu(etat: EtatLieux, { avant, nouveaux, fermes, modifies }: Bilan, relire: readonly ARelire[], motif: string | null): string {
  const cellule = (t: string) => t.replace(/\|/g, "/").replace(/\s+/g, " ");
  const champs: Record<string, number> = {};
  for (const c of modifies.flatMap((m) => m.champs)) champs[c] = (champs[c] ?? 0) + 1;
  const part = etat.total ? Math.round((etat.avec_horaires / etat.total) * 100) : 0;
  return [
    `## Lieux : ${etat.total} fiches, ${etat.avec_horaires} avec horaires (${part} %)`,
    "",
    ...(motif ? [`**Rien n'est écrit.** ${motif} Si le changement est voulu, relancer à la main avec « accepter ».`, ""] : []),
    `Avant : ${avant}. Nouveaux : ${nouveaux.length}. Fermés : ${fermes.length}. Modifiés : ${modifies.length} (${Object.entries(champs).map(([c, n]) => `${c} ${n}`).join(", ") || "aucun champ"}). À relire : ${relire.length}.`,
    "",
    "| Source | État | Lus | Dernière lecture | Pannes de suite | Erreur |",
    "|---|---|---:|---|---:|---|",
    ...etat.sources.map((s) => `| ${s.nom} | ${s.statut} | ${s.nombre} | ${s.lu_le ?? "jamais"} | ${s.pannes_de_suite} | ${cellule(s.erreur ?? "")} |`),
    "",
    ...(nouveaux.length ? [`Nouveaux : ${nouveaux.slice(0, 40).join(", ")}`, ""] : []),
    ...(fermes.length ? [`Fermés : ${fermes.slice(0, 40).join(", ")}`, ""] : []),
    ...(relire.length ? ["À relire, rien n'a été changé :", ...relire.slice(0, 60).map((r) => `- ${r.slug} : ${cellule(r.motif)}`), ""] : []),
  ].join("\n");
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
