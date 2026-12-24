/** Dates of a trip, in Lyon: weekday, public holidays, sunset. Pure functions on "2027-05-14" strings. */

const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T12:00:00Z`);

export const isDate = (s: string | null | undefined): s is string =>
  !!s && /^20\d\d-\d\d-\d\d$/.test(s) && !Number.isNaN(at(s)) && new Date(at(s)).toISOString().slice(0, 10) === s;

export const addDays = (date: string, days: number) => new Date(at(date) + days * DAY).toISOString().slice(0, 10);

/** 0 = Monday. */
export const weekdayOf = (date: string) => (new Date(at(date)).getUTCDay() + 6) % 7;

export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The eleven public holidays of France. */
export function isHoliday(date: string): boolean {
  if (["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"].includes(date.slice(5))) return true;
  const sunday = easter(Number(date.slice(0, 4)));
  return [1, 39, 50].some((n) => addDays(sunday, n) === date);
}

/** Hours between Lyon and UTC that day. */
export function utcOffset(date: string): number {
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" });
  return Number(hour.format(new Date(at(date)))) - 12;
}

/** Sunset in Lyon, in minutes since midnight, to a few minutes. */
export function sunsetOf(date: string): number {
  const rad = Math.PI / 180;
  const day = Math.round((at(date) - Date.parse(`${date.slice(0, 4)}-01-01T12:00:00Z`)) / DAY);
  const g = ((2 * Math.PI) / 365) * day;
  const shift =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const tilt =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const lat = 45.76 * rad;
  const angle = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat) * Math.cos(tilt)) - Math.tan(lat) * Math.tan(tilt)) / rad;
  return Math.round(720 - 4 * (4.835 - angle) - shift + 60 * utcOffset(date));
}
