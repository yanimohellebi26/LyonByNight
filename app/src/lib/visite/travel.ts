import type { Coordonnees } from "@/types";
import type { Leg } from "./types";
import { metersBetween, zoneOf } from "./zones";

/* The assumptions behind every travel time; the page states them. */
/** Streets are longer than the straight line. */
export const DETOUR = 1.3;
export const WALK_KMH = 4.5;
/** Beyond this walk, public transport is advised. */
export const WALK_MAX_METERS = 1800;
/** Walk to the stop, wait, and walk again. */
export const TRANSIT_FIXED_MIN = 12;
export const TRANSIT_KMH = 17;
/** Added when the way goes up to Fourvière or the Croix-Rousse. */
export const CLIMB_MIN = 8;

const hills = new WeakMap<Coordonnees, boolean>();
function onHill(c: Coordonnees): boolean {
  let hill = hills.get(c);
  if (hill === undefined) hills.set(c, (hill = zoneOf(c).hill));
  return hill;
}

/** The way from one place to the next, estimated. */
export function legBetween(a: Coordonnees, b: Coordonnees): Leg {
  const meters = Math.round(metersBetween(a, b) * DETOUR);
  const climb = meters > 250 && onHill(b) && !onHill(a);
  if (meters > WALK_MAX_METERS) {
    return { meters, minutes: round5(TRANSIT_FIXED_MIN + (meters / 1000 / TRANSIT_KMH) * 60), mode: "transit", climb };
  }
  return { meters, minutes: Math.ceil((meters / 1000 / WALK_KMH) * 60 + (climb ? CLIMB_MIN : 0)), mode: "walk", climb };
}

const round5 = (n: number) => 5 * Math.ceil(n / 5);
