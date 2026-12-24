import { getGuide } from "@/lib/data/guide";
import { normalizeText } from "@/lib/search/keywords";
import { haversineDistance } from "@/lib/utils/geo";
import type { Lieu, Univers } from "@/types/guide";

/** Good to know, but nobody looks for one on the page of another place. */
const PLAIN = new Set(["basket", "ping-pong", "petanque", "musculation-plein-air", "skatepark"]);
/** As the crow flies: about ten minutes on foot. */
const REACH_KM = 0.8;

export interface Neighbour {
  readonly lieu: Lieu;
  readonly distance: number;
}

/** The places around one, nearest first: those of its own kind, and what else to do nearby. */
export function around(lieu: Lieu): {
  readonly all: readonly Neighbour[];
  readonly same: readonly Neighbour[];
  readonly others: readonly Neighbour[];
} {
  const { lat, lng } = lieu.coordonnees;
  const name = normalizeText(lieu.nom);
  const all = getGuide()
    .flatMap((l) => {
      const distance = haversineDistance(lat, lng, l.coordonnees.lat, l.coordonnees.lng);
      return distance <= REACH_KM && l.id !== lieu.id && normalizeText(l.nom) !== name ? [{ lieu: l, distance }] : [];
    })
    .sort((a, b) => a.distance - b.distance);

  const taken = new Map<Univers, number>();
  const others = all.filter(({ lieu: l }) => {
    if (l.univers === lieu.univers || PLAIN.has(l.genres[0])) return false;
    const count = taken.get(l.univers) ?? 0;
    taken.set(l.univers, count + 1);
    return count < 2;
  });
  return {
    all,
    same: all.filter(({ lieu: l }) => l.univers === lieu.univers).slice(0, 5),
    others: others.slice(0, 5),
  };
}
