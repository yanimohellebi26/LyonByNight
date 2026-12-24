import { addDays, daysBetween, parseFrDate, parseTime } from "../dates";
import { propre, simple } from "../texte";
import type { SeanceEvenement } from "../types";

/**
 * Opening times as the tourist board's database (Apidae) words them:
 *   "Du 21/01 au 30/01/2027 le mardi et jeudi de 19h30 à 20h30. Le samedi de 17h à 18h."
 *   "Jeudi 21 janvier 2027, de 20h à 21h40. Samedi 23 janvier 2027, de 18h à 19h40."
 * The wording is generated, so it can be read strictly: a sentence that does not
 * fit gives null, and the event keeps its period rather than wrong dates.
 */

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const JOUR = `(?:${JOURS.join("|")})`;
const MOIS = "(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)";
const HEURE = String.raw`\d{1,2}[h:]\d{0,2}`;

const UN_JOUR = new RegExp(String.raw`^(?:le )?${JOUR} (\d{1,2}(?:er)? ${MOIS} \d{4})`);
const PERIODE = new RegExp(
  String.raw`^du (?:${JOUR} )?(\d{1,2}(?:er)?)(?: (${MOIS}))?(?: (\d{4}))? au (?:${JOUR} )?(\d{1,2}(?:er)? (${MOIS}) (\d{4}))`
);
const PERIODE_CHIFFREE = /^du (\d{2}\/\d{2})(?:\/(\d{4}))? au (\d{2}\/\d{2})\/(\d{4})/;
const JOURS_CITES = new RegExp(String.raw`^(?:le|les) (${JOUR}s?(?:(?:, | et (?:le )?)${JOUR}s?)*)(?: et les week-ends)?`);
const JOURS_SUIVIS = new RegExp(String.raw`^du (${JOUR}) au (${JOUR})`);
const CRENEAU = new RegExp(String.raw`^(?:de (${HEURE}) a (${HEURE})|a partir de (${HEURE})|a (${HEURE}))`);

/** So long, these are opening hours of an exhibition or a market, not a session. */
const SEANCE_MAX_MIN = 5 * 60;
const SEANCES_MAX = 60;
/** "Every day" for weeks is how a season is entered; the real days are elsewhere. */
const TOUS_LES_JOURS_MAX = 10;
/** Sentences that change nothing to the dates. */
const REMARQUE = /^(?:ouverture des portes|sans entracte|duree|commandes de)[^.]*(?:\.|$)/;

interface Creneau {
  readonly debut: string;
  readonly fin?: string;
}

const minutes = (heure: string) => Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3));

