import { pourEnfants, seancesDe } from "@/lib/agenda/filtres";
import { addDays } from "@/lib/calendar/paris";
import { DAY } from "@/lib/guide/hours";
import { compareEvents } from "@/lib/utils/event-time";
import type { Evenement, SeanceEvenement } from "@/types";
import { DEBUT, FIN, type Soiree } from "./soiree";

/** One can still walk in so long after the start. */
const RETARD = 30;
/** An evening out can be joined while it has this long left. */
const RESTE = 60;

const minutes = (heure: string) => Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3, 5));

function aVoir(s: SeanceEvenement, e: Evenement, { date, minute }: Soiree): boolean {
  const jour = s.date === date ? 0 : s.date === addDays(date, 1) ? DAY : null;
  if (jour === null) return false;
  // No hour given: only for the day itself, and the page says the hour is missing.
  if (!s.heure_debut) return jour === 0 && minute < DAY;
  const debut = jour + minutes(s.heure_debut);
  if (debut < DEBUT || debut >= FIN) return false;
  if (minute <= debut + RETARD) return true;
  if (!s.heure_fin || !e.categories?.includes("soiree")) return false;
  const fin = jour + minutes(s.heure_fin);
  return (fin > debut ? fin : fin + DAY) - minute >= RESTE;
}

/** The events of the evening one can still go to, by hour; past midnight, those of the small hours too. */
export function evenementsDuSoir(evenements: readonly Evenement[], soiree: Soiree): readonly Evenement[] {
  return evenements
    .flatMap((e): Evenement[] => {
      // A market or an exhibition that lasts for weeks does not say it is open tonight.
      if ((e.du && e.au) || pourEnfants(e)) return [];
      const s = seancesDe(e).find((x) => aVoir(x, e, soiree));
      return s ? [{ ...e, date: s.date, heure_debut: s.heure_debut, heure_fin: s.heure_fin }] : [];
    })
    .sort(compareEvents);
}
