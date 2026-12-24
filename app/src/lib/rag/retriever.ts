import fr from "../../../messages/fr.json";
import { getGuide } from "@/lib/data/guide";
import { isOpenAt, isOpenLate, rangesOfDay, weekMinute, DAY } from "@/lib/guide/hours";
import { clock, euros, placeLine, zoneName, zoneOf } from "@/lib/guide/line";
import { THEMES, parseConversation, readWords, withoutKinds, type PlaceQuery } from "@/lib/rag/query";
import { keywordPattern, normalizeText } from "@/lib/search/keywords";
import type { Lieu } from "@/types/guide";

/** A constraint that had to be dropped to offer enough places */
export type Relaxed = "secteur" | "type de lieu" | "thème";

export interface RetrievedLieu {
  readonly lieu: Lieu;
  /** Constraints this place does not meet; empty when it meets them all */
  readonly misses: readonly Relaxed[];
}

export interface Retrieval {
  readonly query: PlaceQuery;
  /** Places meeting every constraint first, then the near misses */
  readonly results: readonly RetrievedLieu[];
}

/** Below this number of exact matches, near misses are added (and labelled) */
const ENOUGH = 3;

const GENRES: Record<string, string> = fr.genres;
const CUISINES: Record<string, string> = fr.cuisine;
const genreNames = (l: Lieu) => l.genres.map((g) => GENRES[g] ?? g);
const cuisineNames = (l: Lieu) => l.cuisine.map((c) => CUISINES[c] ?? c);

const THEME_PATTERNS = new Map(Object.entries(THEMES).map(([name, { match }]) => [name, match.map(keywordPattern)]));

interface Text {
  readonly name: string;
  /** What the place is said to be, field by field */
  readonly own: readonly string[];
  readonly rest: string;
  /** Words of the name that are not a kind of place, when no other place has the same name */
  readonly called: boolean;
  readonly nameWords: readonly string[];
}

const texts = new WeakMap<Lieu, Text>();
let namesakes: Map<string, number> | null = null;

function textOf(lieu: Lieu): Text {
  let text = texts.get(lieu);
  if (!text) {
    if (!namesakes) {
      namesakes = new Map();
      for (const l of getGuide()) {
        const key = normalizeText(l.nom);
        namesakes.set(key, (namesakes.get(key) ?? 0) + 1);
      }
    }
    const name = normalizeText(lieu.nom);
    // "Terrain de basket" is on seventy records: it names none of them.
    const left = withoutKinds(name)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3);
    text = {
      name,
      own: [lieu.nom, ...genreNames(lieu), ...lieu.musique, ...lieu.ambiance, lieu.terrasse ? "terrasse" : ""]
        .filter(Boolean)
        .map(normalizeText),
      rest: normalizeText([lieu.quartier, lieu.description, ...cuisineNames(lieu)].filter(Boolean).join(" | ")),
      called: left.length > 0 && name.includes(" ") && (namesakes.get(name) ?? 0) <= 2,
      nameWords: readWords(lieu.nom),
    };
    texts.set(lieu, text);
  }
  return text;
}

/** 2 when the place names the theme itself, 1 when only its description does, else 0 */
function themeScore(lieu: Lieu, themes: readonly string[]): number {
  const { own, rest } = textOf(lieu);
  let score = 0;
  for (const theme of themes) {
    const patterns = THEME_PATTERNS.get(theme) ?? [];
    if (patterns.some((p) => own.some((field) => p.test(field)))) score += 2;
    else if (patterns.some((p) => p.test(rest))) score += 1;
  }
  return score;
}

/** Words outside the known themes: mostly names, sometimes a feature */
function wordScore(lieu: Lieu, words: readonly { readonly pattern: RegExp }[]): number {
  if (words.length === 0) return 0;
  const { name, own, rest } = textOf(lieu);
  let score = 0;
  let inName = 0;
  for (const { pattern } of words) {
    if (pattern.test(name)) inName++;
    else if (pattern.test(rest) || own.some((field) => pattern.test(field))) score += 1;
  }
  // The whole request is in the name: this is the place they mean.
  return score + inName * 3 + (inName === words.length ? 5 : 0);
}

/**
 * Is this place named in the request? "Le Petit Salon" is, when both "petit"
 * and "salon" are there, or when the whole name is written out.
 */
