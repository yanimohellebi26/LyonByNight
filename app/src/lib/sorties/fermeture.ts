import { DAY, isHoliday, isOpenAt, rangesOfDay } from "@/lib/guide/hours";
import type { SortieLieu } from "./types";

export interface Fermeture {
  readonly nom: string;
  readonly date: string;
  /** Null when the place is closed the whole day, else the hour asked for */
  readonly heure: string | null;
}

/** Before six, "01:00" can be the night before or the night after: nothing is said. */
const MORNING = 6 * 60;

/**
 * The places closed on a proposed day, or at the hour chosen, by the hours of
 * the guide. Nothing about a place without hours, nor about public holidays.
 */
export function fermetures(
  lieux: readonly Pick<SortieLieu, "nom" | "ouvertures">[],
  dates: readonly string[],
  heure: string | null,
): Fermeture[] {
  return lieux.flatMap(({ nom, ouvertures }) => {
    if (!ouvertures?.length) return [];
    return dates.flatMap((date): Fermeture[] => {
      if (isHoliday(date)) return [];
      const day = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
      if (rangesOfDay(ouvertures, day).length === 0) return [{ nom, date, heure: null }];
      if (!heure) return [];
      const [h, m] = heure.split(":").map(Number);
      const minute = h * 60 + m;
      return minute < MORNING || isOpenAt(ouvertures, day * DAY + minute) ? [] : [{ nom, date, heure }];
    });
  });
}
