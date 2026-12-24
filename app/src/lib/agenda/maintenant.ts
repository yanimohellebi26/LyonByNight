import type { Maintenant } from "./filtres";

const FORMAT = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });

/** Date and clock time in Lyon. */
export function maintenantALyon(instant = new Date()): Maintenant {
  const [date, heure] = FORMAT.format(instant).split(" ");
  return { date, heure };
}
