import { DAY, WEEK, lyonDate, weekMinute } from "@/lib/guide/hours";
import { distanceBetween } from "@/lib/geo/route";
import type { Coordonnees, Evenement } from "@/types";
import type { Ouverture } from "@/types/guide";

/**
 * The order and the times of an evening. Every stop is reached while it is
 * open, by the hours of the guide. Times are minutes from the midnight that
 * starts the day: 1500 is one in the morning, the night after.
 */

export interface Etape {
  readonly id: string;
  readonly genres: readonly string[];
  readonly coordonnees: Coordonnees | null;
  readonly ouvertures: readonly Ouverture[] | null;
}

const EVENING = 19 * 60;
/** From one stop to the next, the walk included. */
export const STAY = 90;
/** Still open this long after getting there, or it is not worth going. */
const WORTH_IT = 60;
/** Nobody starts a new place after that: 02:00. */
const LAST = 26 * 60;
/** What a place without hours is expected to do: enough to put a club after a bar. */
const USUAL = { club: [23 * 60, 29 * 60], other: [18 * 60, 25 * 60] } as const;
/** Kilometres a wait of an hour is worth, to choose between two orders. */
const WAIT = 1;

/** Opening times on the evening of `date`, from noon to noon. */
function windows(stop: Etape, date: string): (readonly [number, number])[] {
  if (!stop.ouvertures?.length) return [USUAL[stop.genres.includes("club") ? "club" : "other"]];
  const midnight = ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) * DAY;
  return stop.ouvertures
    .flatMap(([a, b]) => [-WEEK, 0, WEEK].map((shift) => [a + shift - midnight, b + shift - midnight] as const))
    .filter(([a, b]) => b > DAY / 2 && a < DAY + DAY / 2)
    .sort((x, y) => x[0] - y[0]);
}

/** The first moment from `from` on when one can go in and stay a while; null when there is none that evening. */
function arrival(stop: Etape, date: string, from: number): number | null {
  for (const [a, b] of windows(stop, date)) {
    const at = Math.max(from, a);
    if (at + WORTH_IT <= b) return at <= LAST ? at : null;
  }
  return null;
}

/** 19:00, or the next half hour when the evening has begun. */
export function startOf(date: string, now: Date = new Date()): number {
  if (date !== lyonDate(now)) return EVENING;
  return Math.max(EVENING, Math.ceil((weekMinute(now) % DAY) / 30) * 30);
}

/** When each stop is reached in the order given; null for one that is closed by then. */
export function timesOf(stops: readonly Etape[], date: string, start = EVENING): (number | null)[] {
  let next = start;
  return stops.map((stop) => {
    const at = arrival(stop, date, next);
    if (at !== null) next = at + STAY;
    return at;
  });
}

/** The best order in which every stop is open when it is reached; null when there is none. */
function feasible<T extends Etape>(stops: readonly T[], date: string, start: number): T[] | null {
  let best: { order: T[]; cost: number } | null = null;
  const walk = (order: T[], left: readonly T[], time: number, cost: number) => {
    if (best && cost >= best.cost) return;
    if (left.length === 0) {
      best = { order, cost };
      return;
    }
    for (const stop of left) {
      const at = arrival(stop, date, time);
      if (at === null) continue;
      const leg = order.length > 0 ? (distanceBetween(order[order.length - 1], stop) ?? 0) : 0;
      walk([...order, stop], left.filter((s) => s !== stop), at + STAY, cost + leg + ((at - time) / 60) * WAIT);
    }
  };
  walk([], stops, start, 0);
  return (best as { order: T[] } | null)?.order ?? null;
}

/** Whether one evening is enough for all of them. */
export const fits = (stops: readonly Etape[], date: string, start = EVENING): boolean =>
  feasible(stops, date, start) !== null;

/** The stops in order; when they do not all fit, those that open first come first. */
export function orderEvening<T extends Etape>(stops: readonly T[], date: string, start = EVENING): T[] {
  const order = stops.length <= 7 ? feasible(stops, date, start) : null;
  if (order) return order;
  const opens = (s: T) => arrival(s, date, start) ?? Infinity;
  return [...stops].sort((a, b) => (opens(a) === opens(b) ? 0 : opens(a) - opens(b)));
}

/** 1290 → "21:30", 1500 → "01:00" */
export const hourText = (minutes: number): string => {
  const m = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** What to propose for an evening: starts at 18:00 or later, by a known time, and is not for children. */
export const isEveningEvent = (e: Pick<Evenement, "heure_debut" | "categories">): boolean =>
  e.heure_debut !== "" && (e.heure_debut >= "18:00" || e.heure_debut < "05:00") && !e.categories?.includes("famille");
