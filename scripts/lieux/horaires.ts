/** Choosing between the hours of several sources, and turning them into an ordinary week. */
import { estFerie } from "../agenda/dates";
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

const SEMAINE = 7 * 1440;
const FIN_DE_NUIT = 5 * 60;
/** Under an hour, two sources say the same: a last order, a door that opens early. */
export const ECART_MIN = 60;

const EVES = /-12-(?:24|31)$/;
/** Days of the week, 0 = Monday, that hold a public holiday or its eve around a reading: many sites show the week as it is, not the usual one. */
export function joursSpeciaux(luLe: string): Set<number> {
  const jour = (i: number) => new Date(Date.parse(luLe) + i * 86_400_000);
  const rang = (d: Date) => (d.getUTCDay() + 6) % 7;
  const dates = Array.from({ length: rang(jour(0)) + 7 }, (_, i) => jour(i - rang(jour(0))));
  return new Set(dates.filter((d) => EVES.test(d.toISOString().slice(0, 10)) || estFerie(d.toISOString().slice(0, 10))).map(rang));
}

/** Longest time in a row, in minutes, when one says open and the other closed, but for some days; null when one of the two cannot be read. */
export function ecart(a: string | null, b: string | null, aujourdhui: string, sauf: ReadonlySet<number> = new Set()): number | null {
  const semaines = [semaine(a, aujourdhui), semaine(b, aujourdhui)];
  if (!semaines[0] || !semaines[1]) return null;
  const [x, y] = semaines.map((plages) => {
    const ouvert = new Uint8Array(SEMAINE);
    for (const [debut, fin] of plages!) for (let m = debut; m < fin; m++) ouvert[((m % SEMAINE) + SEMAINE) % SEMAINE] = 1;
    return ouvert;
  });
  let [plus, suite] = [0, 0];
  // Twice around: a night from Sunday to Monday is one stretch.
  for (let m = 0; m < 2 * SEMAINE && suite < SEMAINE; m++) {
    const jour = Math.floor(((m - FIN_DE_NUIT + SEMAINE) % SEMAINE) / 1440);
    suite = sauf.has(jour) || x[m % SEMAINE] === y[m % SEMAINE] ? 0 : suite + 1;
    plus = Math.max(plus, suite);
  }
  return plus;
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
