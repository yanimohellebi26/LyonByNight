import type { Lieu } from "@/types/guide";

/** Number and street, without postcode, city or country. */
export function streetOf(adresse: string | null): string | null {
  const street = (adresse ?? "")
    .replace(/,?\s*\(?\b69\d{3}\b.*$/i, "")
    .replace(/,\s*(Lyon|France|Villeurbanne)\b.*$/i, "")
    .trim();
  return !street || /^(lyon|villeurbanne)\b/i.test(street) ? null : street;
}

type Where = Pick<Lieu, "arrondissement" | "commune">;

/** The id under which the filters know Villeurbanne, beside "1er" to "9e". */
export const VILLEURBANNE = "villeurbanne";
/** The district filter: the nine of Lyon, and the town next door. */
export const ZONES = ["1er", "2e", "3e", "4e", "5e", "6e", "7e", "8e", "9e", VILLEURBANNE] as const;

export const zoneOf = (lieu: Where): string | null =>
  lieu.arrondissement ?? (lieu.commune === "Villeurbanne" ? VILLEURBANNE : null);

export const zoneName = (zone: string): string => (zone === VILLEURBANNE ? "Villeurbanne" : `Lyon ${zone}`);

/** "12 rue Mercière, Lyon 2e"; only what is known, so possibly nothing. */
export function placeLine(lieu: Where & Pick<Lieu, "adresse">): string {
  const zone = zoneOf(lieu);
  const city = zone ? zoneName(zone) : lieu.commune;
  return [streetOf(lieu.adresse), city].filter(Boolean).join(", ");
}

/** 6 → "6 €", 7.5 → "7,50 €" ("€7.50" in English). */
export function euros(value: number, locale: string): string {
  const digits = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return locale === "en" ? `€${digits}` : `${digits.replace(".", ",")}\u00a0€`;
}

/** A minute of the day or of the week: 1560 → "2 h", 1440 → "minuit"; "02:00" in English. */
export function clock(minutes: number, locale: string): string {
  const m = minutes % 1440;
  const [h, min] = [Math.floor(m / 60), m % 60];
  const two = (n: number) => String(n).padStart(2, "0");
  if (locale === "en") return `${two(h)}:${two(min)}`;
  if (m === 0) return "minuit";
  return min ? `${h}\u00a0h\u00a0${two(min)}` : `${h}\u00a0h`;
}

/** 45 → "45 min", 90 → "1 h 30", 240 → "4 h". */
export function duration(minutes: number): string {
  const [h, min] = [Math.floor(minutes / 60), minutes % 60];
  if (h === 0) return `${min}\u00a0min`;
  return min ? `${h}\u00a0h\u00a0${String(min).padStart(2, "0")}` : `${h}\u00a0h`;
}

/** 0 = Monday → "lundi", "Monday". */
export const weekday = (day: number, locale: string, style: "long" | "short" = "long"): string =>
  new Intl.DateTimeFormat(locale, { weekday: style, timeZone: "UTC" }).format(Date.UTC(2024, 0, 1 + (day % 7)));

/** Only in these parts of the guide is the evening what matters. */
export const isEvening = (lieu: Pick<Lieu, "univers">) => lieu.univers === "sortir";

/** The day of the most recent source that gives one, YYYY-MM-DD; null when none does. */
/** Year of the last date the record holds, when it is more than two years old: nobody has confirmed the place since. */
export function unconfirmedSince(lieu: Pick<Lieu, "sources" | "guides" | "date_maj" | "horaires_source">, today: string): string | null {
  const dates = [lieu.date_maj, lieu.horaires_source?.date, ...[...lieu.sources, ...lieu.guides].map((s) => s.date)];
  const last = dates.reduce<string | null>((max, d) => (d && (!max || d > max) ? d : max), null);
  // "2024" or "2024-12" may be the last day of that year or month.
  const limit = `${Number(today.slice(0, 4)) - 2}${today.slice(4)}`;
  return last && last < limit.slice(0, last.length) ? last.slice(0, 4) : null;
}

export const latestSource = (lieu: Pick<Lieu, "sources">): string | null =>
  lieu.sources.reduce<string | null>((last, { date }) => (date && (!last || date > last) ? date : last), null);
