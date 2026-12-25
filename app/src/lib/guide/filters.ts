import { haversineDistance } from "@/lib/utils/geo";
import { UNIVERS, type Lieu, type LieuListe, type LieuPoint, type Univers } from "@/types/guide";
import { universOf } from "./genres";
import { finder } from "./find";
import { isOpenAt, isOpenLate, lyonDate, tonightRank, weekMinute } from "./hours";
import { zoneOf } from "./line";
import { PINTE_MAX, estRecent, happyHourA } from "./tarifs";
import { soireeDouteuse } from "@/lib/soir/soiree";

/** Yes/no filters, each one a `=1` parameter of the address. */
export const TOGGLES = ["visite", "terrasse", "gratuit", "wifi", "fauteuil", "cite", "pinte", "happy", "happy_maintenant"] as const;
export type Toggle = (typeof TOGGLES)[number];
export const OPENINGS = ["maintenant", "tard"] as const;
export type Opening = (typeof OPENINGS)[number];
export const SORTS = ["guides", "soir", "distance", "nom"] as const;
export type Sort = (typeof SORTS)[number];

/** The filters shared by the explorer, the map and /api/guide, under the names they have in the address. */
export interface GuideFilters {
  readonly univers: Univers | null;
  /** Any of them is enough. */
  readonly genre: readonly string[];
  readonly q: string;
  readonly ouvert: Opening | null;
  /** What to see on a first visit, the essential first. */
  readonly visite: boolean;
  readonly terrasse: boolean;
  readonly gratuit: boolean;
  readonly wifi: boolean;
  readonly fauteuil: boolean;
  readonly cite: boolean;
  /** A pint at PINTE_MAX euros or less, outside the happy hour. */
  readonly pinte: boolean;
  readonly happy: boolean;
  readonly happy_maintenant: boolean;
  /** One of ZONES: a district of Lyon, or Villeurbanne. */
  readonly arrondissement: string | null;
  readonly pres: { readonly lat: number; readonly lng: number } | null;
  /** Km around `pres`; no limit when null. */
  readonly rayon: number | null;
  /** Only these ids: the favourites, which live in the browser. */
  readonly ids: readonly string[] | null;
  /** Also show the places that do not say, after the others. */
  readonly inconnus: boolean;
}

/** What a filter can be blamed for, in the order the page offers to remove it. */
export type Criterion = "q" | "ouvert" | Toggle | "arrondissement" | "rayon" | "genre" | "univers" | "ids";

const oneOf = <T extends string>(list: readonly T[], value: string | null): T | null =>
  list.find((v) => v === value) ?? null;