function isNamed(lieu: Lieu, message: string, words: readonly string[]): boolean {
  const { name, called, nameWords } = textOf(lieu);
  if (called && message.includes(name)) return true;
  return nameWords.length > 0 && words.length > 0 && nameWords.every((w) => words.includes(w));
}

function missesOf(lieu: Lieu, query: PlaceQuery, theme: number): Relaxed[] {
  const misses: Relaxed[] = [];
  const club = lieu.genres.includes("club");
  const kind =
    (!query.type || (lieu.univers === "sortir" && club === (query.type === "club"))) &&
    (!query.genres || query.genres.some((g) => lieu.genres.includes(g))) &&
    (!query.univers || query.univers.includes(lieu.univers)) &&
    (!query.cuisine || query.cuisine.some((c) => lieu.cuisine.includes(c)));
  if (!kind) misses.push("type de lieu");
  if (query.arrondissements && !query.arrondissements.includes(zoneOf(lieu) ?? "")) misses.push("secteur");
  if (query.themes.length > 0 && theme === 0) misses.push("thème");
  return misses;
}

/** What is given up first when too few places match */
const COST: Record<Relaxed, number> = { secteur: 1, "type de lieu": 2, thème: 4 };

/** Preferences, where the guide knows: a low price, being open. Unknown changes nothing. */
function preference(lieu: Lieu, query: PlaceQuery, minute: number): number {
  let score = 0;
  if (query.cheap) {
    const { pinte } = lieu.prix;
    if (lieu.gratuit) score += 3;
    else if (pinte !== null) score += pinte <= 6 ? 2 : -1;
    else if (lieu.tarif_min !== null) score += lieu.tarif_min <= 15 ? 1.5 : -1;
  }
  if (query.open) {
    const open = (query.open === "tard" ? isOpenLate : isOpenAt)(lieu.ouvertures, minute);
    if (open !== null) score += open ? 4 : -6;
  }
  return score;
}

/**
 * Places for the conversation so far (user messages, oldest first), over the
 * whole guide. Kind, zone and theme are filters. When fewer than 3 places meet
 * them all, the nearest misses complete the list, each with what it misses.
 */
export async function retrieveLieux(
  messages: readonly string[],
  { limit = 10, minute = weekMinute() }: { limit?: number; minute?: number } = {}
): Promise<Retrieval> {
  const query = parseConversation(messages);
  const constrained = Boolean(
    query.type || query.genres || query.univers || query.cuisine || query.arrondissements || query.themes.length
  );
  const last = normalizeText(messages[messages.length - 1] ?? "");
  const lastWords = readWords(last);
  const words = query.words.map((word) => ({ pattern: keywordPattern(word) }));

  const scored = getGuide()
    .map((lieu) => {
      const theme = themeScore(lieu, query.themes);
      const found = wordScore(lieu, words);
      const named = isNamed(lieu, last, lastWords);
      // Asking about a place by name overrides the filters of earlier messages.
      const misses = named ? [] : missesOf(lieu, query, theme);
      // Only unknown words to go by: a place without them is a miss.
      if (!constrained && words.length > 0 && found === 0) misses.push("thème");
      return {
        lieu,
        misses,
        cost: misses.reduce((sum, m) => sum + COST[m], 0),
        score:
          (named ? 100 : 0) +
          theme * 3 +
          found +
          Math.min(lieu.guides.length, 5) * 0.6 +
          (lieu.visite ? 4 - lieu.visite.priorite : 0) +
          preference(lieu, query, minute),
      };
    })
    .sort((a, b) => a.cost - b.cost || b.score - a.score);

  const exact = scored.filter((s) => s.cost === 0);
  if (!constrained && (exact.length === 0 || words.length === 0)) {
    // Nothing understood. "Je veux sortir ce soir" is a request for the evening all the same.
    const evening = /\b(sortir|soiree|soir|tonight|verre|boire|drink|go out)\b/.test(last);
    if (exact.length === 0 || !evening) return { query, results: [] };
    const out = exact.filter((s) => s.lieu.univers === "sortir").slice(0, limit);
    return { query, results: out.map(({ lieu, misses }) => ({ lieu, misses })) };
  }
  const kept = exact.length >= ENOUGH ? exact.slice(0, limit) : scored.slice(0, ENOUGH);
  return { query, results: kept.map(({ lieu, misses }) => ({ lieu, misses })) };
}

