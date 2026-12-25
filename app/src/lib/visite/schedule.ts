import type { Coordonnees } from "@/types";
import { addDays, isHoliday, sunsetOf, weekdayOf } from "./calendar";
import { isOpen, nextOpening } from "./hours";
import { legBetween } from "./travel";
import type { Choices, DayContext, Issue, Meal, Pace, Place, TimedStop } from "./types";
import { DURATIONS } from "./types";
import { startPoint } from "./zones";

export const LUNCH = { from: 11 * 60 + 45, latest: 14 * 60, minutes: 60 } as const;
export const DINNER = { from: 19 * 60, latest: 21 * 60 + 15, minutes: 75 } as const;
export const BAR = { from: 18 * 60, minutes: 60 } as const;
export const CLUB_FROM = 23 * 60;
/** Beyond this wait for a door to open, the place counts as closed. */
const PATIENCE = 240;
/** A view is seen from this long before sunset; one waits for it up to that long. */
const GOLDEN = { before: 50, wait: 120 } as const;
/** Sunset taken for a trip without a date: the middle of the year's range in Lyon. */
export const SUNSET_UNDATED = 19 * 60;

const STARTS_AT: Record<Pace, number> = { doux: 10 * 60 + 30, normal: 10 * 60, dense: 9 * 60 };

/** What is known of the day `index` of a trip. */
export function dayContext(choices: Choices, index: number): DayContext {
  const date = choices.date ? addDays(choices.date, index) : null;
  return {
    date,
    // A weekend is a Saturday and a Sunday, even without a date.
    weekday: date ? weekdayOf(date) : choices.duration === "weekend" ? 5 + index : null,
    startsAt: STARTS_AT[choices.pace],
    from: startPoint(choices.start),
    sunset: date ? sunsetOf(date) : SUNSET_UNDATED,
    holiday: date !== null && isHoliday(date),
  };
}

export const dayCount = (choices: Pick<Choices, "duration">) => DURATIONS[choices.duration];

/** Where the visitor stands in the day. */
export interface Clock {
  readonly time: number;
  readonly at: Coordonnees | null;
  readonly lunch: boolean;
  readonly dinner: boolean;
}

export const clockOf = (day: DayContext): Clock => ({ time: day.startsAt, at: day.from, lunch: false, dinner: false });

/** The meal a place serves when reached at that time, if any. */
function mealAt(place: Place, arrive: number, clock: Clock): Meal | null {
  if (!place.roles.includes("meal")) return null;
  const onlyMeal = place.roles.length === 1;
  if (!clock.lunch && arrive <= LUNCH.latest + 45 && (onlyMeal || arrive >= LUNCH.from - 45)) return "lunch";
  if (!clock.dinner && (onlyMeal || arrive >= DINNER.from - 90)) return "dinner";
  return null;
}

const quarter = (t: number) => 5 * Math.ceil(t / 5);