/** "45.757,4.832" → a point, null when it is not one. */
export function parsePoint(value: string | null): GuideFilters["pres"] {
  const [lat, lng] = (value ?? "").split(",").map(Number);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

const list = (value: string | null) => (value ?? "").split(",").filter(Boolean);

export function parseFilters(params: Pick<URLSearchParams, "get">): GuideFilters {
  const on = (key: string) => params.get(key) === "1";
  const pres = parsePoint(params.get("pres"));
  const rayon = Number(params.get("rayon"));
  const ids = params.get("ids");
  return {
    univers: oneOf(UNIVERS, params.get("univers")),
    genre: list(params.get("genre")),
    q: params.get("q")?.trim() ?? "",
    ouvert: oneOf(OPENINGS, params.get("ouvert")),
    visite: on("visite"),
    terrasse: on("terrasse"),
    gratuit: on("gratuit"),
    wifi: on("wifi"),
    fauteuil: on("fauteuil"),
    cite: on("cite"),
    pinte: on("pinte"),
    happy: on("happy"),
    happy_maintenant: on("happy_maintenant"),
    arrondissement: params.get("arrondissement"),
    pres,
    rayon: pres && rayon > 0 ? rayon : null,
    ids: ids === null ? null : list(ids),
    inconnus: on("inconnus"),
  };
}

/** True, false, or null when nothing is known about it. `minute` is one of the week, `today` the date in Lyon. */
export function toggleValue(lieu: Lieu, toggle: Toggle, minute = weekMinute(), today = lyonDate()): boolean | null {
  // Nobody looks for the price of a pint in a museum: only the evening can be silent about it.
  const unknown = lieu.univers === "sortir" ? null : false;
  const tarif = lieu.tarif && estRecent(lieu.tarif, today) ? lieu.tarif : null;
  switch (toggle) {
    case "pinte":
      return tarif?.pinte === undefined ? unknown : tarif.pinte <= PINTE_MAX;
    case "happy":
      return tarif?.happy_hours ? true : unknown;
    case "happy_maintenant":
      if (!tarif?.happy_hours || !lieu.ouvertures || soireeDouteuse(today)) return unknown;
      return happyHourA(lieu, minute) !== null;
    case "visite":
      return lieu.visite !== null;
    case "terrasse":
      return lieu.terrasse;
    case "wifi":
      return lieu.wifi;
    case "fauteuil":
      return lieu.acces_fauteuil;
    case "gratuit":
      return lieu.gratuit ?? (lieu.tarif_min || lieu.visite?.tarif_plein_eur ? false : null);
    case "cite":
      return lieu.guides.length > 0;
  }
}

export interface GuideResults {
  /** Best first; with `inconnus`, the places that do not say come after the others. */
  readonly lieux: readonly { readonly lieu: Lieu; readonly distance?: number }[];
  /** Places that meet every filter known for them, but lack at least one piece of information. */
  readonly inconnus: { readonly total: number; readonly par: Partial<Record<Criterion, number>> };
  readonly facettes: {
    /** Results if this were the choice, everything else unchanged. */
    readonly univers: Partial<Record<Univers, number>>;
    readonly genres: Record<string, number>;
    readonly arrondissements: Record<string, number>;
    /** Results left if this filter were added. */
    readonly filtres: Record<Toggle, number>;
  };
  /** Results if this one filter were removed, for the filters in use. */
  readonly elargir: Partial<Record<Criterion, number>>;
  /** What was searched instead of the words typed, when those gave nothing: a typing mistake. */
  readonly corrige: string | null;
  /** The metro station named in the search: the list is that of the places around it, the nearest first. */
  readonly station: string | null;
}

const names = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

/** How much a place has to show, to rank those no guide sets apart. */
const richness = (l: Lieu) =>
  [l.ouvertures, l.adresse, l.description, l.site_web, l.instagram, l.telephone, l.genres[1]].filter(Boolean).length;

/**
 * Applies the filters in one pass. A place that lacks an information is never
 * dropped in silence: it is counted in `inconnus`.
 */
export function filterGuide(
  all: readonly Lieu[],
  f: GuideFilters,
  minute: number,
  sort: Sort = "guides",
  today: string = lyonDate(),
): GuideResults {
  const kept: { lieu: Lieu; distance?: number; score: number; unknown: boolean }[] = [];
  const par: Partial<Record<Criterion, number>> = {};
  const elargir: Partial<Record<Criterion, number>> = {};
  const univers: Partial<Record<Univers, number>> = {};
  const genres: Record<string, number> = {};
  const arrondissements: Record<string, number> = {};
  const filtres = Object.fromEntries(TOGGLES.map((k) => [k, 0])) as Record<Toggle, number>;
  const add = (counts: Record<string, number | undefined>, key: string) => (counts[key] = (counts[key] ?? 0) + 1);
  const ids = f.ids && new Set(f.ids);
  const search = f.q ? finder(all, f.q) : null;
  const from = f.pres ?? search?.station ?? null;
  let unknownTotal = 0;

  for (const lieu of all) {
    const fails: Criterion[] = [];
    const unknown: Criterion[] = [];
    const zone = zoneOf(lieu);
    const check = (key: Criterion, value: boolean | null) => {
      if (value === false) fails.push(key);
      else if (value === null) unknown.push(key);
    };

    if (ids) check("ids", ids.has(lieu.id));
    if (f.univers) check("univers", universOf(lieu).includes(f.univers));
    if (f.genre.length > 0)
      check(
        "genre",
        f.genre.some((g) => lieu.genres.includes(g)),
      );
    const score = search ? search.score(lieu) : 0;
    if (search) check("q", score > 0);
    if (f.arrondissement) check("arrondissement", zone === f.arrondissement);
    if (f.ouvert) check("ouvert", (f.ouvert === "tard" ? isOpenLate : isOpenAt)(lieu.ouvertures, minute));
    for (const key of TOGGLES) if (f[key]) check(key, toggleValue(lieu, key, minute, today));
    const distance = from
      ? haversineDistance(from.lat, from.lng, lieu.coordonnees.lat, lieu.coordonnees.lng)
      : undefined;
    if (f.rayon && distance !== undefined) check("rayon", distance <= f.rayon);

    const misses = [...fails, ...unknown];
    if (misses.length === 1) add(elargir, misses[0]);
    if (misses.every((m) => m === "univers" || m === "genre")) universOf(lieu).forEach((u) => add(univers, u));
    if (misses.every((m) => m === "genre")) lieu.genres.forEach((g) => add(genres, g));
    if (zone && misses.every((m) => m === "arrondissement")) add(arrondissements, zone);
    if (misses.length === 0) for (const key of TOGGLES) if (toggleValue(lieu, key, minute, today)) filtres[key]++;

    if (fails.length > 0) continue;
    if (unknown.length > 0) {
      unknownTotal++;
      unknown.forEach((key) => add(par, key));
      if (!f.inconnus) continue;
    }
    kept.push({ lieu, distance, score, unknown: unknown.length > 0 });
  }

  // Tonight's places in order: open now, open later, silent, closed.
  const rank = new Map(sort === "soir" ? kept.map(({ lieu }) => [lieu.id, tonightRank(lieu.ouvertures, minute)]) : []);
  const byName = (a: Lieu, b: Lieu) => names.compare(a.nom, b.nom);
  kept.sort((a, b) => {
    if (a.unknown !== b.unknown) return a.unknown ? 1 : -1;
    if (sort === "nom") return byName(a.lieu, b.lieu);
    if (sort === "distance" && from) return a.distance! - b.distance!;
    if (sort === "guides" && search?.station) return b.score - a.score || a.distance! - b.distance!;
    return (
      (rank.get(a.lieu.id) ?? 0) - (rank.get(b.lieu.id) ?? 0) ||
      b.score - a.score ||
      (f.visite ? (a.lieu.visite?.priorite ?? 9) - (b.lieu.visite?.priorite ?? 9) : 0) ||
      b.lieu.guides.length - a.lieu.guides.length ||
      Number(b.lieu.visite !== null) - Number(a.lieu.visite !== null) ||
      richness(b.lieu) - richness(a.lieu) ||
      byName(a.lieu, b.lieu)
    );
  });

  // `elargir` counts what one filter alone keeps out: add what already matches.
  const strict = kept.filter((k) => !k.unknown).length;
  const active = (Object.keys(elargir) as Criterion[]).map((key) => [key, elargir[key]! + strict]);
  return {
    lieux: kept.map(({ lieu, distance }) => ({ lieu, distance })),
    inconnus: { total: unknownTotal, par },
    facettes: { univers, genres, arrondissements, filtres },
    elargir: Object.fromEntries(active),
    corrige: search?.corrected ?? null,
    station: search?.station?.nom ?? null,
  };
}

export function toListe(lieu: Lieu, distance?: number, withVisit = false): LieuListe {
  return {
    id: lieu.id,
    nom: lieu.nom,
    slug: lieu.slug,
    ...(lieu.photo && { photo: lieu.photo }),
    univers: lieu.univers,
    genres: lieu.genres,
    adresse: lieu.adresse,
    arrondissement: lieu.arrondissement,
    commune: lieu.commune,
    coordonnees: lieu.coordonnees,
    ouvertures: lieu.ouvertures,
    ...(lieu.horaires_a_verifier && { horaires_a_verifier: true as const }),
    prix: lieu.prix,
    ...(lieu.tarif && estRecent(lieu.tarif, lyonDate()) && { tarif: lieu.tarif }),
    gratuit: lieu.gratuit,
    tarif_min: lieu.tarif_min,
    cuisine: lieu.cuisine.slice(0, 3),
    non_verifie: lieu.non_verifie,
    guides: lieu.guides.length,
    ...(withVisit && lieu.visite && { visite: { pourquoi: lieu.visite.pourquoi, duree_min: lieu.visite.duree_min } }),
    ...(distance !== undefined && { distance: Math.round(distance * 1000) / 1000 }),
  };
}

/** A dot as /api/guide/points sends it: 2,900 of them have to stay light. */
export type PackedPoint = readonly [
  id: string,
  slug: string,
  nom: string,
  univers: number,
  genre: string,
  zone: string | null,
  lat: number,
  lng: number,
];

export const packPoint = (l: Lieu): PackedPoint => [
  l.id,
  l.slug,
  l.nom,
  UNIVERS.indexOf(l.univers),
  l.genres[0],
  zoneOf(l),
  l.coordonnees.lat,
  l.coordonnees.lng,
];

export const unpackPoint = ([id, slug, nom, u, genre, zone, lat, lng]: PackedPoint): LieuPoint => ({
  id,
  slug,
  nom,
  univers: UNIVERS[u],
  genre,
  zone,
  coordonnees: { lat, lng },
});
