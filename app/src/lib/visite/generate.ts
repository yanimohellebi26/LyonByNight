import type { Coordonnees } from "@/types";
import { advance, clockOf, dayContext, dayCount, entryPrice, isView, scheduleDay, CLUB_FROM, DINNER, LUNCH, type Clock } from "./schedule";
import { legBetween } from "./travel";
import { metersBetween } from "./zones";
import type { Choices, DayContext, Pace, Place, Role, Stop, Theme, TimedStop } from "./types";
import { THEMES } from "./types";

/**
 * Builds a trip from the choices alone. The same choices always give the same
 * trip: no clock, no chance. Each day is searched on its own, keeping the best
 * few beginnings at every step (a beam search); what a day uses is not offered
 * to the next ones.
 */

interface Rhythm {
  readonly visits: number;
  readonly walkMeters: number;
  readonly bars: number;
  /** What a minute without anything to do costs. */
  readonly idle: number;
}
export const RHYTHM: Record<Pace, Rhythm> = {
  doux: { visits: 3, walkMeters: 5000, bars: 1, idle: 0.2 },
  normal: { visits: 5, walkMeters: 7500, bars: 2, idle: 0.45 },
  dense: { visits: 7, walkMeters: 10500, bars: 3, idle: 0.6 },
};

/** Three stops shorter than this count for one visit. */
export const SHORT = 25;
const BEAM = 16;
const BRANCHES = 7;
const VALUE = { 1: 100, 2: 64, 3: 40, 4: 16 } as const;
/** Worth more than anything else: a locked stop stays. */
const LOCKED = 1000;

export interface Held {
  /** Kept on their day, in the order of the search. */
  readonly locked: readonly (readonly string[])[];
  /** Taken out by the visitor: not offered again. */
  readonly removed: readonly string[];
}
const NOTHING: Held = { locked: [], removed: [] };

/** What the visitor asked for, as a yes or no on one place. Meals and bars answer to the budget only. */
export function allowed(place: Place, choices: Choices, role: Role = place.roles[0]): boolean {
  if (role !== "visit") return true;
  // Pools and climbing gyms complete the selection for those who asked for sport, not for the others.
  if (place.priority === 4 && !choices.wishes.includes(place.themes[0])) return false;
  if (choices.wishes.includes("gratuit") && entryPrice(place, choices.student) !== 0) return false;
  return !(choices.wishes.includes("pluie") && place.interior !== true);
}

const themesOf = (choices: Choices) => THEMES.filter((t) => choices.wishes.includes(t));

/** Same text, same number: varies a trip without chance. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

interface State {
  readonly clock: Clock;
  readonly stops: readonly TimedStop[];
  readonly ids: ReadonlySet<string>;
  readonly themes: readonly Theme[];
  readonly score: number;
  readonly visits: number;
  readonly bars: number;
  readonly walked: number;
  readonly done: boolean;
}

type Counts = Record<Theme, number>;
const noCounts = (): Counts => ({ manger: 0, culture: 0, patrimoine: 0, sport: 0, fetes: 0, vues: 0 });

/** Interest of a place whatever the hour, for these choices. */
function interest(place: Place, choices: Choices, wished: readonly Theme[]): number {
  // A courtyard crossed in ten minutes does not weigh as much as a museum.
  let value = VALUE[place.priority] * (place.minutes < SHORT ? 0.55 : place.minutes < 50 ? 0.9 : 1.1);
  if (wished.length > 0) {
    if (wished.includes(place.themes[0])) value = value * 1.35 + 22;
    else if (place.themes.some((t) => wished.includes(t))) value = value * 1.15 + 12;
    // The first sights of the city stay in the running for a first visit.
    else value *= place.priority === 1 ? 0.55 : 0.3;
  }
  const price = entryPrice(place, choices.student);
  if (price !== null) value -= price * (choices.student ? 1.4 : 0.5);
  if (choices.variant > 0) value *= 0.7 + 0.6 * hash(`${place.code}${choices.variant}`);
  return value;
}

