import { haversineDistance } from "@/lib/utils/geo";
import { isOnPlan } from "./lyon-plan";
import type { Coordonnees } from "@/types";

type Located = { readonly coordonnees: Coordonnees | null };
type Stop = Located & { readonly genres: readonly string[] };

/** Distance in km as the crow flies, or null when one of the two has no position of its own. */
export function distanceBetween(a: Located, b: Located): number | null {
  if (!isOnPlan(a.coordonnees) || !isOnPlan(b.coordonnees)) return null;
  return haversineDistance(a.coordonnees.lat, a.coordonnees.lng, b.coordonnees.lat, b.coordonnees.lng);
}

/** Sum of the known legs, in km. */
export function routeLength(stops: readonly Located[]): number {
  return stops.slice(1).reduce((sum, stop, i) => sum + (distanceBetween(stops[i], stop) ?? 0), 0);
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest])
  );
}

/**
 * The evening as a route: bars first, then clubs, by the shortest path.
 * Venues without a position come last. Meant for the handful of a plan.
 */
export function orderStops<T extends Stop>(stops: readonly T[]): T[] {
  const located = stops.filter((s) => isOnPlan(s.coordonnees));
  const bars = located.filter((s) => !s.genres.includes("club"));
  const clubs = located.filter((s) => s.genres.includes("club"));
  let best: T[] = [...bars, ...clubs];
  if (located.length <= 6) {
    let shortest = routeLength(best);
    for (const first of permutations(bars)) {
      for (const then of permutations(clubs)) {
        const route = [...first, ...then];
        const length = routeLength(route);
        if (length < shortest - 1e-9) {
          shortest = length;
          best = route;
        }
      }
    }
  }
  return [...best, ...stops.filter((s) => !isOnPlan(s.coordonnees))];
}

/** 0.42 → "420 m", 1.26 → "1,3 km" ("1.3 km" in English). */
export function formatDistance(km: number, locale: string): string {
  if (km < 0.995) return `${Math.max(10, Math.round(km * 100) * 10)}\u00a0m`;
  const text = km.toFixed(1);
  return `${locale === "en" ? text : text.replace(".", ",")}\u00a0km`;
}
