import { closedOn, longClosure } from "./closures";
import type { Place } from "./types";

const DAY = 1440;
const WEEK = 7 * DAY;

type Hours = NonNullable<Place["hours"]>;

/** Whether the place is open from `from` to `to`, minutes of a given weekday. */
export function openOn(hours: Hours, weekday: number, from: number, to: number): boolean {
  const a = weekday * DAY + from;
  const b = weekday * DAY + to;
  if (hours.some(([s, e]) => s <= a && e >= b)) return true;
  // The hours are cut on Sunday midnight: a night that goes on is found again on Monday.
  return b > WEEK && hours.some(([s, e]) => s <= a && e >= WEEK) && hours.some(([s, e]) => s <= 0 && e >= b - WEEK);
}

/** Weekdays with no opening between 6 a.m. and midnight. */
export function closedDays(hours: Hours): number[] {
  return [0, 1, 2, 3, 4, 5, 6].filter((d) => !hours.some(([s, e]) => s < (d + 1) * DAY && e > d * DAY + 360));
}

export interface Answer {
  readonly state: "open" | "closed" | "unknown";
  /** No date: some days of the week do not fit. */
  readonly someDays: boolean;
}

/** Without a date, a place counts as open when it is on at least this many days. */
export const ENOUGH_DAYS = 5;

type Day = { readonly weekday: number | null; readonly date: string | null };
type Known = Pick<Place, "hours" | "closed">;

/* The search asks the same question thousands of times about the same day. */
const answers = new WeakMap<Day, WeakMap<Known, Map<number, Answer>>>();
const openings = new WeakMap<Day, WeakMap<Known, Map<number, number | null>>>();

function memo<T>(cache: WeakMap<Day, WeakMap<Known, Map<number, T>>>, place: Known, day: Day, key: number, compute: () => T): T {
  let ofDay = cache.get(day);
  if (!ofDay) cache.set(day, (ofDay = new WeakMap()));
  let known = ofDay.get(place);
  if (!known) ofDay.set(place, (known = new Map()));
  let value = known.get(key);
  if (value === undefined) known.set(key, (value = compute()));
  return value;
}

/** Whether the place receives visitors for that stretch of the day, by what the sources say. */
export const isOpen = (place: Known, day: Day, from: number, to: number): Answer =>
  memo(answers, place, day, from * 10000 + to, () => readOpen(place, day, from, to));

function readOpen(
  place: Known,
  day: Day,
  from: number,
  to: number
): Answer {
  const { hours, closed } = place;
  if (day.date ? closedOn(closed, day.date) : longClosure(closed)) return { state: "closed", someDays: false };
  if (day.weekday !== null) {
    if (closed.weekdays.includes(day.weekday)) return { state: "closed", someDays: false };
    if (!hours) return { state: "unknown", someDays: false };
    return { state: openOn(hours, day.weekday, from, to) ? "open" : "closed", someDays: false };
  }
  if (!hours) return { state: "unknown", someDays: closed.weekdays.length > 0 };
  const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => !closed.weekdays.includes(d) && openOn(hours, d, from, to)).length;
  return { state: days >= ENOUGH_DAYS ? "open" : "closed", someDays: days < 7 };
}

/** Next quarter of an hour at which it is open for that long, within `within` minutes; null otherwise. */
export function nextOpening(
  place: Known,
  day: Day,
  from: number,
  minutes: number,
  within: number
): number | null {
  return memo(openings, place, day, (from * 1000 + minutes) * 1000 + within, () => {
    for (let t = 15 * Math.ceil(from / 15); t <= from + within; t += 15) {
      if (isOpen(place, day, t, t + minutes).state === "open") return t;
    }
    return null;
  });
}