/** One line telling the model which filters were read from the conversation */
export function describeQuery(query: PlaceQuery): string {
  const univers: Record<string, string> = fr.univers;
  const parts = [
    query.type && `type : ${query.type}`,
    query.genres && `type : ${query.genres.map((g) => GENRES[g]).join(" ou ")}`,
    query.univers && `rubrique : ${query.univers.map((u) => univers[u]).join(" ou ")}`,
    query.cuisine && `cuisine : ${query.cuisine.map((c) => CUISINES[c] ?? c).join(" ou ")}`,
    query.arrondissements && `secteur : ${query.arrondissements.map(zoneName).join(" ou ")}`,
    query.themes.length > 0 && `thème : ${query.themes.join(", ")}`,
    query.cheap && "petit prix (préférence : peu de fiches donnent un prix, dis-le)",
    query.open && `ouvert ${query.open === "tard" ? "après minuit" : "maintenant"} (préférence, horaires à vérifier)`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" ; ") : "aucun";
}

function priceText({ prix, gratuit, tarif_min, tarif_max, non_verifie }: Lieu): string | null {
  const drinks = [
    prix.pinte && `pinte ${euros(prix.pinte, "fr")}`,
    prix.cocktail && `cocktail ${euros(prix.cocktail, "fr")}`,
  ].filter(Boolean);
  if (drinks.length > 0) return `${drinks.join(", ")}${non_verifie.includes("prix") ? " (indicatif)" : ""}`;
  if (gratuit) return "gratuit";
  const fees = [tarif_min, tarif_max].filter((n): n is number => n !== null).sort((a, b) => a - b);
  return fees.length > 0 ? `tarif ${[...new Set(fees)].map((n) => euros(n, "fr")).join(" à ")}` : null;
}

function hoursText(lieu: Lieu, minute: number): string {
  if (!lieu.ouvertures) return "non connus";
  const ranges = rangesOfDay(lieu.ouvertures, Math.floor(minute / DAY));
  return ranges.length > 0
    ? `aujourd'hui ${ranges.map(([a, b]) => `${clock(a, "fr")} à ${clock(b, "fr")}`).join(", ")}`
    : "fermé aujourd'hui";
}

function formatLieu(l: Lieu, minute: number): string {
  const price = priceText(l);
  const parts = [
    [...genreNames(l), ...cuisineNames(l)].join(", "),
    placeLine(l),
    price && `Prix : ${price}`,
    l.musique.length > 0 &&
      `Musique : ${l.musique.join(", ")}${l.non_verifie.includes("musique") ? " (indicatif)" : ""}`,
    l.ambiance.length > 0 && `Ambiance : ${l.ambiance.join(", ")}`,
    [l.terrasse && "terrasse", l.wifi && "Wi-Fi", l.acces_fauteuil && "accès fauteuil"].filter(Boolean).join(", "),
    l.guides.length > 0 && `Cité par : ${l.guides.map((g) => g.nom).join(", ")}`,
    `Horaires : ${hoursText(l, minute)}`,
    l.visite?.pourquoi.fr ?? l.description?.slice(0, 200),
  ].filter(Boolean);
  return `• [id:${l.id}] **${l.nom}** | ${parts.join(" | ")}`;
}

/** Context text for the LLM prompt: filters read, exact matches, labelled near misses */
export function formatRetrievalForContext({ query, results }: Retrieval, minute = weekMinute()): string {
  const exact = results.filter((r) => r.misses.length === 0);
  const near = results.filter((r) => r.misses.length > 0);
  const lines = [`Critères compris dans la conversation : ${describeQuery(query)}`];

  if (exact.length > 0) {
    lines.push("Lieux qui respectent tous les critères :", ...exact.map((r) => formatLieu(r.lieu, minute)));
  }
  if (near.length > 0) {
    lines.push(
      exact.length === 0
        ? "⚠ AUCUN lieu ne respecte tous les critères. Dis-le clairement, puis propose ces lieux proches en précisant le critère non respecté :"
        : `⚠ Seulement ${exact.length} lieu(x) respecte(nt) tous les critères. Dis-le clairement. Lieux proches, à présenter comme tels en précisant le critère non respecté :`,
      ...near.map((r) => `${formatLieu(r.lieu, minute)} | NE RESPECTE PAS : ${r.misses.join(", ")}`)
    );
  }
  return lines.join("\n");
}
