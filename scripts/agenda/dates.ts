/**
 * Reading of dates and times. One rule everywhere: what the source does not say
 * stays empty. No default date, no default start time.
 */

const MONTHS: Record<string, string> = {
  janvier: "01", février: "02", fevrier: "02", mars: "03", avril: "04", mai: "05", juin: "06",
  juillet: "07", août: "08", aout: "08", septembre: "09", octobre: "10", novembre: "11", décembre: "12", decembre: "12",
  jan: "01", janv: "01", fév: "02", fev: "02", févr: "02", mar: "03", avr: "04", jun: "06", jui: "07", juil: "07",
  jul: "07", aoû: "08", aou: "08", sep: "09", sept: "09", oct: "10", nov: "11", déc: "12", dec: "12",
};

function isoDate(year: string, month: string, day: string): string | null {
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // Rejects 31 February and the like, which Date would roll over.
  return !isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

/** First date written in a French text, or null. Without a year, the current one is meant. */
export function parseFrDate(text: string): string | null {
  const slash = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slash) return isoDate(slash[3], slash[2], slash[1]);

  for (const m of text.matchAll(/(\d{1,2})(?:er)?\s+([a-zéûô]+)\.?(?:\s+(\d{4}))?/gi)) {
    const month = MONTHS[m[2].toLowerCase()];
    if (month) return isoDate(m[3] ?? String(new Date().getFullYear()), month, m[1]);
  }

  const iso = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  return iso ? isoDate(iso[1], iso[2], iso[3]) : null;
}

/** Both ends of "Du 22 au 31 décembre 2026" or "Du 22/12/2026 au 31/12/2026"; a single date is both. */
export function parseFrPeriod(text: string): { du: string; au: string } | null {
  const numeric = text.match(/du\s+(\d{1,2}\/\d{1,2}\/\d{4})\s+au\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
  const range = text.match(
    /du\s+(\d{1,2}(?:er)?)(\s+[a-zéûô]+)?\.?(\s+\d{4})?\s+au\s+(\d{1,2}(?:er)?)(\s+[a-zéûô]+)\.?(\s+\d{4})?/i
  );
  let du: string | null;
  let au: string | null;
  if (numeric) {
    [du, au] = [parseFrDate(numeric[1]), parseFrDate(numeric[2])];
  } else if (range) {
    const [, day, month, year, endDay, endMonth, endYear = ""] = range;
    au = parseFrDate(`${endDay}${endMonth}${endYear}`);
    du = parseFrDate(`${day}${month ?? endMonth}${year ?? endYear}`);
  } else {
    du = au = parseFrDate(text);
  }
  return du && au && du <= au ? { du, au } : null;
}

/** Start time written as "20h", "20h30" or "20:30"; null when there is none. */
export function parseTime(text: string): string | null {
  // "Durée : 1h30" is a length, not a start time.
  const rest = text.replace(/dur[ée]e\s*(?:de|:)?\s*\d{1,2}\s?h\s?\d{0,2}/gi, " ");
  for (const m of rest.matchAll(/(?<!\d)(\d{1,2})\s?(?:h|:)\s?(\d{2})?(?![\d\p{L}])/giu)) {
    const [whole, hour, minute] = m;
    if (whole.includes(":") && !minute) continue;
    if (Number(hour) < 24 && Number(minute ?? 0) < 60) return `${hour.padStart(2, "0")}:${minute ?? "00"}`;
  }
  return null;
}

/** Date and time in Lyon, whatever the time zone of the machine that scrapes */
export function lyonDateTime(date: Date): { date: string; time: string } {
  const text = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
  return { date: text.slice(0, 10), time: text.slice(11, 16) };
}

/** Date and time of a schema.org startDate; the time is "" when only a day is given. */
export function parseSchemaDate(value: unknown): { date: string; time: string } | null {
  if (typeof value !== "string") return null;
  const m = value.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/);
  if (!m) return null;
  if (!m[2]) return { date: m[1], time: "" };
  if (!m[3]) return { date: m[1], time: m[2] }; // already local
  const date = new Date(value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return isNaN(date.getTime()) ? null : lyonDateTime(date);
}

export const DAY_MS = 86_400_000;
export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string): number => (Date.parse(to) - Date.parse(from)) / DAY_MS;

/** Public holidays of France: eleven a year, three of them set by Easter. */
export function estFerie(date: string): boolean {
  if (/-(01-01|05-01|05-08|07-14|08-15|11-01|11-11|12-25)$/.test(date)) return true;
  // Anonymous Gregorian algorithm.
  const an = Number(date.slice(0, 4));
  const [a, b, c] = [an % 19, Math.floor(an / 100), an % 100];
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  const paques = `${an}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
  return [1, 39, 50].some((jours) => addDays(paques, jours) === date);
}

/** A wall-clock time in some time zone, told in Lyon time. */
export function zonedToLyon(local: string, zone: string): { date: string; time: string } {
  const asUtc = Date.parse(`${local}Z`);
  const shown = (instant: number) =>
    Date.parse(
      `${new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short", timeStyle: "medium" }).format(instant).replace(" ", "T")}Z`
    );
  // Twice: the first guess may fall on the other side of a clock change.
  let instant = asUtc - (shown(asUtc) - asUtc);
  instant = asUtc - (shown(instant) - instant);
  return lyonDateTime(new Date(instant));
}
