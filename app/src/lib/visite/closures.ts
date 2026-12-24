import { addDays, easter, isHoliday, weekdayOf } from "./calendar";

/** Days a place closes, read from the French sentence of the source. */
export interface Closures {
  /** 0 = Monday. */
  readonly weekdays: readonly number[];
  /** Every year, "12-25". */
  readonly dates: readonly string[];
  /** Days after Easter Sunday. */
  readonly movable: readonly number[];
  readonly holidays: boolean;
  /** Dates it opens in spite of the rest, "05-08". */
  readonly except: readonly string[];
  /** "2027-01-19" for one year, "10-16" for every year; on some weekdays only when given. */
  readonly ranges: readonly { readonly from: string; readonly to: string; readonly weekdays?: readonly number[] }[];
}

export const NO_CLOSURES: Closures = { weekdays: [], dates: [], movable: [], holidays: false, except: [], ranges: [] };

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/’/g, "'");
const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const MONTH = `(${MONTHS.join("|")})`;
const two = (n: number | string) => String(n).padStart(2, "0");
const stamp = (day: string, month: string, year?: string) =>
  `${year ? `${year}-` : ""}${two(MONTHS.indexOf(month) + 1)}-${two(day)}`;

const weekdaysIn = (t: string) => WEEKDAYS.flatMap((d, i) => (new RegExp(`\\b${d}s?\\b`).test(t) ? [i] : []));
/** "1er et 8 mai, 14 juillet" → ["05-01", "05-08", "07-14"] */
const datesIn = (t: string) =>
  [...t.matchAll(new RegExp(`(\\d{1,2})(?:er)?(?: et (\\d{1,2})(?:er)?)? ${MONTH}`, "g"))].flatMap(([, a, b, m]) =>
    [a, b].filter(Boolean).map((d) => stamp(d, m))
  );

const RANGE = new RegExp(`(\\d{1,2})(?:er)?(?: ${MONTH})?(?: (\\d{4}))? au (\\d{1,2})(?:er)? ${MONTH}(?: (?:en )?(\\d{4}))?`, "g");
const UNTIL = new RegExp(`jusqu'au (\\d{1,2})(?:er)? ${MONTH} (\\d{4})`);

/** "5 au 9 mai 2027" → its first and last day. */
export function rangesIn(text: string): { from: string; to: string }[] {
  const t = plain(text);
  const until = UNTIL.exec(t);
  if (until) return [{ from: "2000-01-01", to: stamp(until[1], until[2], until[3]) }];
  // The year is often written once, at the end of the sentence.
  const year = /\b(20\d\d)\b(?!.*\b20\d\d\b)/.exec(t)?.[1];
  return [...t.matchAll(RANGE)].map(([, d1, m1, y1, d2, m2, y2]) => {
    const last = y2 ?? year;
    const to = stamp(d2, m2, last);
    let from = stamp(d1, m1 ?? m2, y1 ?? last);
    if (last && from > to) from = stamp(d1, m1 ?? m2, String(Number(last) - 1));
    return { from, to };
  });
}

/** "10-31" → "11-01", on a leap year so that 29 February exists. */
const shift = (day: string, n: number) => addDays(`2028-${day}`, n).slice(5);

/**
 * Reads what can be read. Half days ("lundi matin") are left to the opening
 * hours, and the sentence itself is always shown to the visitor.
 */
export function readClosures(text: string | null): Closures {
  if (!text) return NO_CLOSURES;
  const weekdays = new Set<number>();
  const dates: string[] = [];
  const movable: number[] = [];
  const except: string[] = [];
  const ranges: Closures["ranges"][number][] = [];
  let holidays = false;
  let opens = false;

  for (const part of plain(text).split(/[;()]/).map((s) => s.trim())) {
    const [main, ...rest] = part.split(/\b(?:sauf|hors)\b/);
    except.push(...rest.flatMap(datesIn));
    if (opens) {
      // "Ouvert le samedi … (4 avril au 30 octobre)": closed the rest of the year.
      for (const r of rangesIn(main)) ranges.push({ from: shift(r.to.slice(-5), 1), to: shift(r.from.slice(-5), -1) });
      opens = false;
      continue;
    }
    if (/^ouvert (le|les|du) /.test(main)) {
      const on = weekdaysIn(main);
      if (on.length) for (let d = 0; d < 7; d++) if (!on.includes(d)) weekdays.add(d);
      opens = true;
      continue;
    }
    if (/^ouvre |^ferme a |beaucoup|chaque commerce|^en semaine|^grille/.test(main)) continue;

    let t = main.replace(new RegExp(`\\b(${WEEKDAYS.join("|")}) (matin|soir|apres-midi)\\b`, "g"), "");
    const take = (re: RegExp, days: number[]) => {
      if (!re.test(t)) return;
      movable.push(...days);
      t = t.replace(re, "");
    };
    take(/week-ends? de paques et de pentecote/, [-1, 0, 1, 48, 49, 50]);
    take(/dimanche de paques/, [0]);
    take(/lundi de paques/, [1]);
    take(/lundi de pentecote/, [50]);
    if (/jours? feries?/.test(t)) holidays = true;

    const spans = rangesIn(t);
    const days = weekdaysIn(t);
    if (spans.length) ranges.push(...spans.map((r) => (days.length ? { ...r, weekdays: days } : r)));
    else {
      days.forEach((d) => weekdays.add(d));
      dates.push(...datesIn(t));
    }
  }
  return { weekdays: [...weekdays].sort(), dates, movable, holidays, except, ranges };
}

const within = (date: string, { from, to }: { readonly from: string; readonly to: string }) => {
  if (from.length > 5) return date >= from && date <= to;
  const day = date.slice(5);
  return from <= to ? day >= from && day <= to : day >= from || day <= to;
};

/** Whether the sentence says the place is closed on that date. */
export function closedOn(c: Closures, date: string): boolean {
  const day = date.slice(5);
  const weekday = weekdayOf(date);
  if (c.ranges.some((r) => within(date, r) && (!r.weekdays || r.weekdays.includes(weekday)))) return true;
  if (c.except.includes(day)) return false;
  if (c.weekdays.includes(weekday) || c.dates.includes(day)) return true;
  if (c.holidays && isHoliday(date)) return true;
  const sunday = easter(Number(date.slice(0, 4)));
  return c.movable.some((n) => addDays(sunday, n) === date);
}

/** Closed for more than a month at a stretch, works for instance: not a place to give without a date. */
export const longClosure = (c: Closures) =>
  c.ranges.some((r) => r.from.length > 5 && (Date.parse(r.to) - Date.parse(r.from)) / 86_400_000 > 31);
