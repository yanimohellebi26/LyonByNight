import { existsSync, readFileSync } from "fs";
import { getDataFilePath } from "@/lib/utils/data-path";
import type { Highlight } from "./highlights";
import { belongs, toPlace, type GuideRecord, type LineWorks } from "./places";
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

const cache = new Map<string, readonly Place[]>();

/** The places a trip can use, in one language. */
export function loadPlaces(locale: string): readonly Place[] {
  let places = cache.get(locale);
  if (!places) {
    const works = loadPractical().flatMap((p) => p.fermetures ?? []);
    places = [...read<GuideRecord>("adresses.json"), ...read<GuideRecord>("lieux.json")]
      .filter(belongs)
      .map((r) => toPlace(r, locale, works));
    cache.set(locale, places);
  }
  return places;
}
