import type { Lieu } from "@/types";

/** Lowercase, no accents, straight apostrophes: "Théâtre d’été" → "theatre d'ete" */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/gi, "oe")
    .replace(/[’`]/g, "'")
    .toLowerCase()
    .trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Matches a keyword as whole words, singular or plural: "vin" finds "vins"
 * but not "vinyle", and "bar à vin" finds "Bars à vins".
 * The text to test must have gone through normalizeText.
 */
export function keywordPattern(keyword: string): RegExp {
  const words = normalizeText(keyword).split(/\s+/).map((w) => `${escapeRegExp(w)}s?`);
  return new RegExp(`(?<![a-z0-9])${words.join("\\s+")}(?![a-z0-9])`);
}

export interface KeywordMatch {
  readonly lieu: Lieu;
  /** How many of the keywords this venue matches */
  readonly matches: number;
}

/**
 * Venues matching at least one keyword, most keywords matched first, then
 * best rated. Each keyword is looked up on its own (OR, not one long string).
 */
export function rankByKeywords(
  lieux: readonly Lieu[],
  keywords: readonly string[],
  fieldsOf: (lieu: Lieu) => readonly string[]
): KeywordMatch[] {
  const patterns = keywords.map(keywordPattern);
  return lieux
    .map((lieu) => {
      const fields = fieldsOf(lieu).map(normalizeText);
      const matches = patterns.filter((p) => fields.some((f) => p.test(f))).length;
      return { lieu, matches };
    })
    .filter(({ matches }) => matches > 0)
    .sort((a, b) => b.matches - a.matches || (b.lieu.note ?? 0) - (a.lieu.note ?? 0));
}

/** Words that say nothing about a venue when a search is split into words */
const SEARCH_STOP_WORDS = new Set([
  "les", "des", "une", "aux", "dans", "pour", "avec", "sur", "par",
  "the", "and", "for", "with", "soir", "tonight",
]);

/**
 * Free-text search. Venues containing the whole query come first (in the order
 * given), then those matching some of its words: "Bars jazz" finds jazz bars.
 */
export function searchVenues(lieux: readonly Lieu[], query: string, limit: number): Lieu[] {
  const phrase = normalizeText(query);
  if (phrase.length < 2) return [];

  const fieldsOf = (l: Lieu) => [
    l.nom,
    l.categorie ?? "",
    ...(l.musique ?? []),
    ...(l.specificites ?? []),
  ];
  const exact = lieux.filter((l) => fieldsOf(l).some((f) => normalizeText(f).includes(phrase)));
  if (exact.length >= limit) return exact.slice(0, limit);

  const words = phrase
    .split(/[\s,;]+/)
    .filter((w) => w.length > 2 && !SEARCH_STOP_WORDS.has(w));
  if (words.length < 2) return exact;

  const found = new Set(exact.map((l) => l.id));
  const byWord = rankByKeywords(lieux, words, fieldsOf)
    .map(({ lieu }) => lieu)
    .filter((l) => !found.has(l.id));
  return [...exact, ...byWord].slice(0, limit);
}
