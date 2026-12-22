import type { Evenement } from "@/types";
import { normalizeText } from "@/lib/search/keywords";

/**
 * Events matching a free-text query, from today on: a search must not offer
 * an evening that is already over. `today` is an ISO date (YYYY-MM-DD).
 */
export function searchEvents<T extends Evenement>(
  events: readonly T[],
  query: string,
  today: string
): T[] {
  const phrase = normalizeText(query);
  if (phrase.length < 2) return [];
  return events.filter(
    (e) =>
      e.date >= today &&
      [e.titre, e.lieu_nom, e.description, e.type].some(
        (field) => field && normalizeText(field).includes(phrase)
      )
  );
}
