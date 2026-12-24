/** Choosing between the hours of several sources, and turning them into an ordinary week. */
import { plages, semaineOrdinaire } from "../guide/ouvertures.mjs";
import type { Horaires } from "./types";

const JOURS_FR: Record<string, string> = { Lu: "Mo", Ma: "Tu", Me: "We", Je: "Th", Ve: "Fr", Di: "Su" };

/** Spellings seen in open data that say something clear but that the parser refuses. */
export function normaliserOsm(texte: string | null | undefined): string | null {
  const t = texte?.trim();
  if (!t) return null;
  // French day codes: "Sa" is the same in both, "Lu" and "Di" are not.
  const francais = /\b(Lu|Me|Je|Ve|Di)\b/.test(t);
  return (francais ? t.replace(/\b(Lu|Ma|Me|Je|Ve|Di)\b/g, (j) => JOURS_FR[j]) : t)
    .replace(/^24\/7 open$|^24\/24 7\/7$|^7\/7 24\/24$/, "24/7")
    .replace(/-24:(?!00)(\d\d)/g, "-00:$1")
    .replace(/\bOff\b/g, "off");
}

/** "Sa[2]" is one Saturday a month: it has no place in an ordinary week. */
const sansMensuel = (osm: string) =>
  osm
    .split(";")
    .filter((r) => !/\b(?:Mo|Tu|We|Th|Fr|Sa|Su)\[/.test(r))
    .join(";");

export function semaine(osm: string | null | undefined, aujourdhui: string): number[][] | null {
  return osm ? plages(sansMensuel(osm), semaineOrdinaire(aujourdhui)) : null;
}

/** Readable at some point of the year, even when the place is closed for the season today. */
export function lisible(osm: string, aujourdhui: string): boolean {
  const annee = Number(aujourdhui.slice(0, 4));
  return (
    semaine(osm, aujourdhui) !== null ||
    [`${annee + 1}-02-01`, `${annee + 1}-04-05`, `${annee + 1}-06-14`, `${annee + 1}-08-02`, `${annee + 1}-10-04`].some((d) => semaine(osm, d) !== null)
  );
}

export interface Choix {
  readonly horaires: Horaires;
  /** The sources disagree and no date tells which is right. */
  readonly aVerifier: boolean;
}

const pareil = (a: string, b: string, aujourdhui: string) => {
  const [x, y] = [semaine(a, aujourdhui), semaine(b, aujourdhui)];
  if (!x || !y) return a === b;
  return JSON.stringify(x) === JSON.stringify(y);
};

/**
 * Candidates in order of preference. When two disagree, the most recent date
 * wins. A source without a date loses to one dated after its last edit;
 * otherwise nothing decides, the preferred one stays and is flagged.
 */
export function choisir(candidats: readonly Horaires[], aujourdhui: string): Choix | null {
  const lus = candidats.filter((c) => lisible(c.osm, aujourdhui));
  if (!lus.length) return null;
  let retenu = lus[0];
  let aVerifier = false;
  for (const autre of lus.slice(1)) {
    if (pareil(retenu.osm, autre.osm, aujourdhui)) continue;
    const [d1, d2] = [retenu.du, autre.du];
    if (d1 && d2) {
      if (d2 > d1) [retenu, aVerifier] = [autre, false];
      else if (d1 === d2) aVerifier = true;
    } else if (d2 && retenu.modifie && retenu.modifie < d2) [retenu, aVerifier] = [autre, false];
    else if (d1 && autre.modifie && autre.modifie <= d1) continue;
    else aVerifier = true;
  }
  return { horaires: retenu, aVerifier };
}
