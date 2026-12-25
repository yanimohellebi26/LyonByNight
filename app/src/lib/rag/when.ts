import { addDays, isDay } from "@/lib/calendar/paris";
import { DAY, WEEK, isEve, isHoliday, lyonDate, weekMinute } from "@/lib/guide/hours";
import { clock, weekday } from "@/lib/guide/line";
import { weekdayOf } from "@/lib/visite/calendar";
import { closedOn, closuresInHours, readClosures, type Closures } from "@/lib/visite/closures";
import type { Lieu, Ouverture } from "@/types/guide";

/** The clock in Lyon when a question is asked */
export interface Now {
  /** YYYY-MM-DD */
  readonly date: string;
  /** Minutes since midnight */
  readonly minute: number;
}

export const nowInLyon = (at: Date = new Date()): Now => ({ date: lyonDate(at), minute: weekMinute(at) % DAY });

/** A stretch of the day, in minutes from midnight; past 1440 for the night after */
export interface Moment {
  readonly name: string;
  readonly from: number;
  readonly to: number;
  /** How many of these minutes a place has to be open to be worth the trip */
  readonly need: number;
}

/** When the visitor wants to go, as far as the messages say */
export interface When {
  /** Days asked for, in order; any of them will do. Absent for "un bar ouvert tard": no day was named. */
  readonly dates?: readonly string[];
  /** "Le dimanche", "on Mondays": every week, not the next one only */
  readonly weekly?: boolean;
  /** Absent when only the day was named */
  readonly moment?: Moment;
}

const between = (name: string, from: number, to: number, need = 60): Moment => ({ name, from, to, need });
/** A night out ends at four: after that, it is the bakeries and the markets of the next day that open. */
const NIGHT_END = 28 * 60;
/** Any opening from eight in the morning to the end of the night counts for "lundi". */
const WHOLE_DAY = between("", 8 * 60, NIGHT_END);
const MORNING = between("matin", 8 * 60, 12 * 60);
const LUNCH = between("midi", 12 * 60, 14 * 60);
const AFTERNOON = between("après-midi", 14 * 60, 18 * 60);
const EVENING = between("soir", 19 * 60, NIGHT_END);
/** "Late" is still open at half past midnight. */
const LATE = between("après minuit", DAY, DAY + 30, 30);
const NOW = "maintenant";
/** A night belongs to the day before until six in the morning. */
const NIGHT_CUT = 6 * 60;

const WEEKDAYS: readonly (readonly [string, number])[] = [
  ["lundi|monday", 0],
  ["mardi|tuesday", 1],
  ["mercredi|wednesday", 2],
  ["jeudi|thursday", 3],
  ["vendredi|friday", 4],
  ["samedi|saturday", 5],
  ["dimanche|sunday", 6],
];
const ANY_WEEKDAY = WEEKDAYS.map(([names]) => names).join("|");
const MONTHS = [
  "janvier|january|jan",
  "fevrier|february|feb",
  "mars|march",
  "avril|april",
  "mai|may",
  "juin|june",
  "juillet|july",
  "aout|august|aug",
  "septembre|september|sept",
  "octobre|october|oct",
  "novembre|november|nov",
  "decembre|december|dec",
];
const MONTH = `(${MONTHS.join("|")})`;
const DAY_NUMBER = "(\\d{1,2})(?:er|st|nd|rd|th)?";
const monthOf = (name: string) => MONTHS.findIndex((names) => names.split("|").includes(name)) + 1;

