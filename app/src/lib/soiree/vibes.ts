import { DAY, isHoliday, rangesOfDay } from "@/lib/guide/hours";
import { haversineDistance } from "@/lib/utils/geo";
import { keywordPattern, normalizeText } from "@/lib/search/keywords";
import type { Lieu } from "@/types/guide";
import { fits } from "./plan";

export const VIBE_KEYS = ["chill", "party", "culture", "discover"] as const;
export type VibeKey = (typeof VIBE_KEYS)[number];

export function isVibeKey(value: string): value is VibeKey {
  return (VIBE_KEYS as readonly string[]).includes(value);
}

/**
 * What a mood looks for: kinds of places, and words of the music and of the
 * atmosphere as the data writes them. vibes.test.ts checks that each finds a place.
 */
export const VIBES: Record<VibeKey, { readonly genres: readonly string[]; readonly words: readonly string[] }> = {
  chill: { genres: ["vins"], words: ["jazz", "chill", "lounge", "cosy", "intimiste", "tamisé", "feutré", "terrasse"] },
  party: { genres: ["club", "karaoke"], words: ["DJ", "techno", "electro", "house", "disco", "festif", "salsa"] },
  culture: { genres: ["concert", "theatre", "salle"], words: ["concert", "live", "jam"] },
  discover: {
    genres: ["peniche", "rooftop", "jeux"],
    words: ["speakeasy", "clandestin", "arcade", "pétanque", "fléchettes", "rétro", "cabinet de curiosités"],
  },
};

/** How many of the things a mood looks for a place has; 0 when it does not fit. */
export function vibeScore(lieu: Lieu, vibe: VibeKey): number {
  const { genres, words } = VIBES[vibe];
  const said = [...lieu.musique, ...lieu.ambiance].map(normalizeText);
  return (
    genres.filter((g) => lieu.genres.includes(g)).length +
    words.filter((w) => said.some((s) => keywordPattern(w).test(s))).length +
    // A terrace is worth knowing in the sources that say it with a tag, too.
    (vibe === "chill" && lieu.terrasse ? 0.5 : 0)
  );
}

/** Places that fit a mood, the best first. */
export function placesFor(lieux: readonly Lieu[], vibe: VibeKey): readonly Lieu[] {
  return lieux
    .map((lieu) => ({ lieu, score: vibeScore(lieu, vibe) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.lieu.guides.length - a.lieu.guides.length)
    .map(({ lieu }) => lieu);
}

const EVENING = 18 * 60;
/** Km: farther than this from the first place, an evening is spent in the metro. */
const WALK = 1.5;

/** Open that evening? Null when the hours are not known, or on a public holiday. */
export function opensOn(lieu: Lieu, date: string): boolean | null {
  if (!lieu.ouvertures || isHoliday(date)) return null;
  const day = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  return rangesOfDay(lieu.ouvertures, day).some(([from, to]) => to > EVENING + 60 && from < DAY);
}

/**
 * Places for an evening. Every selected mood gets its share: the lists are
 * interleaved, and a place that fits several of them comes first. A place known
 * to be closed that evening is left out; one whose hours are known goes before
 * one that does not say, and one within walking distance of the first before the rest.
 * A place joins the others only if one evening is enough to go to all of them while
 * they are open: two clubs after a bar, not five clubs at once.
 */
export function suggestVenues(
  lieux: readonly Lieu[],
  vibes: readonly VibeKey[],
  date: string,
  limit = 5,
  from?: number
): readonly Lieu[] {
  const opening = new Map(lieux.map((l) => [l.id, opensOn(l, date)]));
  const free = lieux.filter((l) => opening.get(l.id) !== false);
  const rankings = [...new Set(vibes)].map((v) => placesFor(free, v));

  const vibeCount = new Map<string, number>();
  for (const { id } of rankings.flat()) vibeCount.set(id, (vibeCount.get(id) ?? 0) + 1);
  // Stable sort: all else equal, the order of the mood holds.
  const ordered = rankings.map((ranking) =>
    [...ranking].sort(
      (a, b) =>
        vibeCount.get(b.id)! - vibeCount.get(a.id)! || Number(opening.get(b.id) ?? 0) - Number(opening.get(a.id) ?? 0)
    )
  );

  const start = ordered.find((q) => q.length > 0)?.[0].coordonnees;
  const near = ({ coordonnees: { lat, lng } }: Lieu) =>
    start !== undefined && haversineDistance(start.lat, start.lng, lat, lng) <= WALK;
  const queues = ordered.map((q) => [...q.filter(near), ...q.filter((l) => !near(l))]);

  const picked = new Map<string, Lieu>();
  const longest = Math.max(0, ...queues.map((q) => q.length));
  for (let i = 0; i < longest; i++) {
    for (const queue of queues) {
      if (picked.size >= limit) return [...picked.values()];
      const lieu = queue[i];
      if (lieu && !picked.has(lieu.id) && fits([...picked.values(), lieu], date, from)) picked.set(lieu.id, lieu);
    }
  }
  return [...picked.values()];
}