export function lireOuvertures(texte: string): SeanceEvenement[] | null {
  let reste = simple(propre(texte)).replace(/\bhoraires de representation\b/g, "").replace(/\s+/g, " ").trim();
  const seances: SeanceEvenement[] = [];
  let bloc: { du: string; au: string } | null = null;
  /** Dates of the block that a clause has already filled */
  let remplies = new Set<string>();

  const manger = (motif: RegExp): RegExpMatchArray | null => {
    const trouve = reste.match(motif);
    if (trouve) reste = reste.slice(trouve[0].length).replace(/^[\s,]+/, "");
    return trouve;
  };
  /** A block without any clause: the days are known, not the times. */
  const fermer = () => {
    if (!bloc || remplies.size > 0) return;
    for (let d = bloc.du; d <= bloc.au; d = addDays(d, 1)) seances.push({ date: d, heure_debut: "" });
  };

  while (reste) {
    if (manger(/^\.\s*/) || manger(REMARQUE)) continue;

    const jour = manger(UN_JOUR);
    const mots = jour ? null : manger(PERIODE);
    const chiffres = jour || mots ? null : manger(PERIODE_CHIFFREE);
    if (jour || mots || chiffres) {
      fermer();
      remplies = new Set();
      let du: string | null, au: string | null;
      if (jour) du = au = parseFrDate(jour[1]);
      else if (mots) {
        au = parseFrDate(mots[4]);
        du = parseFrDate(`${mots[1]} ${mots[2] ?? mots[5]} ${mots[3] ?? mots[6]}`);
      } else {
        au = parseFrDate(`${chiffres![3]}/${chiffres![4]}`);
        du = parseFrDate(`${chiffres![1]}/${chiffres![2] ?? chiffres![4]}`);
      }
      if (!du || !au || du > au || daysBetween(du, au) > 200) return null;
      bloc = { du, au };
      continue;
    }

    // A clause: some days of the block, then the times.
    if (!bloc) return null;
    let retenus: Set<number> | null = null;
    const suivis = manger(JOURS_SUIVIS);
    const cites = suivis ? null : manger(JOURS_CITES);
    if (suivis) {
      const [a, b] = [JOURS.indexOf(suivis[1]), JOURS.indexOf(suivis[2])];
      retenus = new Set(Array.from({ length: ((b - a + 7) % 7) + 1 }, (_, i) => (a + i) % 7));
    } else if (cites) {
      retenus = new Set(JOURS.flatMap((nom, i) => (new RegExp(`\\b${nom}s?\\b`).test(cites[1]) ? [i] : [])));
      if (/week-ends/.test(cites[0])) [0, 6].forEach((i) => retenus!.add(i));
    } else if (manger(/^tous les jours/)) {
      if (daysBetween(bloc.du, bloc.au) > TOUS_LES_JOURS_MAX) return null;
    } else if (remplies.size > 0) {
      return null;
    }

    const creneaux: Creneau[] = [];
    for (let c = manger(CRENEAU); c; c = manger(CRENEAU)) {
      const debut = parseTime(c[1] ?? c[3] ?? c[4]);
      const fin = c[2] ? parseTime(c[2]) : null;
      if (!debut || (c[2] && !fin)) return null;
      // "From 18:00 to 10:15" is a slip of the pen: an evening ends before six.
      creneaux.push({ debut, ...(fin && (fin > debut || fin < "06:00") && { fin }) });
      manger(/^et (?=de |a )/);
    }
    // Days without a time introduce the clauses that follow; after them, they contradict what was read.
    if (creneaux.length === 0 && ((!suivis && !cites) || remplies.size > 0)) return null;

    const exclus = manger(/^\.?\s*sauf (?:le |les )?(\d{2}\/\d{2}\/\d{4}(?:(?:, | et )\d{2}\/\d{2}\/\d{4})*)/);
    const sans = new Set((exclus?.[1].match(/\d{2}\/\d{2}\/\d{4}/g) ?? []).map((d) => parseFrDate(d)));
    if (reste && !reste.startsWith(".")) return null;

    for (let d = bloc.du; d <= bloc.au; d = addDays(d, 1)) {
      if (sans.has(d) || (retenus && !retenus.has(new Date(`${d}T12:00:00Z`).getUTCDay()))) continue;
      remplies.add(d);
      for (const { debut, fin } of creneaux) seances.push({ date: d, heure_debut: debut, ...(fin && { heure_fin: fin }) });
      if (creneaux.length === 0) seances.push({ date: d, heure_debut: "" });
    }
    if (remplies.size === 0) return null;
  }
  fermer();

  const datees = new Set(seances.filter((s) => s.heure_debut).map((s) => s.date));
  const utiles = seances.filter((s) => s.heure_debut || !datees.has(s.date));

  const longue = (s: SeanceEvenement) =>
    s.heure_fin !== undefined && s.heure_fin > s.heure_debut && minutes(s.heure_fin) - minutes(s.heure_debut) > SEANCE_MAX_MIN;
  const jours = new Set(utiles.map((s) => s.date)).size;
  if (utiles.length === 0 || utiles.length > SEANCES_MAX) return null;
  if (jours > 1 && (utiles.some(longue) || utiles.every((s) => !s.heure_debut))) return null;
  return utiles;
}
