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
export function readClosures(text: string | null, hoursKnown = false): Closures {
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
    take(/(?:jeudi de l')?ascension/, [39]);
    if (/jours? feries?/.test(t)) holidays = true;

    const spans = rangesIn(t);
    const days = weekdaysIn(t);
    if (spans.length) ranges.push(...spans.map((r) => (days.length ? { ...r, weekdays: days } : r)));
    else {
      // "Lundi hors vacances scolaires": the hours, when there are any, know which Mondays.
      if (!hoursKnown || !rest.some((r) => /vacances scolaires/.test(r))) days.forEach((d) => weekdays.add(d));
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

const OSM_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const OSM_DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const OSM_DATE = `(?:(\\d{4}) )?(${OSM_MONTHS.join("|")})(?: (\\d{2}))?`;
const OSM_SPAN = new RegExp(`^${OSM_DATE}(?:-(?:${OSM_DATE}|(\\d{2})))?$`);
const OSM_DAY = `(?:${OSM_DAYS.join("|")})`;
const OSM_HEAD = new RegExp(`^(.*?):?(?: (${OSM_DAY}(?:[-,]${OSM_DAY})*))?$`);

/** "Aug 13-17 off", "2026 Dec 21-2026 Dec 30 off", "Jul 09-Aug 31: Su-We off": the periods an ordinary week leaves out. */
function rangesInOsm(hours: string): Closures["ranges"] {
  return hours.split(";").flatMap((rule) => {
    const head = OSM_HEAD.exec(/^(.*?) (?:off|closed)\b/.exec(rule.trim())?.[1] ?? "");
    if (!head) return [];
    const weekdays = head[2]?.split(",").flatMap((part) => {
      const [first, last = first] = part.split("-").map((d) => OSM_DAYS.indexOf(d));
      return Array.from({ length: ((last - first + 7) % 7) + 1 }, (_, i) => (first + i) % 7);
    });
    return head[1].split(",").flatMap((span) => {
      const m = OSM_SPAN.exec(span.trim());
      if (!m) return [];
      const [, y1, m1, d1, y2, m2, d2, sameMonth] = m;
      const day = (month: string, d: string) => `${two(OSM_MONTHS.indexOf(month) + 1)}-${d}`;
      const from = day(m1, d1 ?? "01");
      const to = day(m2 ?? m1, sameMonth ?? d2 ?? (m2 ? "31" : (d1 ?? "31")));
      const last = y1 && (y2 ?? (to < from ? Number(y1) + 1 : y1));
      return [{ from: y1 ? `${y1}-${from}` : from, to: last ? `${last}-${to}` : to, ...(weekdays && { weekdays }) }];
    });
  });
}

const CLOSED = /(?<!\p{L})ferm(?:ée?s?|etures?)(?: \p{L}+)?(?: :)? (?:les?|du|en|au mois) [^.]*/giu;
const NUMERIC = "(\\d{1,2})/(\\d{1,2})(?:/(?:20)?(\\d\\d))?";

/** The closing sentence of the tourist office, written the way readClosures expects it. */
const simpler = (sentence: string) =>
  plain(sentence)
    .replace(new RegExp(`${NUMERIC} au ${NUMERIC}`, "g"), (_, d1, m1, y1, d2, m2, y2) =>
      [d1, MONTHS[m1 - 1], y1 && `20${y1}`, "au", d2, MONTHS[m2 - 1], y2 && `20${y2}`].filter(Boolean).join(" ")
    )
    .replace(/ a \d{1,2} ?h(?:\d\d)?\b/g, "")
    .replace(new RegExp(`\\b(?:${WEEKDAYS.join("|")}) (?=\\d)`, "g"), "")
    .replace(new RegExp(`\\b(?:en|au mois d[e']) ?${MONTH}`, "g"), "du 1 $1 au 31 $1")
    .replace(/week-ends?/g, "samedis et dimanches");

/**
 * Closing days written in the hours themselves, which the ordinary week does
 * not show: annual holidays, public holidays, works.
 */
export function closuresInHours(osm: string | null, text: string | null): readonly Closures[] {
  const found: Closures[] = (text?.match(CLOSED) ?? []).map((sentence) => {
    const closures = readClosures(simpler(sentence));
    // "Fermé le lundi" is a rule, unless readable hours already say it; next to a date or an exception, it is not one.
    return osm || /\d|sauf|midi|matin|soir/.test(sentence) ? { ...closures, weekdays: [] } : closures;
  });
  if (osm) found.push({ ...NO_CLOSURES, ranges: rangesInOsm(osm) });
  if (text && /ferm[ée]e? temporairement/i.test(text)) {
    const back = /r[ée]ouverture en (20\d\d)/i.exec(text)?.[1];
    found.push({ ...NO_CLOSURES, ranges: [{ from: "2000-01-01", to: back ? `${Number(back) - 1}-12-31` : "9999-12-31" }] });
  }
  return found;
}
