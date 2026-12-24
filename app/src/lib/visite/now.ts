import type { Coordonnees } from "@/types";
import type { TimedStop } from "./types";
import { metersBetween } from "./zones";

export interface Progress {
  /** Stop in progress; null before the first one and on the way to the next. */
  readonly current: number | null;
  /** Stop to come; null after the last. */
  readonly next: number | null;
}

/** Being this close to a stop is being there. */
const THERE = 150;

/**
 * Where one is in the day. The position, when given, wins over the clock:
 * someone still at the museum at the time of lunch is at the museum.
 */
export function progressOf(stops: readonly TimedStop[], minutes: number, position: Coordonnees | null): Progress {
  const after = (i: number): Progress => ({ current: i, next: i + 1 < stops.length ? i + 1 : null });
  if (position) {
    const near = stops
      .map((s, i) => ({ i, d: metersBetween(position, s.place.coordonnees), gap: gapTo(s, minutes) }))
      .filter((x) => x.d <= THERE)
      .sort((a, b) => a.gap - b.gap || a.d - b.d)[0];
    if (near) return after(near.i);
  }
  const current = stops.findIndex((s) => minutes >= s.arrive && minutes < s.end);
  if (current >= 0) return after(current);
  const next = stops.findIndex((s) => minutes < s.arrive);
  return { current: null, next: next >= 0 ? next : null };
}

/** Minutes between now and the time planned for the stop. */
const gapTo = (s: TimedStop, minutes: number) =>
  minutes < s.arrive ? s.arrive - minutes : minutes > s.end ? minutes - s.end : 0;
