/** Dates here are YYYY-MM-DD and hours HH:MM, both as read on a clock in Lyon. */
const ZONE = "Europe/Paris";

const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** The day it is in Lyon. */
export const parisToday = (now = new Date()): string => DAY_FORMAT.format(now);

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whether a YYYY-MM-DD string is a day of the calendar: 2027-02-30 is not. */
export function isDay(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const time = Date.parse(`${date}T12:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === date;
}

/** Clock time `minutes` later: 22:30 + 180 is 01:30 the next day. */
export function addMinutes(date: string, hour: string, minutes: number): { date: string; hour: string } {
  const [h, m] = hour.split(":").map(Number);
  const total = h * 60 + m + minutes;
  const rest = ((total % 1440) + 1440) % 1440;
  return {
    date: addDays(date, Math.floor(total / 1440)),
    hour: `${String(Math.floor(rest / 60)).padStart(2, "0")}:${String(rest % 60).padStart(2, "0")}`,
  };
}

/** "+01:00" in winter, "+02:00" in summer, for a clock time in Lyon. */
export function parisOffset(date: string, hour: string): string {
  const guess = new Date(`${date}T${hour}:00Z`);
  const name = (at: Date) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, timeZoneName: "longOffset" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")!
      .value.replace("GMT", "");
  // The first reading is off by one or two hours, which matters only around a clock change.
  const first = name(guess);
  return name(new Date(`${date}T${hour}:00${first}`));
}

const lang = (locale: string) => (locale === "en" ? "en-GB" : "fr-FR");

export function formatDay(date: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(lang(locale), { ...options, timeZone: "UTC" });
}

/** "samedi 2 janvier", with the year when it is not the current one. */
export function longDay(date: string, locale: string, today?: string): string {
  const far = today !== undefined && date.slice(0, 4) !== today.slice(0, 4) && date > addDays(today, 180);
  return formatDay(date, locale, { weekday: "long", day: "numeric", month: "long", ...(far && { year: "numeric" }) });
}