/** Interest of a table: what it serves, what it costs. */
function mealInterest(place: Place, choices: Choices, wished: readonly Theme[], genres: ReadonlyMap<string, number>): number {
  let value = 20 + VALUE[place.priority] * (wished.includes("manger") ? 0.6 : 0.3);
  const lowest = place.price ?? place.priceRange?.[0] ?? null;
  if (lowest !== null) {
    value += 6;
    const comfortable = choices.student ? 16 : 32;
    if (lowest > comfortable) value -= (lowest - comfortable) * (choices.student ? 2.5 : 1.2);
  }
  if (place.genre === "bouchon") value += 14;
  if (place.minutes < 45 && !choices.student) value -= 25;
  value -= 12 * Math.min(2, genres.get(place.genre) ?? 0);
  if (choices.variant > 0) value += 24 * hash(`${place.code}${choices.variant}`);
  return value;
}

/** Minutes of a stop spent in the hour before sunset or the half hour after it. */
const goldenMinutes = ({ start, end }: TimedStop, day: DayContext) =>
  Math.min(end, day.sunset + 30) - Math.max(start, day.sunset - 75);

/** What a visit takes from the pace of the day. A sunset is a pause: it takes nothing. */
export const effort = (stop: TimedStop, day: DayContext) =>
  isView(stop.place) && goldenMinutes(stop, day) > 0 ? 0 : stop.place.minutes < SHORT ? 1 / 3 : 1;

/** How well the hour suits the place. */
function moment(stop: TimedStop, day: DayContext, wished = false): number {
  const { place, start } = stop;
  let value = 0;
  if (isView(place) && goldenMinutes(stop, day) > 0) value += wished ? 80 : 50;
  if (place.moments.length > 0) {
    const now = start < 720 ? "matin" : start < 840 ? "midi" : start < 1080 ? "apres-midi" : start < 1290 ? "soir" : "nuit";
    if (place.moments.includes(now)) value += 14;
    else if (value === 0) value -= 14;
  }
  return value;
}

interface Search {
  readonly day: DayContext;
  readonly choices: Choices;
  readonly rhythm: Rhythm;
  readonly wished: readonly Theme[];
  readonly visits: readonly Place[];
  readonly meals: readonly Place[];
  readonly bars: readonly Place[];
  readonly value: ReadonlyMap<string, number>;
  readonly mealValue: ReadonlyMap<string, number>;
  readonly locked: ReadonlySet<string>;
  /** Themes and kinds of table already served on the days before. */
  readonly served: Counts;
  readonly genres: ReadonlyMap<string, number>;
  /** A view kept for the end of the day. */
  readonly atSunset?: string;
}

const KINDS_ONCE = new Set(["marche", "escalade", "piscine"]);
const isTreat = (p: Place) => p.themes[0] === "manger" && p.minutes < 30;
/** One treat to taste a day, one gym, and a park or its zoo, not both. */
const sameThing = (a: Place, b: Place) =>
  (a.genre === b.genre && KINDS_ONCE.has(a.genre)) ||
  (isTreat(a) && isTreat(b)) ||
  (a.genre === "parc" && b.genre === "parc" && metersBetween(a.coordonnees, b.coordonnees) < 900);
const REFUSED = new Set(["closed", "short", "dark", "season"]);

