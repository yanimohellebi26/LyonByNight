import { readFile } from "fs/promises";
import type { Lieu } from "@/types";
import { getDataFilePath } from "@/lib/utils/data-path";
import { keywordPattern, normalizeText } from "@/lib/search/keywords";
import { THEMES, parseConversation, readWords, type VenueQuery } from "@/lib/rag/query";

let cachedLieux: Lieu[] | null = null;

/** Load all venues into memory (cached) */
async function loadLieux(): Promise<Lieu[]> {
  if (cachedLieux) return cachedLieux;
  const raw = await readFile(getDataFilePath("merged-geocoded.json"), "utf-8");
  cachedLieux = JSON.parse(raw) as Lieu[];
  return cachedLieux;
}

/** A constraint that had to be dropped to offer enough venues */
export type Relaxed = "prix" | "arrondissement" | "type" | "thème";

export interface RetrievedLieu {
  readonly lieu: Lieu;
  /** Constraints this venue does not meet; empty when it meets them all */
  readonly misses: readonly Relaxed[];
}

export interface Retrieval {
  readonly query: VenueQuery;
  /** Venues meeting every constraint first, then the near misses */
  readonly results: readonly RetrievedLieu[];
}

/** Below this number of exact matches, near misses are added (and labelled) */
const ENOUGH = 3;

const THEME_PATTERNS = new Map(
  Object.entries(THEMES).map(([name, { match }]) => [name, match.map(keywordPattern)])
);

/** 2 when the venue names the theme itself, 1 when only its description does, else 0 */
function themeScore(lieu: Lieu, themes: readonly string[]): number {
  const own = [
    lieu.nom,
    // "Bars karaoké" is precise; "Rooftops & Bars à vins" lumps two kinds together.
    lieu.categorie.includes("&") ? "" : lieu.categorie,
    ...(lieu.sous_categories ?? []),
    ...lieu.musique,
    ...lieu.specificites,
  ].map(normalizeText);
  const description = normalizeText(lieu.description ?? "");

  let score = 0;
  for (const theme of themes) {
    const patterns = THEME_PATTERNS.get(theme) ?? [];
    if (patterns.some((p) => own.some((field) => p.test(field)))) score += 2;
    else if (patterns.some((p) => p.test(description))) score += 1;
  }
  return score;
}

/** Words outside the known themes: mostly venue names, sometimes a feature */
function wordScore(lieu: Lieu, words: readonly string[]): number {
  if (words.length === 0) return 0;
  const name = normalizeText(lieu.nom);
  const rest = normalizeText(
    [lieu.quartier, lieu.clientele, lieu.description, ...lieu.specificites, ...lieu.musique, ...(lieu.sous_categories ?? [])]
      .filter(Boolean)
      .join(" | ")
  );
  let score = 0;
  let inName = 0;
  for (const word of words) {
    const pattern = keywordPattern(word);
    if (pattern.test(name)) inName++;
    else if (pattern.test(rest)) score += 1;
  }
  // The whole request is in the name: this is the venue they mean.
  return score + inName * 3 + (inName === words.length ? 5 : 0);
}

/**
 * Is this venue named in the request? "Le Petit Salon" is, when both "petit"
 * and "salon" are there. "Jazz Club" has no word of its own, so never.
 */
function isNamed(lieu: Lieu, words: readonly string[]): boolean {
  if (words.length === 0) return false;
  const own = readWords(lieu.nom);
  return own.length > 0 && own.every((w) => words.includes(w));
}

function missesOf(lieu: Lieu, query: VenueQuery, theme: number): Relaxed[] {
  const misses: Relaxed[] = [];
  if (query.prix && !query.prix.includes(lieu.prix.fourchette)) misses.push("prix");
  if (query.arrondissements && !query.arrondissements.includes(lieu.arrondissement ?? "")) misses.push("arrondissement");
  if (query.type && lieu.type !== query.type) misses.push("type");
  if (query.themes.length > 0 && theme === 0) misses.push("thème");
  return misses;
}

