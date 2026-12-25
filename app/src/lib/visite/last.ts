import { DURATIONS, type Duration } from "./types";
import { encodeTrip, type Trip } from "./address";

/** The last trip worked on, kept in this browser: "Visiter" opens on it again when asked. */
const KEY = "lyon-night-guide-trip";

export interface LastTrip {
  readonly query: string;
  readonly duration: Duration;
  readonly stops: number;
}

export function keepTrip(trip: Trip): void {
  const last: LastTrip = { query: encodeTrip(trip), duration: trip.choices.duration, stops: trip.days.flat().length };
  try {
    localStorage.setItem(KEY, JSON.stringify(last));
  } catch {
    // Storage full or unavailable: the address of the page still holds the trip.
  }
}

/** As stored: the same text while nothing changes. */
export function readLast(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** What was stored, without a date that has passed; null when it cannot be read or holds no stop. */
export function parseLast(text: string | null, today: string): LastTrip | null {
  try {
    const { query, duration, stops } = JSON.parse(text ?? "null") as LastTrip;
    if (typeof query !== "string" || !Object.hasOwn(DURATIONS, duration) || !(stops > 0)) return null;
    const params = new URLSearchParams(query);
    if ((params.get("j") ?? today) < today) params.delete("j");
    return { query: params.toString(), duration, stops };
  } catch {
    return null;
  }
}
