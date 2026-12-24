/** Places the sources have and the guide does not: same sorting as scripts/guide/construire.mjs. */
import {
  APIDAE_UNIVERS,
  BAR,
  SANS_NOM,
  UNIVERS_OSM,
  adresseApidae,
  adresseOsm,
  arrondissementDe,
  genresNuit,
  maps,
  oui,
  premiere,
} from "../guide/classer.mjs";
import { cle, metres, ressemblance, slug, trouver } from "../guide/commun.mjs";
import { TOURISME, urlOsm } from "./deriver";
import type { Polygones } from "./sources";
import type { ElementOsm, Fiche, LieuTourisme } from "./types";

export type Rang = { readonly soir: true } | { readonly soir: false; readonly univers: string; readonly genre: string };

/** Where an element of the map belongs in the guide, or null when it does not. */
export function rangOsm(o: ElementOsm, polygones: Polygones): Rang | null {
  if (BAR.test(o.t.amenity ?? "")) return o.nom ? { soir: true } : null;
  if (/^(no|private)$/.test(o.t.access ?? "") || !arrondissementDe(polygones, o.position)) return null;
  const u = UNIVERS_OSM.find(([, , test]) => (test as (t: ElementOsm["t"]) => boolean)(o.t)) as [string, string] | undefined;
  if (!u || !(o.nom || u[1] in SANS_NOM)) return null;
  if (/^(chocolatier|boulangerie|librairie|friperie|glacier)$/.test(u[1]) && !o.t.opening_hours) return null;
  return { soir: false, univers: u[0], genre: u[1] };
}

export function rangTourisme(a: LieuTourisme, polygones: Polygones): Rang | null {
  const u = APIDAE_UNIVERS(a.p) as [string, string] | null;
  if (!u || a.p.theme.every((t) => t === "Nocturne") || !arrondissementDe(polygones, a.position)) return null;
  return { soir: false, univers: u[0], genre: u[1] };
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
  { polygones, aujourdhui, pris }: { polygones: Polygones; aujourdhui: string; pris: Set<string> }
): Fiche {
  const position = (o ?? a)!.position;
  const t = o?.t ?? {};
  const adresse = ((o && adresseOsm(t)) ?? (a && adresseApidae(a.p)) ?? null) as string | null;
  const arrondissement = arrondissementDe(polygones, position) as string | null;
  const base = slug(nom) || "lieu";
  let s = base;
  for (let n = 2; pris.has(s); n++) s = `${base}-${n}`;
  pris.add(s);
  const genres = rang.soir ? (genresNuit(o, [], undefined) as string[]) : [];
  const commun = {
    adresse,
    arrondissement,
    // The query stops at the limits of Lyon and Villeurbanne.
    commune: arrondissement ? "Lyon" : o ? "Villeurbanne" : null,
    coordonnees: { lat: +position.lat.toFixed(6), lng: +position.lng.toFixed(6) },
    horaires_osm: null,
    horaires_texte: null,
    site_web: null,
    instagram: null,
    telephone: null,
    google_maps: maps(nom, adresse),
    acces_fauteuil: null,
  };
  const fin = {
    sources: [
      ...(o ? [{ nom: "OpenStreetMap", url: urlOsm(o.ref), date: t["check_date:opening_hours"] ?? t.check_date ?? t["survey:date"] ?? null }] : []),
      ...(a ? [{ ...TOURISME, date: a.p.datemaj.slice(0, 10) }] : []),
    ],
    date_maj: aujourdhui,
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
