import type { useTranslations } from "next-intl";
import { formatDistance } from "@/lib/geo/route";
import { euros } from "@/lib/utils/lieu-line";
import type { Place, TimedStop } from "@/lib/visite/types";
import { zoneOf, type ZoneId } from "@/lib/visite/zones";

export type T = ReturnType<typeof useTranslations<"visiter">>;

/** 90 → "1 h 30", 45 → "45 min". */
export function span(minutes: number): string {
  if (minutes < 60) return `${minutes}\u00a0min`;
  const m = minutes % 60;
  return `${Math.floor(minutes / 60)}\u00a0h${m ? `\u00a0${String(m).padStart(2, "0")}` : ""}`;
}

export function dayLabel(date: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { ...options, timeZone: "UTC" });
}

/** What it costs, with the student rate when it differs. */
export function priceText(place: Place, stop: Pick<TimedStop, "meal">, t: T, locale: string): string {
  if (stop.meal || place.roles[0] === "meal") {
    if (place.priceNote && locale === "fr") return place.priceNote;
    if (place.price !== null) return t("price_meal_from", { price: euros(place.price, locale) });
    if (!place.priceRange) return t("price_meal_unknown");
    const [low, high] = place.priceRange;
    return low === high
      ? t("price_meal_one", { price: euros(low, locale) })
      : t("price_meal", { low: euros(low, locale), high: euros(high, locale) });
  }
  if (place.roles[0] === "bar") return "";
  if (place.free) return t("free");
  const { price, studentPrice } = place;
  if (price === null) return studentPrice === null ? t("price_unknown") : t("price_student", { price: euros(studentPrice, locale) });
  if (studentPrice === null || studentPrice === price) return t("price", { price: euros(price, locale) });
  return studentPrice === 0
    ? t("price_student_free", { price: euros(price, locale) })
    : t("price_both", { price: euros(price, locale), student: euros(studentPrice, locale) });
}

/** The one or two neighbourhoods a day spends most of its time in, in the order of the walk. A long stop does not name a day alone. */
export function dayZones(stops: readonly TimedStop[]): ZoneId[] {
  const spent = new Map<ZoneId, number>();
  for (const s of stops) {
    const id = zoneOf(s.place.coordonnees).id;
    spent.set(id, (spent.get(id) ?? 0) + (s.meal || s.place.roles[0] === "bar" ? 20 : Math.min(60, s.place.minutes)));
  }
  const main = [...spent].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => id);
  return [...spent.keys()].filter((id) => main.includes(id));
}

/** Smooth, unless the visitor asked for less movement. */
export const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

export const legText = (stop: TimedStop, t: T, locale: string): string | null => {
  const { leg } = stop;
  if (!leg) return null;
  const distance = formatDistance(leg.meters / 1000, locale);
  if (leg.meters < 40) return t("leg_next_door");
  if (leg.mode === "transit") return t("leg_transit", { time: span(leg.minutes), distance });
  return t(leg.climb ? "leg_climb" : "leg_walk", { time: span(leg.minutes), distance });
};
