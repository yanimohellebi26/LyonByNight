import type { Ouverture, Univers } from "@/types/guide";

export const DAY = 1440;
export const WEEK = 7 * DAY;
/** A night belongs to the day before until six in the morning. */
const NIGHT_CUT = 6 * 60;
/** "Still open after midnight" means at least until half past. */
const LATE = 30;
const SOON = 45;

type Hours = readonly Ouverture[] | null;

/** Nobody eats, drinks or sees a show twenty hours in a row; a gym or a square can be open day and night. */
const SHIFT_MAX = 20 * 60;
const SHIFTS: readonly Univers[] = ["manger", "sortir", "culture"];

/**
 * Hours a source must have written wrong: "00:00-24:00" for a restaurant, or an
 * evening that ends in the middle of the morning ("19:00-10:30" for 22:30).
 */
export const implausible = (univers: Univers, hours: Hours): boolean =>
  SHIFTS.includes(univers) &&
  (hours ?? []).some(
    ([start, end]) =>
      end - start >= SHIFT_MAX ||
      (start % DAY >= 16 * 60 && end - start > 6 * 60 && end % DAY > 7 * 60 && end % DAY < 12 * 60),
  );

/** Minutes since Monday 00:00 in Lyon, whatever the clock of the machine. */
export function weekMinute(date: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  return day * DAY + Number(get("hour")) * 60 + Number(get("minute"));
}

function rangeAt(hours: readonly Ouverture[], minute: number): Ouverture | undefined {
  const m = ((minute % WEEK) + WEEK) % WEEK;
  // Sunday night runs past the end of the week: Monday 01:00 is also minute 10140.
  return (
    hours.find(([start, end]) => m >= start && m < end) ??
    hours.find(([start, end]) => m + WEEK >= start && m + WEEK < end)
  );
}

/** Null when the hours are not known. */
export function isOpenAt(hours: Hours, minute: number): boolean | null {
  return hours && rangeAt(hours, minute) !== undefined;
}

/** Still open after midnight, for the night in progress or to come. */
export function isOpenLate(hours: Hours, minute: number): boolean | null {
  const night = Math.floor((minute - NIGHT_CUT) / DAY);
  return isOpenAt(hours, (night + 1) * DAY + LATE);
}

/** An evening starts here, and a place has to stay open this long after to be worth the trip. */
const EVENING = 19 * 60;
const WORTH_IT = 60;

/** For the night in progress or to come: 0 open now, 1 opens later, 2 does not say, 3 closed. */
export function tonightRank(hours: Hours, minute: number): 0 | 1 | 2 | 3 {
  if (!hours || hours.length === 0) return 2;
  const night = Math.floor((minute - NIGHT_CUT) / DAY) * DAY;
  const from = Math.max(minute, night + EVENING);
  const to = night + DAY + NIGHT_CUT;
  const worth = hours.some(([start, end]) =>
    [-WEEK, 0, WEEK].some((shift) => Math.min(end + shift, to) - Math.max(start + shift, from) >= Math.min(WORTH_IT, to - from))
  );
  if (!worth) return 3;
  return isOpenAt(hours, minute) ? 0 : 1;
}

export type OpenStatus =
  | { readonly state: "unknown" }
  /** `until` and `from` are minutes of the week; `until` is null when it never closes. */
  | { readonly state: "open" | "closing"; readonly until: number | null }
  | { readonly state: "closed"; readonly from: number };

export function openStatus(hours: Hours, minute: number): OpenStatus {
  if (!hours || hours.length === 0) return { state: "unknown" };
  const range = rangeAt(hours, minute);
  if (range) {
    if (range[1] - range[0] >= WEEK) return { state: "open", until: null };
    // Two ranges that touch ("until midnight", then "from midnight") are one.
    let left = (range[1] - minute + WEEK) % WEEK || WEEK;
    for (let next = rangeAt(hours, minute + left); next && left < WEEK; next = rangeAt(hours, minute + left)) {
      left += (next[1] - minute - left + 2 * WEEK) % WEEK || WEEK;
    }
    if (left >= WEEK) return { state: "open", until: null };
    return { state: left <= SOON ? "closing" : "open", until: (minute + left) % WEEK };
  }
  const waits = hours.map(([start]) => (start - minute + WEEK) % WEEK);
  return { state: "closed", from: (minute + Math.min(...waits)) % WEEK };
}

/**
 * The ranges of one day (0 = Monday), in minutes from its midnight: a bar open
 * until 02:00 gives an end of 1560. An opening of several days is cut by day.
 */
export function rangesOfDay(hours: readonly Ouverture[], day: number): readonly Ouverture[] {
  const from = day * DAY;
  return hours.flatMap(([start, end]): Ouverture[] => {
    if (end - start > DAY) {
      const a = Math.max(start, from);
      const b = Math.min(end, from + DAY);
      return a < b ? [[a - from, b - from]] : [];
    }
    return start >= from && start < from + DAY ? [[start - from, end - from]] : [];
  });
}

/** Easter Sunday (Gregorian), as a UTC date. */
function easter(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1));
}

/** French public holidays, when the hours of an ordinary week may not hold. `iso` is YYYY-MM-DD. */
export function isHoliday(iso: string): boolean {
  if (/-(01-01|05-01|05-08|07-14|08-15|11-01|11-11|12-25)$/.test(iso)) return true;
  const days = (Date.parse(iso) - easter(Number(iso.slice(0, 4))).getTime()) / 86_400_000;
  return days === 1 || days === 39 || days === 50;
}

/** Christmas Eve and New Year's Eve: not holidays, but many places close early or change everything. */
export const isEve = (iso: string): boolean => /-12-(24|31)$/.test(iso);

/** Whether `minute`, the next one of its kind after `now` (both minutes of the week), falls on a public holiday. */
export function holidayAt(minute: number, now: number, today: string): boolean {
  const midnight = Math.floor(now / DAY) * DAY;
  const days = Math.floor(((minute < now ? minute + WEEK : minute) - midnight) / DAY);
  return isHoliday(new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10));
}

/** Today's date in Lyon, YYYY-MM-DD. */
export const lyonDate = (date: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(date);

/**
 * What is open between two times of a day (minutes from its midnight, past 1440
 * for the night after), as shares of that stretch from 0 to 1.
 */
export function openParts(
  hours: readonly Ouverture[],
  day: number,
  from: number,
  to: number
): readonly { readonly from: number; readonly to: number }[] {
  const start = day * DAY + from;
  return hours
    .flatMap(([a, b]) => [-WEEK, 0, WEEK].map((shift) => [a + shift - start, b + shift - start]))
    .filter(([a, b]) => b > 0 && a < to - from)
    .map(([a, b]) => ({ from: Math.max(0, a) / (to - from), to: Math.min(1, b / (to - from)) }));
}
