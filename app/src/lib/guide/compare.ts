import type { Lieu } from "@/types/guide";

/** Places compared at once. */
export const MAX = 4;
/** Places offered beside the search. */
export const OFFERED = 6;

/** The search behind the places offered: by name; before anything is typed, the most cited or the neighbours of the first choice. */
export function askFor(term: string, first?: Pick<Lieu, "univers" | "coordonnees">): string {
  const params = new URLSearchParams({ limit: String(OFFERED + MAX) });
  if (term) params.set("q", term);
  else if (first) {
    params.set("univers", first.univers);
    params.set("pres", `${first.coordonnees.lat},${first.coordonnees.lng}`);
    params.set("tri", "distance");
  }
  return params.toString();
}
