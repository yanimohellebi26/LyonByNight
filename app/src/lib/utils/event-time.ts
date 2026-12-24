import type { Evenement } from "@/types";

/** By date, then start time; events without a known time close their day */
export function compareEvents(
  a: Pick<Evenement, "date" | "heure_debut">,
  b: Pick<Evenement, "date" | "heure_debut">
): number {
  return (
    a.date.localeCompare(b.date) ||
    (a.heure_debut || "99:99").localeCompare(b.heure_debut || "99:99")
  );
}

/** "20:30" → "20 h 30" in French, unchanged in English */
export function formatHour(time: string, locale: string): string {
  if (locale === "en") return time;
  const [h, m] = time.split(":");
  return m && m !== "00" ? `${Number(h)}\u00a0h\u00a0${m}` : `${Number(h)}\u00a0h`;
}

export interface AgendaDay<T> {
  readonly date: string;
  /** One slot per start time, in order; `hour` is null for the events that give none, listed last. */
  readonly slots: readonly { readonly hour: string | null; readonly events: readonly T[] }[];
}

/** Events as an agenda: days in order, then start times in order. */
export function toAgenda<T extends Pick<Evenement, "date" | "heure_debut">>(events: readonly T[]): AgendaDay<T>[] {
  const days = new Map<string, Map<string | null, T[]>>();
  for (const event of [...events].sort(compareEvents)) {
    const slots = days.get(event.date) ?? new Map<string | null, T[]>();
    const hour = event.heure_debut || null;
    slots.set(hour, [...(slots.get(hour) ?? []), event]);
    days.set(event.date, slots);
  }
  return [...days].map(([date, slots]) => ({
    date,
    slots: [...slots].map(([hour, list]) => ({ hour, events: list })),
  }));
}

/** The descriptions of the agenda often start without a capital. */
export const sentences = (text: string) =>
  text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");

/** "Gratuit", "Prix libre" and "7 à 30 €", the forms the collector writes, in the language of the page. */
export function eventPrice(price: string | undefined, locale: string): string | undefined {
  if (!price || locale !== "en") return price;
  if (price === "Gratuit") return "Free";
  if (price === "Prix libre") return "Pay what you want";
  const euros = (n: string) => `€${n.replace(",", ".")}`;
  return price
    .replace(/^([\d,]+) à ([\d,]+) €$/, (_, min: string, max: string) => `${euros(min)} to ${euros(max)}`)
    .replace(/^([\d,]+) €$/, (_, n: string) => euros(n));
}
