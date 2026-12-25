import type { PlacePhoto } from "@/types/guide";
import type { Coordonnees } from "@/types";
import { codeOf } from "./address";
import { inLanguage } from "@/lib/guide/english";
import { isOnPlan } from "@/lib/geo/lyon-plan";
import { closedDays } from "./hours";
import { readClosures } from "./closures";
import type { Funicular, Moment, Place, Role, Source, Theme } from "./types";
import { zoneOf } from "./zones";

/** A record of data/adresses.json or data/lieux.json, as scripts/guide/construire.mjs writes it. */
export interface GuideRecord {
  readonly id: string;
  readonly nom: string;
  readonly slug: string;
  readonly photo?: PlacePhoto;
  /** data/adresses.json */
  readonly univers?: string;
  readonly genre?: string;
  /** data/lieux.json */
  readonly type?: string;
  readonly genres?: readonly string[];
  readonly adresse: string | null;
  readonly arrondissement: string | null;
  readonly coordonnees: Coordonnees;
  readonly horaires_osm: string | null;
  readonly horaires_texte?: string | null;
  readonly horaires_a_verifier?: boolean;
  readonly ouvertures: readonly (readonly [number, number])[] | null;
  readonly site_web: string | null;
  readonly description: string | null;
  readonly gratuit?: boolean | null;
  readonly tarif_min?: number | null;
  readonly tarif_max?: number | null;
  readonly prix?: { readonly pinte: number | null; readonly cocktail: number | null };
  readonly guides?: readonly Source[];
  readonly sources: readonly Source[];
  readonly visite?: Visit | null;
}

type Texts = { readonly fr: string | null; readonly en: string | null };

