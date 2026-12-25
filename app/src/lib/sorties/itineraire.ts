import { isPublicPlace } from "./apercu";
import type { Formule, SortieLieu } from "./types";

const L = String.raw`(?<![\p{L}\d])`;
const R = String.raw`(?![\p{L}\d])`;
/** From these words on, a line is for whoever stands at the door, not for a map. */
const DOOR = new RegExp(
  [
    `${L}(?:digi)?codes?${R}`,
    `${L}(?:interphone|sonnette|sonnez|sonner|buzzer|intercom|doorbell)${R}`,
    `${L}(?:\\d{1,2}\\s*(?:er|e|è|[èe]me|st|nd|rd|th)?|premier|deuxi[èe]me|troisi[èe]me|dernier|first|second|third|top)\\s+(?:[ée]tage|floor)${R}`,
    `${L}(?:[ée]tage|rez-de-chauss[ée]e|rdc|b[âa]t(?:iment)?|appartement|appt?|flat|apartment)${R}`,
  ].join("|"),
  "iu"
);
const HOST = /^(?:chez|at)\s|['’]s(?:\s+(?:place|home|flat))?$/iu;
const CITY = /lyon|villeurbanne|\b69\d{3}\b/iu;

/**
 * What a map can look for, or null. A line typed by hand loses the door code
 * and the floor, which are nobody else's business; "Chez Inès" alone would
 * lead to a restaurant of that name when the evening is at someone's home.
 */
export function destination(lieu: Pick<SortieLieu, "id" | "slug" | "nom" | "adresse">, formule: Formule | null): string | null {
  if (isPublicPlace(lieu)) return [lieu.nom, lieu.adresse ?? "Lyon"].join(", ");
  const parts = [lieu.nom, lieu.adresse ?? ""]
    .flatMap((line) => line.split(/[,;()\n]/))
    .map((part) => part.slice(0, part.match(DOOR)?.index).trim())
    .filter((part) => /[\p{L}\d]/u.test(part));
  const found = formule ? parts.filter((part) => !HOST.test(part)) : parts;
  if (found.length === 0) return null;
  const text = found.join(", ");
  return CITY.test(text) ? text : `${text}, Lyon`;
}

export const directionsUrl = (where: string): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where)}`;
