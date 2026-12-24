/** Places the sources have and the guide does not: same sorting as scripts/guide/construire.mjs. */
import {
  APIDAE_UNIVERS,
  SANS_NOM,
  UNIVERS_OSM,
  adresseApidae,
  adresseOsm,
  arrondissementDe,
  estBar,
  genresNuit,
  maps,
  oui,
  premiere,
} from "../guide/classer.mjs";
import { cle, metres, ressemblance, slug, trouver } from "../guide/commun.mjs";
import { TOURISME, urlOsm } from "./deriver";
import type { Polygones } from "./sources";
import type { ElementOsm, Fiche, LieuTourisme } from "./types";

/** Shops and tables come and go: one that nobody has touched on the map for that long is not added. */
const ANCIENNETE_MAX = 5 * 365 * 86_400_000;
const COMMERCES = /^(manger|shopping|loisirs)$/;
const oublie = (o: ElementOsm, aujourdhui: string) => o.modifie !== null && Date.parse(aujourdhui) - Date.parse(o.modifie) > ANCIENNETE_MAX;

export type Rang = { readonly soir: true } | { readonly soir: false; readonly univers: string; readonly genre: string };

/** Where an element of the map belongs in the guide, or null when it does not. */
export function rangOsm(o: ElementOsm, polygones: Polygones): Rang | null {
  if (estBar(o.t)) return o.nom ? { soir: true } : null;
  // The query stops at the limits of Lyon and Villeurbanne: both are in the guide.
  if (/^(no|private)$/.test(o.t.access ?? "") || !polygones.length) return null;
  const u = UNIVERS_OSM.find(([, , test]) => (test as (t: ElementOsm["t"]) => boolean)(o.t)) as [string, string] | undefined;
  if (!u || !(o.nom || u[1] in SANS_NOM)) return null;
  if (/^(chocolatier|boulangerie|librairie|friperie|glacier)$/.test(u[1]) && !o.t.opening_hours) return null;
  return { soir: false, univers: u[0], genre: u[1] };
}

const VILLEURBANNE = "69266";
const aVilleurbanne = (a: LieuTourisme) => a.p.insee === VILLEURBANNE || a.p.address?.postalCode === "69100";

export function rangTourisme(a: LieuTourisme, polygones: Polygones): Rang | null {
  const u = APIDAE_UNIVERS(a.p) as [string, string] | null;
  if (!u || a.p.theme.every((t) => t === "Nocturne") || !(arrondissementDe(polygones, a.position) || aVilleurbanne(a))) return null;
  return { soir: false, univers: u[0], genre: u[1] };
}

/** Same, for a place about to be added: what was kept before stays. */
export function rangNouveau(o: ElementOsm, polygones: Polygones, aujourdhui: string): Rang | null {
  const rang = rangOsm(o, polygones);
  return rang && (rang.soir || COMMERCES.test(rang.univers)) && oublie(o, aujourdhui) ? null : rang;
}

export const nomDe = (o: ElementOsm, rang: Rang): string => o.nom || SANS_NOM[(rang as { genre: keyof typeof SANS_NOM }).genre];

/** The record that already speaks of this place, if there is one. */
export function dejaLa(nom: string, position: Fiche["coordonnees"], fiches: readonly Fiche[]): Fiche | null {
  // "Terrain de basket" is the name of a hundred places: only the distance tells them apart.
  const generique = Object.values(SANS_NOM).includes(nom);
  const proches = fiches.filter((f) => metres(f.coordonnees, position) < (generique ? 90 : 300));
  if (generique) return proches.find((f) => cle(f.nom) === cle(nom)) ?? null;
  const t = trouver(nom, position, proches.map((f) => ({ nom: f.nom, position: f.coordonnees, fiche: f }))) as { fiche: Fiche } | null;
  return t?.fiche ?? proches.find((f) => ressemblance(f.nom, nom) > 0.6 && metres(f.coordonnees, position) < 25) ?? null;
}

export function creer(
  nom: string,
  rang: Rang,
  { o, a }: { o?: ElementOsm; a?: LieuTourisme },
  { polygones, pris }: { polygones: Polygones; pris: Set<string> }
): Fiche {
  const position = (o ?? a)!.position;
  const t = o?.t ?? {};
  const arrondissement = arrondissementDe(polygones, position) as string | null;
  const commune = arrondissement ? "Lyon" : "Villeurbanne";
  const lue = ((o && adresseOsm(t)) ?? (a && adresseApidae(a.p)) ?? null) as string | null;
  // Without a town on the map, the address says Lyon.
  const adresse = (!arrondissement && lue?.replace(/, (69100 )?(Lyon|Villeurbanne)$/i, ", 69100 Villeurbanne")) || lue;
  const base = slug(nom) || "lieu";
  let s = base;
  for (let n = 2; pris.has(s); n++) s = `${base}-${n}`;
  pris.add(s);
  const genres = rang.soir ? (genresNuit(o, [], undefined) as string[]) : [];
  const commun = {
    adresse,
    arrondissement,
    commune,
    coordonnees: { lat: +position.lat.toFixed(6), lng: +position.lng.toFixed(6) },
    horaires_osm: null,
    horaires_texte: null,
    site_web: null,
    instagram: null,
    telephone: null,
    google_maps: maps(nom, adresse ?? commune),
    acces_fauteuil: null,
  };
  const fin = {
    sources: [
      ...(o ? [{ nom: "OpenStreetMap", url: urlOsm(o.ref), date: t["check_date:opening_hours"] ?? t.check_date ?? t["survey:date"] ?? null }] : []),
      ...(a ? [{ ...TOURISME, date: a.p.datemaj.slice(0, 10) }] : []),
    ],
    date_maj: null,
    ouvertures: null,
  };
  const description = premiere(a?.p.descrcourtfr) as string | null;
  if (rang.soir) {
    return {
      id: `osm-${o!.ref.replace("/", "-")}`,
      nom,
      slug: s,
      type: genres.includes("club") ? "club" : "bar",
      genres,
      ...commun,
      quartier: null,
      description,
      ambiance: [],
      terrasse: null,
      wifi: null,
      manger: t.food || t.cuisine ? t.food !== "no" : null,
      cuisine: [],
      happy_hours_osm: null,
      prix: { pinte: null, cocktail: null },
      musique: [],
      non_verifie: [],
      guides: [],
      ...fin,
    };
  }
  const [min, max] = [a?.p.tarifmin ? +a.p.tarifmin : null, a?.p.tarifmax ? +a.p.tarifmax : null];
  const gratuit = oui(t.fee) === false || a?.p.tarifmax === 0;
  // Free and with a price: the sources contradict each other, neither is written.
  const net = !(gratuit && (min || max)) && !(min && max && min > max);
  return {
    id: o ? o.ref.replace("/", "-") : a!.id,
    nom,
    slug: s,
    univers: rang.univers,
    genre: rang.genre,
    ...commun,
    description,
    gratuit: net && gratuit ? true : null,
    tarif_min: net ? min : null,
    tarif_max: net ? max : null,
    cuisine: [],
    wikidata: t.wikidata ?? null,
    ...fin,
  };
}