/** The state after one more stop, or null when it does not hold. */
function extend(state: State, place: Place, role: Role, s: Search): State | null {
  const { stop, clock } = advance(state.clock, place, s.day);
  const locked = s.locked.has(place.id);
  if (stop.issues.some((i) => REFUSED.has(i))) return null;
  // Nobody is sent to a table or a bar whose hours are unknown.
  if (role !== "visit" && !locked && stop.issues.includes("unknown")) return null;
  if (role === "meal" && !stop.meal) return null;
  if (role !== "meal" && stop.meal) return null;
  if (stop.meal === "lunch" && stop.start > LUNCH.latest) return null;
  if (stop.meal === "dinner" && stop.start > DINNER.latest) return null;

  const wait = stop.start - stop.arrive;
  const walked = state.walked + (stop.leg?.mode === "walk" ? stop.leg.meters : 0);
  if (walked > s.rhythm.walkMeters && !locked) return null;

  let score = (role === "meal" ? s.mealValue : s.value).get(place.id) ?? 0;
  if (role === "visit") {
    // After dinner, only what is worth seeing at night, and before the bars.
    if (clock.dinner && !locked && (state.bars > 0 || !(isView(place) || place.moments.some((m) => m === "soir" || m === "nuit")))) return null;
    // A visit leaves time to sit down for the next meal.
    if (s.meals.length > 0 && !clock.lunch && stop.end > LUNCH.latest - 45) return null;
    if (s.meals.length > 0 && clock.lunch && !clock.dinner && stop.end > DINNER.latest - 45) return null;
    if (stop.end > 23 * 60 + 30) return null;
    if (place.id === s.atSunset && goldenMinutes(stop, s.day) <= 0) return null;
    score += moment(stop, s.day, s.wished.includes("vues"));
    // Two markets or two climbing gyms in one day are one too many.
    if (!locked && state.stops.some((x) => sameThing(x.place, place))) return null;
    const theme = place.themes[0];
    const today = state.themes.filter((t) => t === theme).length;
    score *= 0.72 ** today;
    if (s.wished.includes(theme)) {
      const least = Math.min(...s.wished.filter((t) => t !== "fetes").map((t) => s.served[t]));
      if (today === 0) score += s.served[theme] <= least ? 40 : 12;
    }
  } else if (role === "bar") {
    if (place.genre === "club" ? stop.start < CLUB_FROM || stop.start > 25 * 60 : stop.end > 25 * 60) return null;
    if (state.stops.some((x) => x.place.genre === "club")) return null;
  }
  if (stop.issues.includes("unknown")) score -= place.interior === false ? 3 : 14;
  if (stop.leg) score -= stop.leg.minutes * 1.5 + (stop.leg.mode === "transit" ? 24 : 0);
  // Free time before a table or a sunset is part of the day; before a visit it is time lost.
  score -= (stop.meal || place.id === s.atSunset ? Math.max(0, wait - 40) : wait) * s.rhythm.idle;
  if (locked) score += LOCKED;

  return {
    clock,
    stops: [...state.stops, stop],
    ids: new Set(state.ids).add(place.id),
    themes: role === "visit" ? [...state.themes, place.themes[0]] : state.themes,
    score: state.score + score,
    visits: state.visits + (role === "visit" ? effort(stop, s.day) : 0),
    bars: state.bars + (role === "bar" ? 1 : 0),
    walked,
    done: false,
  };
}

function next(state: State, s: Search): State[] {
  const { clock } = state;
  const near = (role: Role, list: readonly Place[]) =>
    list
      .flatMap((p) => {
        if (state.ids.has(p.id)) return [];
        const x = extend(state, p, role, s);
        return x ? [x] : [];
      })
      .sort(better)
      .slice(0, BRANCHES);

  const out: State[] = [];
  if (state.visits < s.rhythm.visits - 0.1) out.push(...near("visit", s.visits));
  // The pace is reached: a view at sunset still ends the day.
  else if (s.atSunset) out.push(...near("visit", s.visits.filter((p) => p.id === s.atSunset)));
  if (!clock.lunch || (!clock.dinner && (clock.time >= 16 * 60 || out.length === 0))) out.push(...near("meal", s.meals));
  if (clock.dinner && state.bars < s.rhythm.bars) out.push(...near("bar", s.bars));
  return out;
}

/** Ranking of beginnings that have not used the same time yet. */
const rank = (s: State) => s.score - (s.clock.time - s.stops[0].arrive) * 0.12;
const better = (a: State, b: State) => rank(b) - rank(a) || (last(a) < last(b) ? -1 : 1);
const last = (s: State) => s.stops[s.stops.length - 1].place.id;

/** What a day without a meal is worth less. */
const finalScore = (s: State) => s.score + (s.clock.lunch ? 60 : 0) + (s.clock.dinner ? 60 : 0);

/** The best day found; a view it shows by daylight is tried again at sunset, and the better day stays. */
function searchDay(s: Search): readonly TimedStop[] {
  const day = beamSearch(s);
  const early = day.stops.find((x) => isView(x.place) && goldenMinutes(x, s.day) <= 0);
  if (!early || day.stops.some((x) => isView(x.place) && goldenMinutes(x, s.day) > 0)) return day.stops;
  const evening = beamSearch({ ...s, atSunset: early.place.id });
  return finalScore(evening) > finalScore(day) ? evening.stops : day.stops;
}

