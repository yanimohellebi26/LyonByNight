import { jourSemaine } from "@/lib/agenda/filtres";
import type { Soiree } from "./soiree";

/** Read by hand on the pages of TCL, the network of Lyon. To read again when it changes. */
export const TCL = {
  url: "https://www.tcl.fr/se-deplacer/voyager-la-nuit",
  lignes: "https://www.tcl.fr/en/pleine-lune-night-lines",
  lu_le: "2026-12-24",
} as const;

/** Departures of the four Pleine Lune lines from Cordeliers, in minutes of the evening. */
export const DEPARTS = [25 * 60 + 20, 26 * 60 + 30, 27 * 60 + 40, 28 * 60 + 50] as const;

export const LIGNES = [
  "Cité Internationale, Cordeliers, Parilly Université Hippodrome",
  "Cuire, Cordeliers, Musée des Confluences",
  "Stade de Gerland, Cordeliers, Campus Lyon Ouest",
  "Vaulx HDV Campus, Cordeliers",
] as const;

export interface Retour {
  /** Metro until two: Friday and Saturday. False only means that TCL gives no hour for that night. */
  readonly metroTard: boolean;
  /** Departures still to come, empty when the night buses do not run */
  readonly departs: readonly number[];
}

export function retour({ date, minute }: Pick<Soiree, "date" | "minute">): Retour {
  const jour = jourSemaine(date);
  const mois = Number(date.slice(5, 7));
  // Thursday to Saturday nights, from September to June
  const pleineLune = jour >= 4 && jour <= 6 && mois !== 7 && mois !== 8;
  return {
    metroTard: jour === 5 || jour === 6,
    departs: pleineLune ? DEPARTS.filter((d) => d >= minute) : [],
  };
}
