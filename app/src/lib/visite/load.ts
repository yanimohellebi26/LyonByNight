import { existsSync, readFileSync } from "fs";
import { photoForList } from "@/lib/data/photos";
import { visible } from "@/lib/data/visible";
import { implausible } from "@/lib/guide/hours";
import { getDataFilePath } from "@/lib/utils/data-path";
import type { Univers } from "@/types/guide";
import type { Highlight } from "./highlights";
import { belongs, toPlace, type GuideRecord, type LineWorks } from "./places";
import { codeOf } from "./address";
import type { Place } from "./types";

function read<T>(file: string): T[] {
  const path = getDataFilePath(file);
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf-8")) as T[]) : [];
}

/** An entry of data/pratique.json: tickets, passes, rules, each with its sources. */
export interface PracticalEntry {
  readonly id: string;
  readonly categorie: string;
  readonly titre_fr: string;
  readonly titre_en: string;
  readonly description_fr: string;
  readonly description_en: string;
  readonly tarifs: readonly { readonly libelle_fr: string; readonly libelle_en: string; readonly prix_eur: number }[];
  readonly conseil_fr: string | null;
  readonly conseil_en: string | null;
  readonly fermetures?: readonly LineWorks[];
  readonly sources: readonly string[];
  readonly verifie_le: string;
}

let practical: readonly PracticalEntry[] | null = null;
export const loadPractical = () => (practical ??= read<PracticalEntry>("pratique.json"));

let highlights: readonly Highlight[] | null = null;
export const loadHighlights = () => (highlights ??= read<Highlight>("temps-forts.json"));

let records: readonly GuideRecord[] | null = null;
/** The photographs are in a file of their own (data/photos.json); hours that cannot be right are left out. */
const loadRecords = () =>
  (records ??= [...read<GuideRecord>("adresses.json"), ...read<GuideRecord>("lieux.json")].map((stored) => {
    const r = visible(stored);
    const photo = photoForList(r.slug);
    const wrong = implausible((r.univers as Univers | undefined) ?? "sortir", r.ouvertures);
    return { ...r, ...(photo && { photo }), ...(wrong && { ouvertures: null }) };
  }));
const loadWorks = () => loadPractical().flatMap((p) => p.fermetures ?? []);

const cache = new Map<string, readonly Place[]>();

/** The places a trip can use, in one language. */
export function loadPlaces(locale: string): readonly Place[] {
  let places = cache.get(locale);
  if (!places) {
    const works = loadWorks();
    places = loadRecords()
      .filter(belongs)
      .map((r) => toPlace(r, locale, works));
    cache.set(locale, places);
  }
  return places;
}

/** Every place of the guide by its code, those the generator can use last: they win if two codes meet. */
export const loadCodes = (): readonly Pick<Place, "id" | "code">[] =>
  [...loadRecords()]
    .sort((a, b) => Number(belongs(a)) - Number(belongs(b)))
    .map(({ id }) => ({ id, code: codeOf(id) }));

/** The generator's places, with those the visitor chose elsewhere in the guide: it never proposes these by itself. */
export function withChosen(places: readonly Place[], ids: readonly string[], locale: string): readonly Place[] {
  const missing = new Set(ids.filter((id) => !places.some((p) => p.id === id)));
  if (missing.size === 0) return places;
  const works = loadWorks();
  return [
    ...places,
    ...loadRecords()
      .filter((r) => missing.has(r.id))
      .map((r) => ({ ...toPlace(r, locale, works), auto: false })),
  ];
}