function beamSearch(s: Search): State {
  const start: State = {
    clock: clockOf(s.day),
    stops: [],
    ids: new Set(),
    themes: [],
    score: 0,
    visits: 0,
    bars: 0,
    walked: 0,
    done: false,
  };
  let beam: State[] = [start];
  let best: State = start;
  while (beam.length > 0) {
    const found = beam.flatMap((state) => next(state, s)).sort(better);
    // The same places in another order are one candidate: keep its best order.
    const seen = new Set<string>();
    beam = [];
    for (const state of found) {
      const key = [...state.ids].sort().join() + last(state);
      if (seen.has(key)) continue;
      seen.add(key);
      beam.push(state);
      if (beam.length === BEAM) break;
    }
    for (const state of beam) {
      const gain = finalScore(state) - finalScore(best);
      if (gain > 1e-9 || (Math.abs(gain) <= 1e-9 && last(state) < (best.stops.length ? last(best) : "~"))) best = state;
    }
  }
  return best;
}

/** Puts back a locked stop the search could not fit, where it makes the shortest detour. */
function insertAt(ids: readonly string[], place: Place, byId: ReadonlyMap<string, Place>, from: Coordonnees | null): string[] {
  let best = ids.length;
  let shortest = Infinity;
  const at = (i: number) => (i < 0 ? from : byId.get(ids[i])?.coordonnees) ?? null;
  for (let i = 0; i <= ids.length; i++) {
    const before = at(i - 1);
    const after = i < ids.length ? at(i) : null;
    const added =
      (before ? legBetween(before, place.coordonnees).minutes : 0) +
      (after ? legBetween(place.coordonnees, after).minutes : 0) -
      (before && after ? legBetween(before, after).minutes : 0);
    if (added < shortest) [shortest, best] = [added, i];
  }
  return [...ids.slice(0, best), place.id, ...ids.slice(best)];
}

/** Where a place the search could not seat spoils the day the least: fewest closed doors, then the earliest end. */
function insertInTime(ids: readonly string[], place: Place, byId: ReadonlyMap<string, Place>, day: DayContext): string[] {
  const orders = Array.from({ length: ids.length + 1 }, (_, i) => [...ids.slice(0, i), place.id, ...ids.slice(i)]);
  const cost = (order: readonly string[]) => {
    const stops = scheduleDay(order.map((id) => byId.get(id)!), day);
    const closed = stops.filter((s) => s.issues.includes("closed") || s.issues.includes("short")).length;
    return closed * 10_000 + stops.at(-1)!.end;
  };
  return orders.map((order) => ({ order, cost: cost(order) })).reduce((a, b) => (b.cost < a.cost ? b : a)).order;
}

export function generateTrip(places: readonly Place[], choices: Choices, held: Held = NOTHING): Stop[][] {
  const days = dayCount(choices);
  const byId = new Map(places.map((p) => [p.id, p]));
  const wished = themesOf(choices);
  // Locks beyond the last day move to it.
  const locked: string[][] = Array.from({ length: days }, () => []);
  held.locked.forEach((ids, i) => locked[Math.min(i, days - 1)].push(...ids.filter((id) => byId.has(id))));
  const taken = new Set([...held.removed, ...locked.flat()]);

  // Nothing chosen: one drink to end the day. Otherwise bars are for those who ask for them.
  const bars = wished.includes("fetes") ? RHYTHM[choices.pace].bars : choices.wishes.length === 0 ? 1 : 0;
  const served = noCounts();
  const genres = new Map<string, number>();
  const visitValue = new Map(places.map((p) => [p.id, interest(p, choices, wished)]));

  return locked.map((mine, index) => {
    const day = dayContext(choices, index);
    const free = places.filter((p) => mine.includes(p.id) || (p.auto && !taken.has(p.id)));
    const keep = (role: Role) =>
      free.filter((p) => p.roles.includes(role) && (mine.includes(p.id) || allowed(p, choices, role)));
    const meals = keep("meal");
    const mealValue = new Map(meals.map((p) => [p.id, mealInterest(p, choices, wished, genres)]));
    const rhythm = RHYTHM[choices.pace];

    const stops = searchDay({
      day,
      choices,
      rhythm: { ...rhythm, visits: Math.max(rhythm.visits, mine.length), bars: bars || mine.length },
      wished,
      visits: keep("visit"),
      meals,
      bars: bars > 0 ? keep("bar") : keep("bar").filter((p) => mine.includes(p.id)),
      value: visitValue,
      mealValue,
      locked: new Set(mine),
      served,
      genres,
    });

    let ids = stops.map((s) => s.place.id);
    for (const id of mine) if (!ids.includes(id)) ids = insertAt(ids, byId.get(id)!, byId, day.from);
    for (const id of ids) {
      const p = byId.get(id)!;
      taken.add(id);
      if (p.roles[0] === "visit") served[p.themes[0]]++;
      if (p.roles[0] === "meal") genres.set(p.genre, (genres.get(p.genre) ?? 0) + 1);
    }
    return ids.map((id) => ({ id, locked: mine.includes(id) }));
  });
}