/** What is given up first when too few venues match */
const COST: Record<Relaxed, number> = { prix: 1, arrondissement: 2, type: 4, "thème": 8 };

/**
 * Venues for the conversation so far (user messages, oldest first).
 * Type, arrondissement, price and theme are filters. When fewer than 3 venues
 * meet them all, the nearest misses complete the list, each with what it misses.
 */
export async function retrieveLieux(
  messages: readonly string[],
  options: { limit?: number } = {}
): Promise<Retrieval> {
  const { limit = 10 } = options;
  const query = parseConversation(messages);
  const lieux = await loadLieux();
  const constrained = Boolean(query.type || query.arrondissements || query.prix || query.themes.length);
  const lastWords = readWords(messages[messages.length - 1] ?? "");

  const scored = lieux
    .map((lieu) => {
      const theme = themeScore(lieu, query.themes);
      const words = wordScore(lieu, query.words);
      const named = isNamed(lieu, lastWords);
      // Asking about a venue by name overrides the filters of earlier messages.
      const misses = named ? [] : missesOf(lieu, query, theme);
      // Only unknown words to go by: a venue without them is a miss.
      if (!constrained && query.words.length > 0 && words === 0) misses.push("thème");
      return {
        lieu,
        misses,
        cost: misses.reduce((sum, m) => sum + COST[m], 0),
        words,
        score: (named ? 100 : 0) + theme * 3 + words + (lieu.note ?? 0) * 0.3,
      };
    })
    .sort((a, b) => a.cost - b.cost || b.score - a.score);

  const exact = scored.filter((s) => s.cost === 0);
  if (exact.length === 0 && !constrained) return { query, results: [] }; // nothing understood
  const kept = exact.length >= ENOUGH ? exact.slice(0, limit) : scored.slice(0, ENOUGH);
  return { query, results: kept.map(({ lieu, misses }) => ({ lieu, misses })) };
}

/** One line telling the model which filters were read from the conversation */
export function describeQuery(query: VenueQuery): string {
  const parts = [
    query.type && `type : ${query.type}`,
    query.arrondissements && `secteur : ${query.arrondissements.join(" ou ")}`,
    query.prix && `prix : ${query.prix.join(" ou ")}`,
    query.themes.length > 0 && `thème : ${query.themes.join(", ")}`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" ; ") : "aucun";
}

function formatLieu(l: Lieu): string {
  return `• [id:${l.id}] **${l.nom}** (${l.type}) — ${l.note ?? "?"}★ — ${l.prix.fourchette} — ${l.quartier ?? l.arrondissement ?? l.adresse} — Musique: ${l.musique.join(", ") || "N/A"} — Spécificités: ${l.specificites.slice(0, 5).join(", ") || "Pas de détails"} — Clientèle: ${l.clientele ?? "N/A"} — Horaires: ${l.horaires?.texte ?? "Non spécifiés"}${l.description ? " — " + l.description.slice(0, 120) : ""}`;
}

/** Context text for the LLM prompt: filters read, exact matches, labelled near misses */
export function formatRetrievalForContext({ query, results }: Retrieval): string {
  const exact = results.filter((r) => r.misses.length === 0);
  const near = results.filter((r) => r.misses.length > 0);
  const lines = [`Critères compris dans la conversation : ${describeQuery(query)}`];

  if (exact.length > 0) lines.push("Lieux qui respectent tous les critères :", ...exact.map((r) => formatLieu(r.lieu)));
  if (near.length > 0) {
    lines.push(
      exact.length === 0
        ? "⚠ AUCUN lieu ne respecte tous les critères. Dis-le clairement, puis propose ces lieux proches en précisant le critère non respecté :"
        : `⚠ Seulement ${exact.length} lieu(x) respecte(nt) tous les critères. Dis-le clairement. Lieux proches, à présenter comme tels en précisant le critère non respecté :`,
      ...near.map((r) => `${formatLieu(r.lieu)} — NE RESPECTE PAS : ${r.misses.join(", ")}`)
    );
  }
  return lines.join("\n");
}
