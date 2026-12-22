import type { Lieu } from "@/types";
import { rankByKeywords } from "@/lib/search/keywords";

export const VIBE_KEYS = ["chill", "party", "culture", "discover"] as const;
export type VibeKey = (typeof VIBE_KEYS)[number];

export function isVibeKey(value: string): value is VibeKey {
  return (VIBE_KEYS as readonly string[]).includes(value);
}

/**
 * Keywords per vibe, in the words the venue data really uses (French, plus the
 * English Yelp labels). vibes.test.ts checks that each one finds a venue.
 */
export const VIBE_KEYWORDS: Record<VibeKey, readonly string[]> = {
  chill: ["jazz", "terrasse", "bar à vin", "wine bar", "cosy", "lounge", "chill", "calme", "intimiste"],
  party: ["club", "dance club", "dj", "techno", "electro", "house", "festif", "festive", "dansant", "discothèque"],
  culture: ["concert", "live", "théâtre", "expo", "culturel", "spectacle", "galerie", "music venue", "performing arts", "comedy club"],
  discover: ["insolite", "péniche", "speakeasy", "rooftop", "jeux", "karaoké", "caché", "concept"],
};

/**
 * What a venue says about itself. `categorie` is left out on purpose: it lumps
 * several kinds together ("Rooftops & Bars à vins"), so every wine bar would
 * count as a rooftop.
 */
export function vibeFields(lieu: Lieu): readonly string[] {
  return [
    lieu.nom,
    ...(lieu.sous_categories ?? []),
    ...(lieu.musique ?? []),
    ...(lieu.specificites ?? []),
  ];
}

/**
 * Venues for an evening. Every selected vibe gets its share: the lists are
 * interleaved, and a venue that fits several of the vibes comes first.
 */
export function suggestVenues(
  lieux: readonly Lieu[],
  vibes: readonly VibeKey[],
  limit = 5
): Lieu[] {
  const rankings = [...new Set(vibes)].map((v) => rankByKeywords(lieux, VIBE_KEYWORDS[v], vibeFields));

  const vibeCount = new Map<string, number>();
  for (const { lieu } of rankings.flat()) {
    vibeCount.set(lieu.id, (vibeCount.get(lieu.id) ?? 0) + 1);
  }
  // Stable sort: within the same number of vibes, the keyword ranking holds.
  const queues = rankings.map((ranking) =>
    [...ranking].sort((a, b) => vibeCount.get(b.lieu.id)! - vibeCount.get(a.lieu.id)!)
  );

  const picked = new Map<string, Lieu>();
  const longest = Math.max(0, ...queues.map((q) => q.length));
  for (let i = 0; i < longest; i++) {
    for (const queue of queues) {
      if (picked.size >= limit) return [...picked.values()];
      const next = queue[i];
      if (next) picked.set(next.lieu.id, next.lieu);
    }
  }
  return [...picked.values()];
}