export interface Visit {
  readonly priorite: number | null;
  readonly duree_min: number | null;
  readonly moments: readonly string[] | null;
  readonly interieur: boolean | null;
  readonly reservation: string | boolean | null;
  readonly fermetures: string | readonly string[] | null;
  readonly tarif_plein_eur: number | null;
  readonly tarif_etudiant_eur: number | null;
  readonly note_tarif: string | null;
  readonly transport: string | null;
  readonly saison: string | null;
  readonly pourquoi: Texts;
  readonly conseil: Texts;
  readonly sources: readonly string[] | null;
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Lengths we give when no source does; the page says so. */
const USUAL_MINUTES: Record<string, number> = {
  musee: 75,
  marche: 40,
  escalade: 90,
  piscine: 75,
  bar: 60,
  club: 120,
};

/** "Juin et juillet" → [6, 7]; "de juin à début septembre" → [6, 7, 8, 9]. */
export function readMonths(season: string | null): number[] | null {
  const found = [...plain(season ?? "").matchAll(new RegExp(MONTHS.join("|"), "g"))].map(
    ([m]) => MONTHS.indexOf(m) + 1,
  );
  if (found.length === 0) return null;
  const [first, last] = [found[0], found[found.length - 1]];
  return Array.from({ length: ((last - first + 12) % 12) + 1 }, (_, i) => ((first - 1 + i) % 12) + 1);
}

const MONTHS = [
  "janvier",
  "fevrier",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "aout",
  "septembre",
  "octobre",
  "novembre",
  "decembre",
];

function readMoments(moments: readonly string[] | null | undefined): Moment[] {
  const found = new Set<Moment>();
  for (const m of (moments ?? []).map(plain)) {
    if (/matin|marche/.test(m)) found.add("matin");
    if (/midi/.test(m) && !/apres/.test(m)) found.add("midi");
    if (/apres|journee/.test(m)) found.add("apres-midi");
    if (/coucher|sunset|crepuscule/.test(m)) found.add("coucher");
    if (/soir/.test(m)) found.add("soir");
    if (/nuit/.test(m)) found.add("nuit");
  }
  return [...found];
}

const VIEW =
  /belvedere|panorama|point de vue|\bvues? (vers|sur|jusqu)|ouvert sur la ville|d'un coup d'oeil|chaises-sculptures/;
const evening = (r: GuideRecord) => {
  const moments = r.visite?.moments ?? [];
  return moments.length > 0 && moments.every((m) => /soir|nuit/.test(m));
};

function themesOf(r: GuideRecord): Theme[] {
  if (r.type || (r.univers === "loisirs" && evening(r))) return ["fetes"];
  const about = plain(`${r.nom} ${r.visite?.pourquoi.fr ?? ""}`)
    .replace(/œ/g, "oe")
    .replace(/’/g, "'");
  const view = r.genre === "vue" || (Boolean(r.visite) && r.univers !== "manger" && VIEW.test(about));
  const theme = ((): Theme => {
    switch (r.univers) {
      case "culture":
      case "shopping":
        return "culture";
      case "manger":
        return "manger";
      case "sport":
      case "nature":
        return "sport";
      case "loisirs":
        return /^(jardin|cour|cloitre)\b/.test(plain(r.nom)) ? "patrimoine" : r.visite?.interieur ? "culture" : "sport";
      default:
        return "patrimoine";
    }
  })();
  return !view ? [theme] : r.univers === "nature" ? ["vues", "sport"] : [theme, "vues"];
}

const TABLE = new Set(["bouchon", "restaurant"]);

function rolesOf(r: GuideRecord): Role[] {
  if (themesOf(r)[0] === "fetes") return ["bar"];
  if (r.univers !== "manger") return ["visit"];
  // The halls themselves, not a restaurant that trades inside them.
  if (r.visite && /\bhalles?\b/.test(plain(r.nom))) return ["visit", "meal"];
  if (TABLE.has(r.genre ?? "")) return ["meal"];
  // Among the selection, a table is somewhere one stays an hour; a chocolate shop or a market is a visit.
  return (r.visite?.duree_min ?? 0) >= 60 && (r.visite?.moments ?? []).includes("midi") ? ["meal"] : ["visit"];
}

function priorityOf(r: GuideRecord): Place["priority"] {
  const p = r.visite?.priorite;
  if (p === 1 || p === 2 || p === 3) return p;
  const guides = r.guides?.length ?? 0;
  return guides >= 3 ? 2 : guides >= 1 ? 3 : 4;
}

/** A funicular line stopped for works, as data/pratique.json gives it. */
export interface LineWorks {
  readonly ligne: string;
  readonly du: string;
  readonly au: string;
}

/** The lines the sources give to climb to a place on the hill. */
function funicularOf(r: GuideRecord, works: readonly LineWorks[]): Funicular[] {
  if (zoneOf(r.coordonnees).id !== "fourviere") return [];
  const lines = new Set((r.visite?.transport ?? "").match(/\bF[12]\b/g) ?? []);
  return [...lines].sort().map((line) => {
    const stop = works.find((w) => w.ligne === line);
    return { line, works: stop ? { from: stop.du, to: stop.au } : null };
  });
}

/** The place in one language. */
export function toPlace(r: GuideRecord, locale: string, works: readonly LineWorks[] = []): Place {
  const v = r.visite ?? null;
  const lang = locale === "en" ? "en" : "fr";
  const genre = r.type
    ? r.type === "club"
      ? "club"
      : (r.genres?.[0] ?? "bar")
    : r.univers === "nature" && r.genre !== "vue"
      ? "parc"
      : (r.genre ?? "");
  const closures = Array.isArray(v?.fermetures) ? v.fermetures.join(", ") : ((v?.fermetures as string | null) ?? null);
  const read = readClosures(closures, r.ouvertures !== null);
  const noted = (text: string | null | undefined) => (text ? inLanguage(text, lang).text : null);
  const usual = USUAL_MINUTES[r.type ?? genre] ?? 60;
  const [low, high] = [r.tarif_min ?? null, r.tarif_max ?? null];
  const meal = rolesOf(r).includes("meal");
  return {
    id: r.id,
    code: codeOf(r.id),
    nom: r.nom.replace(/\s*\*+$/, ""),
    slug: r.slug,
    ...(r.photo && { photo: r.photo }),
    roles: rolesOf(r),
    themes: themesOf(r),
    genre,
    coordonnees: r.coordonnees,
    adresse: r.adresse,
    arrondissement: r.arrondissement,
    priority: priorityOf(r),
    minutes: v?.duree_min ?? usual,
    minutesKnown: Boolean(v?.duree_min),
    moments: readMoments(v?.moments),
    interior:
      v?.interieur ?? (genre === "marche" ? false : ["musee", "escalade", "piscine"].includes(genre) ? true : null),
    hours: r.ouvertures,
    hoursText: r.horaires_texte ?? null,
    ...(r.horaires_a_verifier && { disputed: true }),
    closed: {
      ...read,
      weekdays: [...new Set([...(r.ouvertures ? closedDays(r.ouvertures) : []), ...read.weekdays])].sort(),
    },
    closures: noted(closures),
    season: noted(v?.saison),
    months: readMonths(v?.saison ?? null),
    free: r.gratuit ?? (v?.tarif_plein_eur === 0 ? true : null),
    price: v?.tarif_plein_eur ?? null,
    studentPrice: v?.tarif_etudiant_eur ?? null,
    priceNote: noted(v?.note_tarif),
    priceRange: meal && !v && low && high && high >= low ? [low, high] : null,
    booking: typeof v?.reservation === "boolean" ? (v.reservation ? "oui" : null) : (v?.reservation ?? null),
    transport: noted(v?.transport),
    why: v?.pourquoi[lang] ?? (lang === "fr" ? r.description : null),
    tip: v?.conseil[lang] ?? null,
    website: r.site_web,
    funicular: funicularOf(r, works),
    auto: r.genre !== "excursion" && isOnPlan(r.coordonnees),
    sources: [...(v?.sources ?? []).map(sourceOf), ...(r.guides ?? []), ...r.sources].filter(
      (s, i, all) => all.findIndex((x) => x.url === s.url) === i,
    ),
  };
}

const sourceOf = (url: string): Source => ({ nom: new URL(url).hostname.replace(/^www\./, ""), url, date: null });

/** What completes the selection: places whose hours are known, of the kinds a visitor needs. */
export function belongs(r: GuideRecord): boolean {
  if (r.visite) return true;
  if (!r.arrondissement || !r.ouvertures) return false;
  if (r.genres?.includes("strip-club")) return false;
  if (r.type) return (r.guides?.length ?? 0) > 0 || (r.type === "club" && Boolean(r.site_web));
  if (r.univers === "manger") {
    return (r.genre === "bouchon" || r.genre === "restaurant") && (r.tarif_min ?? 0) <= 60 && r.sources.length > 0;
  }
  return r.genre === "escalade" || r.genre === "piscine";
}