/** The next stop on the clock: the way there, the wait, the visit, and what may go wrong. */
export function advance(clock: Clock, place: Place, day: DayContext): { stop: TimedStop; clock: Clock } {
  const works = funicularStopped(place, day.date);
  const way = clock.at ? legBetween(clock.at, place.coordonnees) : null;
  const leg = way && works && way.mode === "transit" ? { ...way, minutes: way.minutes + REPLACEMENT_BUS_MIN } : way;
  const arrive = quarter(clock.time + (leg?.minutes ?? 0));
  const meal = mealAt(place, arrive, clock);
  const bar = !meal && place.roles[0] === "bar";
  const minutes = meal === "lunch" ? LUNCH.minutes : meal === "dinner" ? DINNER.minutes : place.minutes;
  const earliest = meal === "lunch" ? LUNCH.from : meal === "dinner" ? DINNER.from : bar ? barFrom(place) : 0;

  let start = Math.max(arrive, earliest);
  const golden = 5 * Math.round((day.sunset - GOLDEN.before) / 5);
  if (isView(place) && !meal && start < golden && golden - start <= GOLDEN.wait) start = golden;
  // A kitchen that stops at two still serves whoever sits down at a quarter past one.
  const needed = meal ? 45 : minutes;
  let answer = isOpen(place, day, start, start + needed);
  if (answer.state === "closed") {
    const later = nextOpening(place, day, start, needed, PATIENCE);
    if (later !== null) {
      start = later;
      answer = isOpen(place, day, start, start + needed);
    }
  }
  const end = start + minutes;

  const issues: Issue[] = [];
  if (answer.state === "closed") {
    const some = isOpen(place, day, start, start + Math.min(20, needed));
    issues.push(some.state === "open" ? "short" : "closed");
  } else if (answer.state === "unknown") {
    issues.push("unknown");
  }
  if (answer.state !== "closed" && answer.someDays) issues.push("some-days");
  if (place.disputed && answer.state === "open") issues.push("disputed");
  if (day.holiday && place.hours && answer.state !== "closed") issues.push("holiday");
  if (place.interior === false && !meal && !bar && start > day.sunset + 20 && !place.moments.some((m) => m === "soir" || m === "nuit")) {
    issues.push("dark");
  }
  if (works) issues.push("works");
  if (day.date && place.months && !place.months.includes(Number(day.date.slice(5, 7)))) issues.push("season");

  return {
    stop: { place, leg, arrive, start, end, meal, issues },
    clock: {
      time: end,
      at: place.coordonnees,
      lunch: clock.lunch || meal === "lunch",
      dinner: clock.dinner || meal === "dinner",
    },
  };
}

/** Added to a ride when buses replace the funicular. */
const REPLACEMENT_BUS_MIN = 10;

/** True when every funicular that climbs to the place is stopped that day. */
export const funicularStopped = (place: Pick<Place, "funicular">, date: string | null) =>
  date !== null &&
  place.funicular.length > 0 &&
  place.funicular.every(({ works }) => works !== null && date >= works.from && date <= works.to);

export const isView = (place: Pick<Place, "themes" | "moments">) =>
  place.themes[0] === "vues" || place.moments.includes("coucher");

export const barFrom = (place: Pick<Place, "genre">) => (place.genre === "club" ? CLUB_FROM : BAR.from);

/** A day in the order given, timed. The order is the visitor's: nothing is moved, only flagged. */
export function scheduleDay(places: readonly Place[], day: DayContext): TimedStop[] {
  const stops: TimedStop[] = [];
  let clock = clockOf(day);
  for (const place of places) {
    const next = advance(clock, place, day);
    stops.push(next.stop);
    clock = next.clock;
  }
  return stops;
}

export interface DayTotals {
  readonly walkMeters: number;
  readonly walkMinutes: number;
  readonly transit: number;
  /** Entries whose price is known, in euros; meals and drinks are left out. */
  readonly entries: number;
  /** Paying places whose price is not known. */
  readonly unknownPrices: number;
}

/** What someone pays to get in, at the student rate when they have it; null when no source says. */
export function entryPrice(place: Place, student: boolean): number | null {
  if (place.free) return 0;
  if (student && place.studentPrice !== null) return place.studentPrice;
  return place.price;
}

export function totalsOf(stops: readonly TimedStop[], student: boolean): DayTotals {
  const walks = stops.flatMap((s) => (s.leg?.mode === "walk" ? [s.leg] : []));
  const visits = stops.filter((s) => !s.meal && s.place.roles.includes("visit"));
  const prices = visits.map((s) => entryPrice(s.place, student));
  return {
    walkMeters: walks.reduce((n, l) => n + l.meters, 0),
    walkMinutes: walks.reduce((n, l) => n + l.minutes, 0),
    transit: stops.filter((s) => s.leg?.mode === "transit").length,
    entries: prices.reduce<number>((n, p) => n + (p ?? 0), 0),
    unknownPrices: prices.filter((p) => p === null).length,
  };
}
