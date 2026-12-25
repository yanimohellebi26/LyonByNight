/**
 * Opening hours published by the place itself, on its own site: structured
 * data first (schema.org), else a table of days and times written in the page.
 *
 * A page that says two different things, or speaks of several addresses
 * without naming the one looked for, gives nothing.
 */
import { load, type CheerioAPI } from "cheerio";
import { memeAdresse, voie } from "../guide/commun.mjs";
import { Refus, type ClientPages, type Page } from "../agenda/client";
import { simple } from "../agenda/texte";
import { ECART_MIN, ecart, lisible, normaliserOsm, semaine } from "./horaires";
import { ecrireSemaine, lireHoraires } from "./horaires-fr";
import type { LectureSite } from "./types";

/** Platforms, not the place's own site; the first ones forbid it, or were ruled out by the owner of the guide. */
export const PAS_OFFICIELS =
  /(^|\.)(google\.[a-z.]+|goo\.gl|facebook\.com|fb\.(com|me)|instagram\.com|yelp\.[a-z.]+|tripadvisor\.[a-z.]+|twitter\.com|x\.com|tiktok\.com|linktr\.ee|linkedin\.com|youtube\.com|foursquare\.com|thefork\.[a-z.]+|lafourchette\.com|pagesjaunes\.fr|petitfute\.com|ubereats\.com|deliveroo\.fr|wikipedia\.org|booking\.com|privateaser\.com)$/;

/** Sites of the city and its services: one page for a hundred places, with the hours of a front desk at the bottom. */
const INSTITUTIONS = /^((www|mobilites)\.)?(lyon\.fr|grandlyon\.com|bm-lyon\.fr|villeurbanne\.fr)$|^mairie\d\.lyon\.fr$/;

export function siteOfficiel(url: string | null): string | null {
  if (!url) return null;
  try {
    const { protocol, hostname } = new URL(url);
    return /^https?:$/.test(protocol) && hostname.includes(".") && !PAS_OFFICIELS.test(hostname) && !INSTITUTIONS.test(hostname) ? url : null;
  } catch {
    return null;
  }
}

// ── schema.org ─────────────────────────────────────────────────────────────

type Noeud = Record<string, unknown>;
const liste = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const CODES: Record<string, number> = { monday: 0, tuesday: 1, wednesday: 2, thursday: 3, friday: 4, saturday: 5, sunday: 6 };
const ABREGES: Record<string, number> = { mo: 0, tu: 1, we: 2, th: 3, fr: 4, sa: 5, su: 6 };

function minutes(heure: unknown): number | null {
  const m = String(heure ?? "").match(/^(?:\d{4}-\d\d-\d\dT)?(\d{1,2}):(\d\d)/);
  return m && +m[1] <= 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
}

const SAISON_MS = 31 * 86_400_000;

