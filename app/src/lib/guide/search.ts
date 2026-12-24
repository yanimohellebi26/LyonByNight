import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import { normalizeText } from "@/lib/search/keywords";
import type { Lieu } from "@/types/guide";

type Labels = Record<string, string>;
const labels = (key: "genres" | "univers" | "cuisine", id: string) =>
  [fr, en].map((m) => (m[key] as Labels)[id] ?? id).join(" ");

const index = new WeakMap<Lieu, { readonly name: string; readonly kinds: string; readonly rest: string }>();

/** Words without accents, each after a space, so that " vin" does not find "couvin". */
export const words = (text: string) =>
  ` ${normalizeText(text)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()}`;

/** What a place can be found by; kept in memory with the place itself. */
export function textOf(lieu: Lieu) {
  let text = index.get(lieu);
  if (!text) {
    text = {
      name: words(lieu.nom),
      kinds: words([...lieu.genres.map((g) => labels("genres", g)), ...lieu.cuisine.map((c) => labels("cuisine", c))].join(" ")),
      rest: words(
        [
          labels("univers", lieu.univers),
          ...lieu.genres.map((g) => labels("genres", g)),
          lieu.adresse,
          lieu.quartier,
          lieu.arrondissement && `Lyon ${lieu.arrondissement}`,
          ...lieu.cuisine.map((c) => labels("cuisine", c)),
          lieu.commune,
          ...lieu.musique,
          ...lieu.ambiance,
          lieu.description,
        ].join(" ")
      ),
    };
    index.set(lieu, text);
  }
  return text;
}

/** Words that would match nearly everything, or nothing. */
export const EMPTY = /^(le|la|les|l|un|une|de|du|des|d|a|au|aux|et|ou|en|the|of|in|and)$/;

/**
 * 0 unless every word is found at the start of a word of the place; more when
 * the name has them, most when the name is what was typed.
 */
export function searchScore(lieu: Lieu, query: string): number {
  const all = words(query);
  const typed = all.trim().split(" ");
  const kept = typed.filter((w) => !EMPTY.test(w));
  const { name, rest } = textOf(lieu);
  let score = 1;
  for (const word of kept.length > 0 ? kept : typed) {
    if (!word) return 0;
    if (name.includes(` ${word}`)) score += 2;
    else if (!rest.includes(` ${word}`)) return 0;
  }
  if (name.startsWith(all)) score += name === all ? 20 : 5;
  return score;
}