/** The same stops of a day in an order that holds: opening hours first, then the walk. `startsAt` when the day began late. */
export function reorderDay(places: readonly Place[], ids: readonly string[], choices: Choices, index: number, startsAt?: number | null): string[] {
  const mine = ids.flatMap((id) => places.find((p) => p.id === id) ?? []);
  const planned = dayContext(choices, index);
  const day = { ...planned, startsAt: startsAt ?? planned.startsAt };
  const stops = searchDay({
    day,
    choices,
    rhythm: { visits: 99, bars: 99, walkMeters: Infinity, idle: 0.45 },
    wished: [],
    visits: mine.filter((p) => p.roles.includes("visit")),
    meals: mine.filter((p) => p.roles.includes("meal")),
    bars: mine.filter((p) => p.roles.includes("bar")),
    value: new Map(),
    mealValue: new Map(),
    locked: new Set(ids),
    served: noCounts(),
    genres: new Map(),
  });
  const byId = new Map(mine.map((p) => [p.id, p]));
  let out = stops.map((s) => s.place.id);
  for (const p of mine) if (!out.includes(p.id)) out = insertInTime(out, p, byId, day);
  return out;
}

export interface Alternative {
  readonly place: Place;
  readonly stop: TimedStop;
}

/**
 * Places that could take the seat at `position` of a day: open at that hour,
 * near the stops around it, of the same kind first. `replace` is false to add
 * a stop instead of changing one.
 */
export function alternatives(
  places: readonly Place[],
  ids: readonly string[],
  position: number,
  choices: Choices,
  index: number,
  used: ReadonlySet<string>,
  replace = true,
  count = 5,
  startsAt?: number | null
): Alternative[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  const planned = dayContext(choices, index);
  const day = { ...planned, startsAt: startsAt ?? planned.startsAt };
  const current = replace ? byId.get(ids[position]) : undefined;
  let clock = clockOf(day);
  for (const id of ids.slice(0, position)) {
    const p = byId.get(id);
    if (p) clock = advance(clock, p, day).clock;
  }
  const meal = current ? advance(clock, current, day).stop.meal : null;
  const role: Role | null = meal ? "meal" : (current?.roles[0] ?? null);
  const after = byId.get(ids[replace ? position + 1 : position]);
  const wished = themesOf(choices);

  return places
    .flatMap((place) => {
      if (used.has(place.id) || !place.auto) return [];
      if (role ? !place.roles.includes(role) : false) return [];
      if (!allowed(place, choices, role ?? place.roles[0])) return [];
      const { stop } = advance(clock, place, day);
      if (stop.issues.some((i) => REFUSED.has(i)) || stop.start - stop.arrive > 75) return [];
      if (role && meal !== stop.meal) return [];
      const away = after ? legBetween(place.coordonnees, after.coordonnees).minutes : 0;
      const value =
        (stop.meal ? mealInterest(place, choices, wished, new Map()) : interest(place, choices, wished)) * 0.5 +
        (current && place.themes[0] === current.themes[0] ? 14 : 0) +
        moment(stop, day) -
        2 * ((stop.leg?.minutes ?? 0) + away) -
        (stop.issues.includes("unknown") ? 8 : 0);
      return [{ place, stop, value }];
    })
    .sort((a, b) => b.value - a.value || (a.place.id < b.place.id ? -1 : 1))
    .slice(0, count);
}