/** OpeningHoursSpecification → OpenStreetMap syntax; null as soon as one line is not understood. */
export function lireSpecification(lignes: readonly unknown[]): string | null {
  const jours = new Map<number, [number, number][]>();
  for (const ligne of lignes) {
    if (typeof ligne !== "object" || !ligne) return null;
    const l = ligne as Noeud;
    // The hours of a meal or of the front desk are not those of the place.
    if (AUTRE_CHOSE.test(simple(`${l.name ?? ""} ${l.description ?? ""}`))) return null;
    // A line with dates is about a holiday, not about the ordinary week; one that lasts is a season, and the rest says too little.
    if (l.validFrom || l.validThrough) {
      if (Date.parse(String(l.validThrough)) - Date.parse(String(l.validFrom)) > SAISON_MS) return null;
      continue;
    }
    const quand = liste(l.dayOfWeek).map((j) => String((j as Noeud)?.["@id"] ?? (j as Noeud)?.name ?? j).split(/[/#]/).at(-1)!.toLowerCase());
    if (quand.length === 1 && quand[0] === "publicholidays") continue;
    const nums = quand.filter((j) => j !== "publicholidays").map((j) => CODES[j] ?? ABREGES[j]);
    if (!nums.length || nums.includes(undefined as never)) return null;
    if (!l.opens && !l.closes) continue; // closed that day
    const [a, b] = [minutes(l.opens), minutes(l.closes)];
    if (a === null || b === null) return null;
    if (a === b) continue; // 00:00-00:00 is how schema.org writes "closed"
    let fin = b < a ? b + 1440 : b;
    if (fin % 1440 === 1439) fin++;
    for (const j of nums) {
      const plages = jours.get(j) ?? [];
      if (!plages.some(([x, y]) => x === a && y === fin)) plages.push([a, fin]);
      jours.set(j, plages);
    }
  }
  for (const plages of jours.values()) {
    plages.sort((x, y) => x[0] - y[0]);
    if (plages.some((p, i) => i > 0 && p[0] < plages[i - 1][1])) return null;
  }
  return jours.size ? ecrireSemaine(jours) : null;
}

/** "Every day from 9 to 5" is what a site builder writes when nobody filled the form in. */
const PAR_DEFAUT = /^(Mo-Su|Mo-Fr|Mo-Sa) (09:00-17:00|00:00-24:00)$/;
const parDefaut = (osm: string) => PAR_DEFAUT.test(osm.replace(/^Mo,Tu,We,Th,Fr(,Sa)?(,Su)?(?= )/, (_, sa, su) => (su ? "Mo-Su" : sa ? "Mo-Sa" : "Mo-Fr")));

function noeuds(valeur: unknown, sortie: Noeud[] = []): Noeud[] {
  if (Array.isArray(valeur)) for (const v of valeur) noeuds(v, sortie);
  else if (valeur && typeof valeur === "object") {
    sortie.push(valeur as Noeud);
    for (const v of Object.values(valeur)) noeuds(v, sortie);
  }
  return sortie;
}

interface Trouve {
  readonly osm: string;
  readonly adresse: string | null;
}

/** Two lines that open the same hour twice: several places in one list. */
function seChevauchent(lignes: readonly string[], aujourdhui: string): boolean {
  const duree = (osm: string) => (semaine(osm, aujourdhui) ?? []).reduce((total, [a, b]) => total + b - a, 0);
  return lignes.length > 1 && lignes.reduce((total, l) => total + duree(l), 0) > duree(lignes.join(", "));
}

function structurees($: CheerioAPI, aujourdhui: string): Trouve[] {
  const trouves: Trouve[] = [];
  $('script[type="application/ld+json"]').each((_, script) => {
    let donnees: unknown;
    try {
      donnees = JSON.parse($(script).text());
    } catch {
      return;
    }
    for (const n of noeuds(donnees)) {
      const osm = n.openingHoursSpecification
        ? lireSpecification(liste(n.openingHoursSpecification))
        : n.openingHours && !seChevauchent([...new Set(liste(n.openingHours).map(String))], aujourdhui)
          ? normaliserOsm(liste(n.openingHours).map(String).join(", "))
          : null;
      if (!osm) continue;
      const a = liste(n.address)[0];
      const adresse =
        typeof a === "string" ? a : a && typeof a === "object" ? [(a as Noeud).streetAddress, (a as Noeud).postalCode, (a as Noeud).addressLocality].filter(Boolean).join(", ") : null;
      // "12, rue Mercière" is one street address, not a number and a street.
      trouves.push({ osm, adresse: adresse?.replace(/^(\d+ ?(?:bis|ter|[a-c])?),? +(?=\D)/i, "$1 ") || null });
    }
  });
  const micro = $("[itemprop=openingHours]")
    .map((_, e) => $(e).attr("content") ?? $(e).attr("datetime") ?? "")
    .get()
    .filter(Boolean);
  if (micro.length) {
    const osm = normaliserOsm(micro.join(", "));
    if (osm) trouves.push({ osm, adresse: null });
  }
  return trouves;
}

// ── Text ───────────────────────────────────────────────────────────────────

const JOUR = /\b(?:lun(?:di)?|mar(?:di)?|mer(?:credi)?|jeu(?:di)?|ven(?:dredi)?|sam(?:edi)?|dim(?:anche)?)s?\b|tous les jours|7 ?j(?:ours)? ?(?:\/|sur) ?7/;
const MOIS = "(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)";
/** "Du 15 mai au 15 septembre": the days below it are those of a season. */
const SAISON = new RegExp(`^du (?:1er|\\d{1,2}) ${MOIS} au (?:1er|\\d{1,2}) ${MOIS} ?:?$`);
const HEURE = /\b\d{1,2} ?(?:h|:) ?(?:\d{2})?\b/;
/** Hours, but not those of the doors. */
const AUTRE_CHOSE =
  /telephon|appel|d'accueil|standard|secretariat|permanence|livraison|a emporter|click|cours|stage|visites|atelier|messe|office|culte|visite guidee|groupe|billetterie|bureau|administrati|service client|hotline|cuisine|dejeuner|diner|brunch|happy|concert|spectacle|seance|parking|creneau|planning|entrainement|adhesion|inscription|noel|vacances|exceptionnel/;

export function lignes($: CheerioAPI): string[] {
  const corps = $("body").clone();
  corps.find("script,style,noscript,template,svg,form,select").remove();
  corps.find("br,p,div,li,tr,h1,h2,h3,h4,h5,h6,section,article,header,footer,dt,dd,table,ul").each((_, e) => {
    $(e).before("\n").after("\n");
  });
  corps.find("td,th,span,strong,b,time").each((_, e) => {
    $(e).before(" ").after(" ");
  });
  return corps
    .text()
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Blocks of lines that give days and times, with the title above them. */
export function blocsHoraires(texte: readonly string[]): string[] {
  const s = texte.map((l) => simple(l));
  const utile = (l: string) => l.length < 200 && (JOUR.test(l) || SAISON.test(l) || /^(?:de )?\d{1,2} ?(?:h|:)/.test(l) || /^ferme/.test(l) || /^(?:-|a|et|&|:)$/.test(l));
  const blocs: string[] = [];
  for (let i = 0; i < s.length; i++) {
    if (!utile(s[i]) || !(JOUR.test(s[i]) || SAISON.test(s[i]))) continue;
    let fin = i;
    while (fin + 1 < s.length && utile(s[fin + 1])) fin++;
    const dedans = s.slice(i, fin + 1);
    const autour = s.slice(Math.max(0, i - 3), i).join(" ");
    if (dedans.some((l) => HEURE.test(l)) && /horaire|ouvert/.test(`${autour} ${dedans.join(" ")}`) && !AUTRE_CHOSE.test(`${autour} ${dedans.join(" ")}`)) {
      blocs.push(assembler(texte.slice(i, fin + 1)));
    }
    // The table goes on in a form that was not followed: half of a week is not a week.
    if (s.slice(fin + 1, fin + 4).some((l) => l.length < 200 && JOUR.test(l))) blocs.push("lundi ?");
    i = fin;
  }
  return blocs;
}

/** One line per day, whatever the page's columns: a line of times belongs to the days above it. */
function assembler(bloc: readonly string[]): string {
  const sortie: string[] = [];
  for (const l of bloc) {
    const avant = simple(sortie.at(-1) ?? "");
    const complete = HEURE.test(avant) || /ferm/.test(avant) || SAISON.test(avant);
    if (!sortie.length || SAISON.test(simple(l)) || (complete && JOUR.test(simple(l)))) sortie.push(l);
    else sortie[sortie.length - 1] += ` ${l}`;
  }
  return sortie.join("\n");
}

const joursOuverts = (osm: string, aujourdhui: string) => new Set((semaine(osm, aujourdhui) ?? []).map(([debut]) => Math.floor(debut / 1440))).size;

// ── A site ─────────────────────────────────────────────────────────────────

const domaine = (url: string) => new URL(url).hostname.split(".").slice(-2).join(".");

const PAGE_HORAIRES = /horaires?|ouverture|infos?[- ]?pratiques?|informations?[- ]pratiques?|venir|nous[- ]trouver|acces\b|contact/;

function pagesHoraires($: CheerioAPI, base: string): string[] {
  const { host } = new URL(base);
  const liens = new Map<string, number>();
  $("a[href]").each((_, a) => {
    try {
      const url = new URL($(a).attr("href")!, base);
      url.hash = "";
      const sens = simple(`${$(a).text()} ${decodeURIComponent(url.pathname)}`);
      const m = sens.match(PAGE_HORAIRES);
      if (!m || url.host !== host || url.href === base || /\.(pdf|jpe?g|png)$/i.test(url.pathname)) return;
      const rang = /horaire|ouverture/.test(sens) ? 0 : /pratique/.test(sens) ? 1 : 2;
      liens.set(url.href, Math.min(rang, liens.get(url.href) ?? 9));
    } catch {
      // a link that is not one
    }
  });
  return [...liens].sort((a, b) => a[1] - b[1]).slice(0, 2).map(([u]) => u);
}

export interface Cible {
  readonly adresse: string | null;
  readonly site: string;
}

export const nommeRue = (texte: string, adresse: string | null) => {
  const rue = adresse ? voie(adresse).replace(/^\d+ /, "").split(" ").at(-1)! : "";
  return rue.length > 3 && ` ${simple(texte).replace(/[^a-z0-9]+/g, " ")} `.includes(` ${rue} `);
};

export const FERME_POUR_DE_BON = /(?:ferme|fermes) definitivement|definitivement (?:ferme|baisse|cesse)|fermeture definitive/;

/** Hours of that place in a page, or null. */
export function horairesDansPage({ html }: Pick<Page, "html">, { adresse }: Pick<Cible, "adresse">, aujourdhui: string): string | null {
  const $ = load(html);
  const texte = lignes($);
  const tout = simple(texte.join(" "));
  if (FERME_POUR_DE_BON.test(tout)) return null;
  const cp = adresse?.match(/\b\d{5}\b/)?.[0];
  const codes = new Set(tout.match(/\b(?:0[1-9]|[1-8]\d|9[0-5])\d{3}\b(?= ?[a-z-]{3})/g) ?? []);
  /** The page names the street of the place, or no other address than one in its postcode. */
  const ici = nommeRue(tout, adresse) || (codes.size === 1 && !!cp && codes.has(cp));

  const lus = structurees($, aujourdhui).filter((s) => lisible(s.osm, aujourdhui) && !parDefaut(s.osm));
  const memeLieu = lus.filter((s) => s.adresse && adresse && memeAdresse(s.adresse, adresse));
  const possibles = memeLieu.length ? memeLieu : lus.filter((s) => (!s.adresse ? ici : !!cp && s.adresse.includes(cp) && !/\d+ ?,? .*[a-z]{4}.*\d{5}/i.test(s.adresse)));
  const structures = new Set(possibles.map((s) => s.osm));
  if (structures.size > 1) return null;
  const [structure] = structures;
  const ecrit = ici ? horairesEcrits(texte, aujourdhui) : null;
  // The table that visitors read and the data that engines read come from two hands: when they differ, the site says nothing.
  if (structure && ecrit && (ecart(structure, ecrit, aujourdhui) ?? 0) >= ECART_MIN) return null;
  return structure ?? ecrit;
}

function horairesEcrits(texte: readonly string[], aujourdhui: string): string | null {
  const blocs = blocsHoraires(texte);
  const ecrits = new Set<string>();
  for (const b of blocs) {
    const h = lireHoraires(b, aujourdhui);
    // One unread table is enough to doubt the others.
    if (!h) return null;
    ecrits.add(h);
  }
  const [seul] = ecrits;
  return ecrits.size === 1 && joursOuverts(seul, aujourdhui) >= 3 && !parDefaut(seul) ? seul : null;
}

export async function lireSite(client: Pick<ClientPages, "page">, cible: Cible, aujourdhui: string): Promise<LectureSite> {
  try {
    const accueil = await client.page(cible.site);
    // The domain may have been sold, or send to a social network: elsewhere, the page must name the street.
    const ailleurs = domaine(accueil.url) !== domaine(cible.site);
    const rien: LectureSite = { lu_le: aujourdhui, statut: "rien", ...(ailleurs && { detail: `renvoie vers ${new URL(accueil.url).hostname}` }) };
    if (!siteOfficiel(accueil.url) || (ailleurs && !nommeRue(lignes(load(accueil.html)).join(" "), cible.adresse))) return rien;
    const premier = horairesDansPage(accueil, cible, aujourdhui);
    if (premier) return { lu_le: aujourdhui, statut: "horaires", horaires: premier, url: accueil.url };
    for (const url of pagesHoraires(load(accueil.html), accueil.url)) {
      try {
        const page = await client.page(url);
        const horaires = siteOfficiel(page.url) && horairesDansPage(page, cible, aujourdhui);
        if (horaires) return { lu_le: aujourdhui, statut: "horaires", horaires, url: page.url };
      } catch {
        // That page is closed to robots or broken; the next one may not be.
      }
    }
    return rien;
  } catch (erreur) {
    const detail = erreur instanceof Error ? erreur.message : String(erreur);
    return { lu_le: aujourdhui, statut: erreur instanceof Refus ? "refus" : "panne", detail };
  }
}
