/** The open data the places come from. Each reader throws when its source is down. */
import type { ElementOsm, LieuTourisme, Piscine, Position, Tags } from "./types";

export const USER_AGENT = "agenda-collector/1.0";
const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Public servers whose rules accept a few queries a week for any project:
 * OpenStreetMap France (under 1,000 a day), then Private.coffee (no limit).
 * The main one, overpass-api.de, keeps regular runs for the upkeep of the map.
 */
const OVERPASS = ["https://overpass.openstreetmap.fr/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const WFS = (espace: string, couche: string) =>
  `https://data.grandlyon.com/geoserver/${espace}/ows?${new URLSearchParams({
    SERVICE: "WFS",
    VERSION: "2.0.0",
    request: "GetFeature",
    outputFormat: "application/json",
    SRSNAME: "EPSG:4326",
    typename: `${espace}:${couche}`,
  })}`;

async function json<T>(url: string, options: RequestInit = {}): Promise<T> {
  for (let essai = 1; ; essai++) {
    let raison: string;
    try {
      const r = await fetch(url, { ...options, headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(120_000) });
      const texte = await r.text();
      if (r.ok && texte.trimStart().startsWith("{")) return JSON.parse(texte) as T;
      raison = r.ok ? "réponse illisible" : `réponse ${r.status}`;
      // Refused: asking again would be insisting. Too many requests or a server in trouble: later.
      if (r.status >= 400 && r.status < 500 && r.status !== 429) throw new TypeError(raison);
    } catch (erreur) {
      if (erreur instanceof TypeError && /^réponse/.test(erreur.message)) throw erreur;
      raison = erreur instanceof Error ? erreur.message : String(erreur);
    }
    if (essai === 4) throw new Error(raison);
    await attendre(Math.min(5000 * essai, 20_000));
  }
}

// ── OpenStreetMap ──────────────────────────────────────────────────────────

const ZONE = 'area["ref:INSEE"~"^(69123|69266)$"]["boundary"="administrative"]->.l;'; // Lyon and Villeurbanne
const REQUETES = [
  `nwr["amenity"~"^(bar|pub|nightclub|biergarten|restaurant|cafe|fast_food|ice_cream|music_venue|theatre|arts_centre|casino|events_venue|community_centre|hookah_lounge|karaoke_box)$"]["name"](area.l);
nwr["disused:amenity"](area.l);nwr["tourism"="hotel"]["name"](area.l);nwr["leisure"~"^(dance|bowling_alley|amusement_arcade|escape_game)$"]["name"](area.l);`,
  `nwr["tourism"~"^(museum|gallery|viewpoint|attraction|theme_park)$"]["name"](area.l);nwr["amenity"~"^(cinema|marketplace|library|coworking_space|university)$"]["name"](area.l);
nwr["leisure"~"^(park|garden|sports_centre|fitness_centre|sports_hall|stadium|swimming_pool|swimming_area)$"]["name"](area.l);nwr["historic"]["name"]["wikidata"](area.l);nwr["club"]["name"](area.l);`,
  `nwr["leisure"~"^(pitch|track|fitness_station)$"](area.l);nwr["sport"~"climbing|table_tennis|skateboard|basketball|petanque|boules"](area.l);
nwr["shop"~"^(bakery|cheese|chocolate|books|games|second_hand|wine|beverages|alcohol)$"]["name"](area.l);`,
];

interface Brut {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  timestamp?: string;
  tags?: Tags;
}

/** Only what describes the place: who edited it is dropped here. */
export function elements(reponse: { elements?: Brut[]; remark?: string }): ElementOsm[] {
  // Overpass answers 200 with a remark, and half of the data, when it runs out of time.
  if (reponse.remark) throw new Error(`réponse incomplète : ${reponse.remark.slice(0, 80)}`);
  return (reponse.elements ?? []).flatMap((e) => {
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    if (!lat || !lng) return [];
    const t = e.tags ?? {};
    return [{ ref: `${e.type}/${e.id}`, nom: t.name ?? "", t, position: { lat, lng }, modifie: e.timestamp?.slice(0, 10) ?? null }];
  });
}

async function overpass(corps: string): Promise<ElementOsm[]> {
  const erreurs: string[] = [];
  for (const serveur of OVERPASS) {
    try {
      const body = new URLSearchParams({ data: `[out:json][timeout:90];${corps}out center meta;` });
      return elements(await json(serveur, { method: "POST", body }));
    } catch (erreur) {
      erreurs.push(`${new URL(serveur).hostname} : ${erreur instanceof Error ? erreur.message : erreur}`);
    }
  }
  throw new Error(erreurs.join(" ; "));
}

export async function lireOsm(): Promise<Map<string, ElementOsm>> {
  const tous = new Map<string, ElementOsm>();
  for (const requete of REQUETES) {
    for (const e of await overpass(`${ZONE}(${requete});`)) tous.set(e.ref, e);
    await attendre(8000);
  }
  return tous;
}

/** Elements by reference, whatever they have become. One missing from the answer was deleted. */
export async function relireOsm(refs: readonly string[]): Promise<Map<string, ElementOsm>> {
  if (!refs.length) return new Map();
  const par = (type: string) => refs.filter((r) => r.startsWith(`${type}/`)).map((r) => r.split("/")[1]);
  const parties = ["node", "way", "relation"].flatMap((t) => (par(t).length ? [`${t}(id:${par(t).join(",")});`] : []));
  return new Map((await overpass(`(${parties.join("")});`)).map((e) => [e.ref, e]));
}

// ── Métropole de Lyon and ONLYLYON Tourisme ────────────────────────────────

interface Geo<P> {
  features: { properties: P; geometry: { type: string; coordinates: unknown } | null }[];
}

export async function lireTourisme(): Promise<Map<string, LieuTourisme>> {
  const { features } = await json<Geo<LieuTourisme["p"]>>(WFS("onlylyon-tourisme-et-congres", "apd_apidae.apdlieutourisme_latest"));
  return tourisme(features);
}

export function tourisme(features: Geo<LieuTourisme["p"]>["features"]): Map<string, LieuTourisme> {
  return new Map(
    features.flatMap(({ properties: p, geometry }) => {
      if (!geometry?.coordinates || !p.idsitra || !(p.datemaj >= "2024")) return [];
      const [lng, lat] = geometry.coordinates as number[];
      const id = `apidae-${p.idsitra}`;
      return [[id, { id, nom: p.nom.trim(), p, position: { lat, lng } }] as const];
    })
  );
}

export type Polygones = { geometry: { type: string; coordinates: never }; properties: { insee: string } }[];
export const lireArrondissements = async (): Promise<Polygones> =>
  (await json<{ features: Polygones }>(WFS("metropole-de-lyon", "adr_voie_lieu.adrarrond"))).features;

export async function lirePiscines(): Promise<Piscine[]> {
  const { features } = await json<Geo<{ nom?: string; horaires?: string; datemaj?: string }>>(
    WFS("metropole-de-lyon", "adr_voie_lieu.adrequippiscinepct")
  );
  return features.flatMap(({ properties: p, geometry }) => {
    if (!p.nom || !p.horaires || !p.datemaj || !geometry) return [];
    const [lng, lat] = geometry.coordinates as number[];
    // The layer only keeps closures ("closed", or a list of holidays) for pools it does not follow any more.
    if (!/\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/.test(p.horaires.replace(/closed[^;]*/g, ""))) return [];
    return [{ genre: "piscine" as const, nom: p.nom, position: { lat, lng }, horaires: p.horaires, date: p.datemaj.slice(0, 10) }];
  });
}

/** The parks whose town gives hours: only Villeurbanne does today, for the whole town and as of 2022. */
export async function lireParcs(): Promise<Piscine[]> {
  const { features } = await json<Geo<{ nom?: string; horaires?: string; last_update_fme?: string }>>(
    WFS("metropole-de-lyon", "com_donnees_communales.comparcjardin_1_0_0")
  );
  return features.flatMap(({ properties: p, geometry }) => {
    const contour = (geometry?.coordinates as number[][][][] | undefined)?.[0]?.[0];
    if (!p.nom || !p.horaires || !p.last_update_fme || geometry?.type !== "MultiPolygon" || !contour?.length) return [];
    const moyenne = (i: 0 | 1) => contour.reduce((n, c) => n + c[i], 0) / contour.length;
    return [{ genre: "parc" as const, nom: p.nom, position: { lat: moyenne(1), lng: moyenne(0) }, horaires: p.horaires, date: p.last_update_fme.slice(0, 10) }];
  });
}

/** Address nearest to a point, from the national address base; null when none is within 40 m. */
export async function adresseProche({ lat, lng }: Position): Promise<string | null> {
  const r = await json<{ features?: { properties: { name: string; postcode: string; city: string; distance: number } }[] }>(
    `https://data.geopf.fr/geocodage/reverse?${new URLSearchParams({ lat: `${lat}`, lon: `${lng}`, limit: "1", type: "housenumber" })}`
  );
  await attendre(100);
  const p = r.features?.[0]?.properties;
  return p && p.distance < 40 ? `${p.name}, ${p.postcode} ${p.city}` : null;
}

// ── Sirene ─────────────────────────────────────────────────────────────────

export interface Etablissement {
  siret: string;
  etat_administratif: string;
  date_fermeture?: string | null;
  adresse: string;
  liste_enseignes?: string[] | null;
  nom_commercial?: string | null;
  nom_complet: string;
}

export async function chercherSirene(nom: string, codePostal: string): Promise<Etablissement[]> {
  const url = `https://recherche-entreprises.api.gouv.fr/search?${new URLSearchParams({ q: nom, code_postal: codePostal, per_page: "10" })}`;
  const { results } = await json<{ results?: { nom_complet: string; matching_etablissements?: Omit<Etablissement, "nom_complet">[] }[] }>(url);
  await attendre(250);
  return (results ?? []).flatMap((e) => (e.matching_etablissements ?? []).map((m) => ({ ...m, nom_complet: e.nom_complet })));
}
