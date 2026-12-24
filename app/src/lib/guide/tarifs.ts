import { addDays } from "@/lib/calendar/paris";
import type { HappyHour, Lieu, Tarif } from "@/types/guide";
import { DAY, isOpenAt } from "./hours";

/**
 * Prices of a pint and happy hours, each read on a page that is cited, with its
 * date (data/tarifs-verifies.json, written by hand). What is too old stays on
 * the page of the place, with its date, and leaves the filters.
 */
export const PINTE_MAX = 6;
const MOIS_VALABLES = 24;

const minutes = (hour: string) => Number(hour.slice(0, 2)) * 60 + Number(hour.slice(3));

/** The day a price stops being trusted by the filters, `MOIS_VALABLES` after it was read. */
export function estRecent({ releve_le }: Pick<Tarif, "releve_le">, today: string): boolean {
  return releve_le > addDays(today, -Math.round(MOIS_VALABLES * 30.44));
}


/**
 * The happy hour going on at that minute of the week. None for a bar said to be
 * closed, silent about its hours, or that does not say on which days it holds.
 */
export function happyHourA(lieu: Pick<Lieu, "tarif" | "ouvertures">, minute: number): HappyHour | null {
  if (isOpenAt(lieu.ouvertures, minute) !== true) return null;
  const day = Math.floor(minute / DAY) + 1;
  const m = minute % DAY;
  return (
    lieu.tarif?.happy_hours?.find(
      (h) => h.jours?.includes(day) && m >= minutes(h.de) && m < minutes(h.a),
    ) ?? null
  );
}