/** Feast days people name without their date */
const FEASTS: readonly (readonly [RegExp, number, number])[] = [
  [/\b(?:reveillon de noel|veille de noel|christmas eve)\b/g, 12, 24],
  [/\b(?:(?:reveillon|soir) (?:du nouvel an|du jour de l'an|de la saint.sylvestre)|saint.sylvestre|new year'?s eve)\b/g, 12, 31],
  [/\b(?:(?:la )?(?:saint|st).valentin|valentine'?s(?: day)?)\b/g, 2, 14],
  [/\b(?:jour de l'an|nouvel an(?! chinois)|new year'?s day)\b/g, 1, 1],
  // The Christmas market lasts a month.
  [/(?<!\b(?:marches?|sapins?|cadeaux?) de )\b(?:jour de noel|noel|christmas day|christmas)\b(?! (?:market|present|gift|tree))/g, 12, 25],
];

const iso = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** The date meant by a day and a month: this year's if it is still to come, else next year's. */
function dated(month: number, day: number, year: string | undefined, today: string): string | null {
  if (year) {
    const date = iso(Number(year.length === 2 ? `20${year}` : year), month, day);
    return isDay(date) ? date : null;
  }
  const first = Number(today.slice(0, 4));
  // Eight years on, for a 29 February.
  for (let y = first; y <= first + 8; y++) if (isDay(iso(y, month, day)) && iso(y, month, day) >= today) return iso(y, month, day);
  return null;
}

/** The next month that has this day of the month, on this weekday when one is named. */
function nextNumbered(day: number, on: number | null, today: string): string | null {
  for (let i = 0; i < 400; i++) {
    const date = addDays(today, i);
    if (Number(date.slice(8)) === day && (on === null || weekdayOf(date) === on)) return date;
  }
  return null;
}

/** "22 h", and "3 h du matin" for the small hours: the night follows the day named. */
const hourName = (minute: number) => `${clock(minute, "fr")}${minute > DAY ? " du matin (nuit qui suit)" : ""}`;

/** Takes words out of the text while reading them. */
class Reader {
  constructor(public text: string) {}

  take(pattern: RegExp, read: (match: readonly (string | undefined)[]) => boolean | void = () => {}): void {
    this.text = this.text.replace(pattern, (...all) => {
      const groups = all.slice(0, all.findIndex((a) => typeof a === "number")) as (string | undefined)[];
      return read(groups) === false ? (groups[0] ?? "") : " ";
    });
  }

  has(pattern: RegExp): boolean {
    let found = false;
    this.take(pattern, () => {
      found = true;
    });
    return found;
  }
}

function readDates(words: Reader, today: string): { dates: string[]; weekly: boolean } {
  const dates = new Set<string>();
  let weekly = false;
  const add = (date: string | null) => {
    if (date) dates.add(date);
    return date !== null;
  };

  words.take(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, ([, y, m, d]) => add(dated(Number(m), Number(d), y, today)));
  words.take(new RegExp(`\\b(?:(?:le|the) )?${DAY_NUMBER}(?: of)? ${MONTH}\\b(?! 19\\d\\d)(?:,? (20\\d\\d)\\b)?`, "g"), ([, d, m, y]) =>
    add(dated(monthOf(m!), Number(d), y, today))
  );
  words.take(new RegExp(`\\b${MONTH} (?:the )?${DAY_NUMBER}\\b(?! ?(?:h|heures?|personnes|people)\\b)(?:,? (20\\d\\d)\\b)?`, "g"), ([, m, d, y]) =>
    add(dated(monthOf(m!), Number(d), y, today))
  );
  // Day first, as in France: "le 2/1", "02/01/2027". "24/7" has neither the article nor the year.
  words.take(/\b(?:le |on |du |au )(\d{1,2})\/(\d{1,2})(?:\/(20\d\d|\d\d))?\b|\b(\d{1,2})\/(\d{1,2})\/(20\d\d|\d\d)\b/g, (m) =>
    add(dated(Number(m[2] ?? m[5]), Number(m[1] ?? m[4]), m[3] ?? m[6], today))
  );
  for (const [names, day] of WEEKDAYS) {
    words.take(new RegExp(`\\b(?:${names}) (?:the )?${DAY_NUMBER}\\b(?! ?(?:h|heures?|am|pm)\\b|[:h\\d])`, "g"), ([, n]) =>
      add(nextNumbered(Number(n), day, today))
    );
  }
  // "Le 28", from ten up: "le 7" may be the district.
  words.take(/\b(?:le|the) ([12]\d|3[01])(?:st|nd|rd|th)?\b(?! ?(?:h|heures?|bis|ter|rue|cours|quai|avenue|place|boulevard)\b|[:h/])/g, ([, n]) =>
    add(nextNumbered(Number(n), null, today))
  );
  for (const [pattern, month, day] of FEASTS) words.take(pattern, () => add(dated(month, day, undefined, today)));
  // "Le mardi 19 janvier": the weekday only repeats the date.
  if (dates.size > 0) words.take(new RegExp(`\\b(?:${ANY_WEEKDAY})\\b`, "g"));

  words.take(/\b(?:apres.demain|(?:the )?day after tomorrow)\b/g, () => add(addDays(today, 2)));
  words.take(/\b(?:demain|tomorrow)\b/g, () => add(addDays(today, 1)));
  words.take(/\b(?:aujourd'hui|today)\b/g, () => add(today));
  words.take(/\b(?:dans|in) (\d{1,2}) (?:jours?|days?)\b/g, ([, n]) => add(addDays(today, Number(n))));
  words.take(/\b(?:dans une semaine|in a week)\b/g, () => add(addDays(today, 7)));

  const comingUp = (day: number) => addDays(today, (day - weekdayOf(today) + 7) % 7);
  words.take(/\b(?:(le|les|on|at|next) )?(?:the )?week.?ends?\b( prochain)?/g, ([, before, after]) => {
    const sunday = comingUp(6);
    const later = (before === "next" || after) && weekdayOf(today) >= 5 ? 7 : 0;
    const days = [addDays(sunday, -1), sunday].map((d) => addDays(d, later));
    days.filter((d) => d >= today).forEach(add);
    if (/^(?:le|les|on|at)$/.test(before ?? "") && !after) weekly = true;
  });
  for (const [names, day] of WEEKDAYS) {
    words.take(
      new RegExp(`\\b(?:(le|les|chaque|tous les|every|next) )?(?:${names})(s)?\\b(?! gras\\b)( prochain)?`, "g"),
      ([, before, plural, after]) => {
        const next = before === "next" || after;
        add(next && weekdayOf(today) === day ? addDays(today, 7) : comingUp(day));
        if (!next && ((before && before !== "next") || plural)) weekly = true;
      }
    );
  }
  return { dates: [...dates].sort(), weekly };
}

const HOURS_AHEAD = /\b(?:dans|in) (une?|an?|\d{1,2}) ?(?:h|heures?|hours?)\b(?! ?\d)/g;
const HOUR = "(\\d{1,2})(?: ?(?:h|heures?)(?: ?(\\d\\d))?|:(\\d\\d)(?: ?([ap])\\.?m\\b\\.?)?| ?([ap])\\.?m\\b\\.?)";
const PART = "( (?:du|de l'|ce|cet|in the|this) ?(?:matin|apres-midi|soir|morning|afternoon|evening))?";
const minuteOf = ([h, a, b, ap1, ap2]: readonly (string | undefined)[]): number | null => {
  let hour = Number(h);
  const half = ap1 ?? ap2;
  if (half) hour = (hour % 12) + (half === "p" ? 12 : 0);
  const minutes = Number(a ?? b ?? 0);
  return hour <= 24 && minutes < 60 ? hour * 60 + minutes : null;
};

function readMoment(words: Reader, now: Now): { moment?: Moment; today: boolean } {
  let moment: Moment | undefined;
  let today = false;
  const keep = (m: Moment, isToday = false) => {
    moment ??= m;
    today ||= isToday;
  };

  if (
    words.has(/\b(?:(?:ouverte?s? |open )?(?:maintenant|right now|en ce moment|tout de suite|actuellement)|open now|currently open)\b/g)
  ) {
    const start = now.minute < NIGHT_CUT ? now.minute + DAY : now.minute;
    keep(between(NOW, start, start + 30, 30), true);
  }

  words.take(HOURS_AHEAD, ([, n]) => {
    const start = now.minute + (Number(n) || 1) * 60;
    keep(between(`vers ${hourName(start)}`, start, start + 30, 30), true);
  });

  const evening = /\b(?:soir|tonight|evening|night|diner|dinner)\b/.test(words.text);
  const place = (minute: number, part = "") => {
    const late = /soir|apres|evening|afternoon/.test(part) || (evening && !/matin|morning/.test(part));
    // "Ce soir à 8 h" is 20:00, and 2:00 belongs to the night of the day named.
    if (late && minute >= 5 * 60 && minute < 12 * 60) return minute + 12 * 60;
    return minute < 5 * 60 ? minute + DAY : minute;
  };
  words.take(/\b24 ?(?:h|heures)? ?(?:\/|sur) ?24\b|\b24\/7\b/g);
  words.take(new RegExp(`\\b(?:(?:de|entre|from|between) )?${HOUR}(?: (?:a|et|to|and|till|until) | ?- ?)${HOUR}${PART}`, "g"), (m) => {
    const [from, to] = [minuteOf(m.slice(1, 6)), minuteOf(m.slice(6, 11))];
    if (from === null || to === null) return false;
    const [a, b] = [place(from, m[11]), place(to, m[11])];
    const end = b > a ? b : b + DAY;
    keep(between(`de ${clock(a, "fr")} à ${clock(end, "fr")}`, a, end, Math.min(60, end - a)));
  });
  words.take(new RegExp(`\\b(jusqu'a|avant|until|till|before|by) ${HOUR}${PART}`, "g"), (m) => {
    const minute = minuteOf(m.slice(2, 7));
    if (minute === null) return false;
    const end = place(minute, m[7]);
    keep(between(`jusqu'à ${hourName(end)}`, end - 30, end, 30));
  });
  words.take(new RegExp(`\\b(?:apres|a partir de|des|after|from) ${HOUR}${PART}`, "g"), (m) => {
    const minute = minuteOf(m.slice(1, 6));
    if (minute === null) return false;
    const start = place(minute, m[6]);
    keep(between(`après ${hourName(start)}`, start, start + 60));
  });
  const at = (minute: number, part?: string) => {
    const start = place(minute, part);
    keep(between(`à ${hourName(start)}`, start, start + 30, 30));
  };
  words.take(new RegExp(`\\b(?:a|vers|at|around) ${HOUR}${PART}(?! de (?:marche|route|voiture|velo|train))`, "g"), (m) => {
    const minute = minuteOf(m.slice(1, 6));
    return minute === null ? false : at(minute, m[6]);
  });
  // "Vendredi 20h", "museum 10am": an hour alone, when it cannot be a length of time.
  words.take(new RegExp(`(?<!\\b(?:de|d'|en|dans|pendant|in|for|duree) ?)\\b${HOUR}${PART}`, "g"), (m) => {
    const minute = minuteOf(m.slice(1, 6));
    return minute === null || minute < 6 * 60 ? false : at(minute, m[6]);
  });
  if (evening) words.take(/\b(?:at|around) (\d{1,2})\b/g, ([, h]) => (Number(h) > 12 ? false : at(Number(h) * 60)));
  if (words.has(/\b(?:a minuit|at midnight)\b/g)) keep(LATE);

  if (words.has(/\b(?:tard|apres minuit|toute la nuit|late|after midnight|all night)\b/g)) keep(LATE);
  const near = (text: RegExp, m: Moment) => {
    if (words.has(new RegExp(`\\b(?:ce|cet|cette|this) (?:${text.source})\\b`, "g"))) keep(m, true);
    if (words.has(new RegExp(`\\b(?:${text.source})\\b`, "g"))) keep(m);
  };
  near(/apres.midi|afternoons?/, AFTERNOON);
  // Meals say the hour and also ask for a table: the words stay for the search.
  if (/\b(?:petit.dejeuner|breakfast)\b/.test(words.text)) keep(MORNING);
  else if (/\b(?:dejeuner|lunch)\b/.test(words.text)) keep(LUNCH);
  near(/midis?|lunchtime|noon/, LUNCH);
  near(/matins?|matinee|mornings?/, MORNING);
  if (words.has(/\b(?:tonight|cette nuit)\b/g)) keep(EVENING, true);
  if (words.has(/\ben soiree\b/g)) keep(EVENING);
  near(/soirs?|evenings?/, EVENING);
  // "Night club" and "boîte de nuit" are places.
  if (words.has(/\bla nuit\b/g)) keep(LATE);
  if (words.has(/\bnights?\b(?! ?(?:clubs?|life|bus))/g)) keep(EVENING);
  if (/\b(?:diner|dinner|supper)\b/.test(words.text)) keep(EVENING);
  return { moment, today };
}

/**
 * Reads the day and the time out of a message (normalized text), and gives back
 * the rest: "le 2 janvier" must not be taken for the second district.
 */
export function readWhen(text: string, now: Now): { readonly when: When; readonly rest: string } {
  const words = new Reader(text);
  // Past midnight, "ce soir" is still the night that began the day before.
  const night = now.minute < NIGHT_CUT;
  const read = readDates(words, now.date);
  const { moment, today } = readMoment(words, now);

  let { dates } = read;
  if (dates.length === 0 && (today || /^à/.test(moment?.name ?? ""))) {
    // "À 7 h", said in the afternoon, is for tomorrow.
    const over = !today && moment !== undefined && moment.to <= now.minute;
    dates = [addDays(now.date, over ? 1 : night && (moment === EVENING || moment?.name === NOW) ? -1 : 0)];
  }
  // "Mercredi matin", said on a Wednesday afternoon, is next week's.
  if (moment && !read.weekly && /\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\w+day)\b/.test(text)) {
    if (!/\b(?:today|aujourd'hui)\b/.test(text)) {
      dates = dates.map((d) => (d === now.date && moment.to <= now.minute + 30 ? addDays(d, 7) : d));
    }
  }
  return {
    when: { ...(dates.length > 0 && { dates, weekly: read.weekly }), ...(moment && { moment }) },
    rest: words.text.replace(/\s+/g, " ").trim(),
  };
}

/** A later message changes the day, the time or both, and keeps the rest. */
export function mergeWhen(before: When | undefined, after: When): When | undefined {
  // "Maintenant", then "et demain ?": the present moment goes with its day.
  const moment = after.moment ?? (after.dates && before?.moment?.name === NOW ? undefined : before?.moment);
  const days = after.dates ? after : before;
  if (!days?.dates && !moment) return undefined;
  return { ...(days?.dates && { dates: days.dates, weekly: days.weekly }), ...(moment && { moment }) };
}

/** The stretch looked at on a day; what is already past today does not count. */
function stretchOf({ moment = WHOLE_DAY }: When, date: string, now: Now): Moment {
  const past = date === now.date ? now.minute : date === addDays(now.date, -1) ? now.minute + DAY : 0;
  if (past <= moment.from || past >= moment.to) return moment;
  return { ...moment, from: past, need: Math.min(moment.need, moment.to - past) };
}

/** Minutes a place is open in a stretch of a weekday, by the hours of an ordinary week. */
function openMinutes(hours: readonly Ouverture[], day: number, { from, to }: Moment): number {
  const midnight = day * DAY;
  const parts = hours
    .flatMap(([start, end]) => [-WEEK, 0, WEEK].map((shift) => [start + shift, end + shift]))
    // "Tuesday" without hours is kept as the whole Tuesday: it says nothing of the night of Monday.
    .filter(([a, b]) => !(a === midnight + DAY && b - a >= DAY && b - a < WEEK && from < DAY))
    .sort(([a], [b]) => a - b);
  let sum = 0;
  let reached = midnight + from;
  for (const [a, b] of parts) {
    const end = Math.min(b, midnight + to);
    if (end <= reached) continue;
    if (a >= end) break;
    sum += end - Math.max(a, reached);
    reached = end;
  }
  return sum;
}

/** `check`: open on an ordinary week, but that day is a public holiday or the eve of one, or the hours are disputed. */
export type State = "open" | "check" | "closed" | "unknown";

type Sheet = Pick<Lieu, "ouvertures" | "visite" | "horaires_osm" | "horaires_texte">;
const closures = new WeakMap<Sheet, readonly Closures[]>();
function closuresOf(lieu: Sheet): readonly Closures[] {
  let found = closures.get(lieu);
  if (!found) {
    found = [readClosures(lieu.visite?.fermetures ?? null, lieu.ouvertures !== null), ...closuresInHours(lieu.horaires_osm, lieu.horaires_texte)];
    closures.set(lieu, found);
  }
  return found;
}

/** Closed that day whatever the week says: a yearly closure, works, or holidays its hours leave out. */
function closedByDate(lieu: Sheet, date: string, weekly: boolean): boolean {
  const all = closuresOf(lieu);
  // "Le lundi": closed this Monday and the next ones, not for a single public holiday.
  if (weekly) return all.some((c) => [0, 7, 14].every((n) => closedOn(c, addDays(date, n))));
  if (isHoliday(date) && /\bPH\b[^;]*\b(?:off|closed)\b/.test(lieu.horaires_osm ?? "")) return true;
  return all.some((c) => closedOn(c, date));
}

const NEXT_DAYS = [0, 1, 2, 3, 4, 5, 6];

/** Closed today and all week, for works or for the season: not a place to give, even when no day is named. */
export const isShut = (lieu: Sheet, now: Now): boolean =>
  NEXT_DAYS.every((n) => closedByDate(lieu, addDays(now.date, n), false));

/** Whether the guide knows the place to be open on that day, at the time asked for. */
export function stateOn(lieu: Lieu, when: When, date: string, now: Now): State {
  if (closedByDate(lieu, date, when.weekly ?? false)) return "closed";
  if (!lieu.ouvertures) return "unknown";
  const stretch = stretchOf(when, date, now);
  if (openMinutes(lieu.ouvertures, weekdayOf(date), stretch) < stretch.need) return "closed";
  if (lieu.horaires_a_verifier) return "check";
  return !when.weekly && (isHoliday(date) || isEve(date)) ? "check" : "open";
}

/** The best answer over the days asked for; over the whole week when none is. */
export function stateOf(lieu: Lieu, when: When, now: Now): State {
  if (!when.dates) {
    if (isShut(lieu, now)) return "closed";
    if (!lieu.ouvertures) return "unknown";
    const { moment = WHOLE_DAY } = when;
    return NEXT_DAYS.some((d) => openMinutes(lieu.ouvertures!, d, moment) >= moment.need)
      ? lieu.horaires_a_verifier ? "check" : "open"
      : "closed";
  }
  const states = when.dates.map((date) => stateOn(lieu, when, date, now));
  return (["open", "check", "unknown"] as const).find((s) => states.includes(s)) ?? "closed";
}

const LONG_DATE = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
/** "lundi 18 janvier 2027" */
export const longDate = (date: string): string => LONG_DATE.format(new Date(`${date}T12:00:00Z`));

/** The day, and what makes its hours uncertain */
export const dayName = (date: string): string =>
  longDate(date) + (isHoliday(date) ? " (jour férié)" : isEve(date) ? " (veille de fête)" : "");

/** "lundi 18 janvier 2027, midi" */
export function describeWhen({ dates, weekly, moment }: When): string {
  const days = dates?.map((d) => (weekly ? `le ${weekday(weekdayOf(d), "fr")}` : dayName(d))).join(" ou ");
  return [days, moment?.name].filter(Boolean).join(", ");
}
