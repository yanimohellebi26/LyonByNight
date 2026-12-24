import { maintenantALyon } from "@/lib/agenda/maintenant";
import { jourSemaine } from "@/lib/agenda/filtres";
import { addDays } from "@/lib/calendar/paris";
import { DAY, WEEK, isHoliday } from "@/lib/guide/hours";
import type { Ouverture } from "@/types/guide";

/**
 * An evening belongs to the day it starts and lasts until five in the morning.
 * Its hours are counted on the clocks of Lyon, from the midnight that opens its
 * day: 21:00 is 1260, two in the morning 1560, whatever a clock change does.
 */
export const FIN = DAY + 5 * 60;
/** The programme of an evening starts here. */
export const DEBUT = 17 * 60;
/** Before the evening, places are judged by who will be open at that hour. */
const RENDEZ_VOUS = 19 * 60;
/** Where a night can end: still open at two. */
const TARD = DAY + 2 * 60;
/** Too little time left to be worth the trip. */
const RESTE_MIN = 45;
/** What opens later must stay open this long before five. */
const DUREE_MIN = 60;

export interface Soiree {
  /** The day the evening starts, YYYY-MM-DD */
  readonly date: string;
  /** Minutes since the midnight that opens this day */
  readonly minute: number;
  readonly phase: "avant" | "soir" | "nuit";
}

export function soireeDe(instant: Date = new Date()): Soiree {
  const { date, heure } = maintenantALyon(instant);
  const minute = Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3, 5));
  if (minute < FIN - DAY) return { date: addDays(date, -1), minute: minute + DAY, phase: "nuit" };
  return { date, minute, phase: minute < DEBUT ? "avant" : "soir" };
}

/** Public holidays, 24 and 31 December: the hours of an ordinary week do not hold that night. */
export const soireeDouteuse = (date: string): boolean => isHoliday(date) || /-12-(24|31)$/.test(date);

/** Opening ranges on the scale of the evening, those that touch made one. */
export function plages(ouvertures: readonly Ouverture[], date: string): readonly Ouverture[] {
  const base = (jourSemaine(date) - 1) * DAY;
  const toutes = ouvertures
    .flatMap(([a, b]) => [-WEEK, 0, WEEK].map((s) => [a + s - base, b + s - base] as const))
    .filter(([a, b]) => b > 0 && a < 2 * DAY)
    .sort((x, y) => x[0] - y[0]);
  return toutes.reduce<Ouverture[]>((faites, [a, b]) => {
    const derniere = faites.at(-1);
    if (derniere && a <= derniere[1]) faites[faites.length - 1] = [derniere[0], Math.max(derniere[1], b)];
    else faites.push([a, b]);
    return faites;
  }, []);
}

export interface Classement<T> {
  /** Open now, or at seven when the evening has not started */
  readonly ouverts: readonly T[];
  readonly plusTard: readonly T[];
  /** Still open at two; empty once it is past two, as `ouverts` says it then */
  readonly nuit: readonly T[];
}

/**
 * Who is open tonight, by the hours known. A place without hours is in no list;
 * nor is one said to be open day and night, which are those of a hotel desk.
 */
export function classer<T extends { readonly ouvertures: readonly Ouverture[] | null }>(
  lieux: readonly T[],
  { date, minute, phase }: Soiree,
): Classement<T> {
  const repere = phase === "avant" ? RENDEZ_VOUS : minute;
  const ouverts: T[] = [];
  const plusTard: T[] = [];
  const nuit: T[] = [];
  for (const lieu of lieux) {
    if (!lieu.ouvertures || lieu.ouvertures.some(([a, b]) => b - a >= WEEK)) continue;
    const heures = plages(lieu.ouvertures, date);
    const ouvertA = (m: number) => heures.some(([a, b]) => a <= m && b - m >= Math.min(RESTE_MIN, FIN - m));
    if (ouvertA(repere)) ouverts.push(lieu);
    else if (heures.some(([a, b]) => a > repere && Math.min(b, FIN) - a >= DUREE_MIN)) plusTard.push(lieu);
    if (repere < TARD && ouvertA(TARD)) nuit.push(lieu);
  }
  return { ouverts, plusTard, nuit };
}

/** A number from 0 to 1, always the same for a same text (FNV-1a, then mixed). */
function tirage(texte: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/**
 * The choice of the day: another one each evening, the same all evening long.
 * A place that closes gives its seat to the next, the others do not move.
 */
export function choisir<T extends { readonly id: string }>(
  lieux: readonly T[],
  date: string,
  nombre: number,
  poids: (lieu: T) => number = () => 1,
): readonly T[] {
  return lieux
    .map((lieu) => ({ lieu, rang: tirage(`${date} ${lieu.id}`) ** (1 / poids(lieu)) }))
    .sort((a, b) => b.rang - a.rang || a.lieu.id.localeCompare(b.lieu.id))
    .slice(0, nombre)
    .map(({ lieu }) => lieu);
}
