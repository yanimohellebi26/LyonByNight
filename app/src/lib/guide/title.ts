import { getGuide } from "@/lib/data/guide";
import { normalizeText } from "@/lib/search/keywords";
import type { Lieu } from "@/types/guide";
import { streetOf, zoneName, zoneOf } from "./line";

let shared: ReadonlySet<string> | null = null;
/** Names carried by several places: "Terrain de basket", "Basic-Fit". */
function isShared(nom: string): boolean {
  if (!shared) {
    const seen = new Set<string>();
    const twice = new Set<string>();
    for (const l of getGuide()) {
      const key = normalizeText(l.nom);
      if (seen.has(key)) twice.add(key);
      seen.add(key);
    }
    shared = twice;
  }
  return shared.has(normalizeText(nom));
}

/**
 * "Le Sucre, club, Lyon 2e": a place among all those of the web. `kind` is left out when the name says it,
 * and the street is added when the name is not enough.
 */
export function placeTitle(lieu: Pick<Lieu, "nom" | "adresse" | "arrondissement" | "commune">, kind: string): string {
  const zone = zoneOf(lieu);
  const word = kind.replace(/\s*\(.*\)/, "");
  const said = normalizeText(lieu.nom).includes(normalizeText(word));
  // "LGBT" keeps its capitals.
  const small = word === word.toUpperCase() ? word : word.charAt(0).toLowerCase() + word.slice(1);
  return [lieu.nom, !said && small, isShared(lieu.nom) && streetOf(lieu.adresse), zone ? zoneName(zone) : lieu.commune]
    .filter(Boolean)
    .join(", ");
}
