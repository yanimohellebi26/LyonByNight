/**
 * Opening hours written in French, turned into the syntax of OpenStreetMap:
 *   "Du mardi au samedi de 9h à 12h et de 14h à 18h. Fermé le lundi." → "Tu-Sa 09:00-12:00,14:00-18:00"
 *
 * All or nothing. A sentence that speaks of days, times or closures and is not
 * understood to the last word makes the whole text unreadable: null, never a guess.
 */
import { simple } from "../agenda/texte";

const JOURS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
const NOMS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const MOIS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NOMS_MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

const J = `(?:${NOMS.join("|")})`;
const M = `(?:${NOMS_MOIS.join("|")})`;
const FERIE = `(?:lundi de paques|lundi de pentecote|jeudi de l'ascension|ascension|paques|pentecote|noel|jours? feries?|jour de l'an|(?:1er|\\d{1,2})(?: ?(?:et|,) ?(?:1er|\\d{1,2}))* ${M}(?: \\d{4})?(?: inclus)?)`;

type Plage = readonly [debut: number, fin: number];
type Semaine = Map<number, Plage[]>;

const deuxChiffres = (n: number) => String(n).padStart(2, "0");
const heure = (m: number) => `${deuxChiffres(Math.floor(m / 60))}:${deuxChiffres(m % 60)}`;

function normaliser(texte: string): string {
  return (
    ` ${simple(texte)} `
      .replace(/[\u00a0\u202f\t]/g, " ")
      .replace(/[–—−]/g, "-")
      .replace(/(\d ?h?(?:\d\d)?) ?• ?(?=\d)/gi, "$1 et ")
      .replace(/[•*]/g, "\n")
      .replace(/\b(lun|mar|mer|jeu|ven|sam|dim)\b\.?(?=[ :,/-]|\d)/g, (_, j: string) => NOMS.find((n) => n.startsWith(j))!)
      .replace(new RegExp(`\\b(${J})s\\b`, "g"), "$1")
      .replace(new RegExp(`(${J})(de|a|et|au)\\b`, "g"), "$1 $2")
      .replace(/\b(janv|fevr|avr|juil|sept|oct|nov|dec)\b\.?/g, (_, m: string) => NOMS_MOIS.find((n) => n.startsWith(m))!)
      .replace(/\b7 ?j(?:ours)? ?(?:\/|sur) ?7(?: ?j(?:ours)?)?\b/g, "tous les jours")
      .replace(/\b24 ?h?(?:eures)? ?(?:\/|sur) ?24 ?(?:h(?:eures)?)?(?![\d])/g, "de 0h a 24h")
      .replace(/\bminuit\b/g, "0h")
      .replace(/\bmidi(?= ?(?:a|-|et de) ?\d)/g, "12h")
      .replace(/(\d{1,2}) ?(?:h|:|heures?\b) ?(\d{2})?(?!\d)(?:min(?:utes)?)?/g, (_, h: string, m?: string) => `${h}h${m ?? "00"} `)
      .replace(/(l'ete)\.\)/g, "$1)")
      .replace(/[ ]+/g, " ")
  );
}

/** Sentences; a full stop inside a number or a date does not end one. */
const phrases = (texte: string) =>
  texte
    .split(/[\n;!]+|\.(?= |$|[a-z])/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);

/** Words that change nothing to the days and times around them. */
const REMPLISSAGE =
  /\b(?:toute l'annee|ouvert(?:e|s|es)?(?: au public)?|ouverture(?:s)?|horaires?(?: d'ouverture)?|sans interruption|non[- ]stop|en continu|inclus|environ|nos)\b/g;

/** Holidays named one by one: an ordinary week leaves them out. */
const EXCEPTIONS = [
  new RegExp(`^(?:fermetures? exceptionnelles?|ferme(?:e|s|es)?(?: exceptionnellement)?)(?: les?| la| a| pour| :)* ${FERIE}(?:(?: ?, ?| et )(?:les? )?${FERIE})*(?: et jours feries)?$`),
  new RegExp(`^sauf(?: les?)? ${FERIE}(?:(?: ?, ?| et )(?:les? )?${FERIE})*$`),
  /^(?:ouvert )?tous les jours (?:durant|pendant) les vacances(?: scolaires)?$/,
  /^ouvertures? exceptionnelles? .*\b20\d\d\b.*$/,
  // What happens on public holidays is not part of an ordinary week.
  /^(?:ouvertures? exceptionnelles? |ouvert(?:e|s)? )?(?:les )?jours feries\b[^,]*$/,
  // Something else than the doors: a meal, a discount, a show, a last order.
  /^(?:happy ?hours?|brunch|petits?[- ]dejeuners?|dernieres? (?:prises? de commandes?|commandes?|entrees?|admissions?)|service restauration|spectacles?|concerts?|soirees annexes|traiteur|en livraison|livraisons?|accueil telephonique|ouverture des portes)\b/,
];

/** What a sentence must not contain to be put aside unread. */
const PARLE_HORAIRES = new RegExp(
  `\\d ?h|\\d{1,2}/\\d{1,2}|\\b(?:${J}|${M}|ferme|fermes|fermee|fermeture|ouvert|ouverte|ouverture|vacances|ete|hiver|printemps|automne|saison|week-?ends?|midi|soir|matin|semaine|jours?|reservation|rendez-vous|rdv|rv|visite|visites|visiter|travaux|provisoire|temporaire)\\b`
);

function lireJours(texte: string): number[] | null {
  const t = texte
    .replace(/\b(?:le|les|du|de|au|a) (?=week)/g, "")
    .replace(/week-?ends?/g, "samedi et dimanche")
    .trim();
  if (/^(?:tous les jours|du lundi au dimanche)$/.test(t)) return [0, 1, 2, 3, 4, 5, 6];
  const jours = new Set<number>();
  let reste = t;
  const suite = new RegExp(`^(?:(?:,|et|&|/| )\\s*)*(?:(?:du|de|le|les|tous les) )?(${J})(?:\\s*(?:au|a|-)\\s*(?:le )?(${J}))?`);
  while (reste) {
    const m = reste.match(suite);
    if (!m) return null;
    const [a, b] = [NOMS.indexOf(m[1]), m[2] ? NOMS.indexOf(m[2]) : NOMS.indexOf(m[1])];
    for (let i = a; ; i = (i + 1) % 7) {
      jours.add(i);
      if (i === b) break;
    }
    reste = reste.slice(m[0].length).trim();
  }
  return jours.size ? [...jours].sort() : null;
}

const H = "(\\d{1,2})h(\\d{2})";
const PLAGE = new RegExp(`^(?:(?:,|et|puis|/|&|-) ?)?(?:de |entre )?${H} ?(?:a|-|et|jusqu'a) ?${H} ?`);

function lireHeures(texte: string): Plage[] | null {
  const plages: Plage[] = [];
  let reste = texte.trim();
  while (reste) {
    const m = reste.match(PLAGE);
    if (!m) return null;
    const [h1, m1, h2, m2] = m.slice(1).map(Number);
    if (h1 > 24 || h2 > 24 || m1 > 59 || m2 > 59) return null;
    const debut = (h1 % 24) * 60 + m1;
    let fin = h2 * 60 + m2;
    if (fin <= debut) fin += 1440;
    // 23:59 is how some forms write midnight.
    if (fin % 1440 === 1439) fin++;
    if (fin - debut > 1440) return null;
    plages.push([debut, fin]);
    reste = reste.slice(m[0].length).trim();
  }
  plages.sort((a, b) => a[0] - b[0]);
  if (plages.some((p, i) => i > 0 && p[0] < plages[i - 1][1])) return null;
  return plages.length ? plages : null;
}

const MOTIF_JOURS = `(?:tous les jours|(?:(?:du|de|le|les|tous les) )*(?:${J}|week-?ends?)(?:(?: ?, ?| ?et ?| ?& ?| ?/ ?| ?au ?| ?a ?| ?- ?|,? ?(?:et )?(?:du|le|les) )(?:(?:le|les|du|tous les) )?(?:${J}|week-?ends?))*)`;
const MOTIF_HEURES = `(?:(?:(?:,|et|puis|/|&|-) ?)?(?:de |entre )?\\d{1,2}h\\d{2} ?(?:a|-|et|jusqu'a) ?\\d{1,2}h\\d{2} ?)+`;
const GROUPE = new RegExp(`^[ ,:-]*(?:et )?(${MOTIF_JOURS})[ ,:-]*(${MOTIF_HEURES}|ferme\\b)`);

/** "le mardi de 9h à 12h et le jeudi de 14h à 18h": days then times, as many times as written. */
function lireGroupes(phrase: string): [number[], Plage[]][] | null {
  const groupes: [number[], Plage[]][] = [];
  let reste = phrase;
  while (reste.replace(/[ ,:-]/g, "")) {
    const m = reste.match(GROUPE);
    if (!m) return null;
    const jours = lireJours(m[1].trim());
    const heures = m[2] === "ferme" ? [] : lireHeures(m[2]);
    if (!jours || !heures) return null;
    groupes.push([jours, heures]);
    reste = reste.slice(m[0].length);
  }
  return groupes.length ? groupes : null;
}

const DATE = "(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?";
const PERIODE = new RegExp(`^(?:du )${DATE} au ${DATE}[ ,:]*`);
const PERIODE_MOTS = new RegExp(`^du (1er|\\d{1,2}) (${M}) au (1er|\\d{1,2}) (${M})(?=$|[ ,:]+)(?! \\d{4})[ ,:]*`);
const FERMETURE_LONGUE = new RegExp(`^(?:ferme(?:e|s|es)?|fermeture)(?: annuelle| estivale)?(?: annuellement)? du (?:${J} )?(1er|\\d{1,2})(?: (${M}))?(?: (\\d{4}))? au (?:${J} )?(1er|\\d{1,2}) (${M})(?: (\\d{4}))?(?: inclus)?$`);
const FERMETURE_CHIFFRES = new RegExp(`^(?:ferme(?:e|s|es)?|fermeture)(?: annuelle| estivale)?(?: annuellement)? du ${DATE} au ${DATE}(?: inclus)?$`);
const FERMETURE_MOIS = new RegExp(`^ferme(?:e|s|es)? (?:en|au mois (?:de |d')|tout le mois (?:de |d'))(${M})$`);
const jourMois = (j: number, m: number, a?: string) => `${a ? `${a} ` : ""}${MOIS[m - 1]} ${deuxChiffres(j)}`;

/** Groups of days with the same times, "Mo-Fr 09:00-18:00; Sa 10:00-12:00". */
export function ecrireSemaine(semaine: ReadonlyMap<number, readonly Plage[]>, periode = ""): string {
  const parHeures = new Map<string, number[]>();
  for (let j = 0; j < 7; j++) {
    const plages = semaine.get(j);
    if (!plages?.length) continue;
    const cle = plages.map(([a, b]) => `${heure(a)}-${b === 1440 ? "24:00" : heure(b % 1440)}`).join(",");
    parHeures.set(cle, [...(parHeures.get(cle) ?? []), j]);
  }
  return [...parHeures]
    .map(([heures, jours]) => {
      const morceaux: string[] = [];
      for (let i = 0; i < jours.length; ) {
        let k = i;
        while (jours[k + 1] === jours[k] + 1) k++;
        morceaux.push(k - i >= 2 ? `${JOURS[jours[i]]}-${JOURS[jours[k]]}` : jours.slice(i, k + 1).map((j) => JOURS[j]).join(","));
        i = k + 1;
      }
      return `${periode}${morceaux.join(",")} ${heures}`;
    })
    .join("; ");
}

export function lireHoraires(texte: string | null | undefined, aujourdhui: string): string | null {
  if (!texte?.trim()) return null;
  const periodes: { prefixe: string; semaine: Semaine; fermes: Set<number>; annonces: Set<number>; finie: boolean }[] = [];
  const fermetures: string[] = [];
  const annee = aujourdhui.slice(0, 4);
  const courante = () => {
    if (!periodes.length) periodes.push({ prefixe: "", semaine: new Map(), fermes: new Set(), annonces: new Set(), finie: false });
    return periodes.at(-1)!;
  };

  for (const brute of phrases(normaliser(texte))) {
    if (EXCEPTIONS.some((e) => e.test(brute))) continue;
    const longue = brute.match(FERMETURE_LONGUE);
    if (longue) {
      const [, j1, m1, a1, j2, m2, a2] = longue;
      const [de, a] = [NOMS_MOIS.indexOf(m1 ?? m2) + 1, NOMS_MOIS.indexOf(m2) + 1];
      // An old closure says nothing of this year.
      if (a2 && a2 < annee) continue;
      fermetures.push(`${jourMois(parseInt(j1), de, a2 && (a1 ?? a2))}-${jourMois(parseInt(j2), a, a2)} off`);
      continue;
    }
    const chiffres = brute.match(FERMETURE_CHIFFRES);
    if (chiffres) {
      const [, j1, m1, a1, j2, m2, a2] = chiffres;
      if (a2 && a2 < annee) continue;
      fermetures.push(`${jourMois(+j1, +m1, a2 && (a1 ?? a2))}-${jourMois(+j2, +m2, a2)} off`);
      continue;
    }
    const mois = brute.match(FERMETURE_MOIS);
    if (mois) {
      fermetures.push(`${MOIS[NOMS_MOIS.indexOf(mois[1])]} off`);
      continue;
    }
    if (!PARLE_HORAIRES.test(brute)) continue;

    let phrase = brute;
    const p = phrase.match(PERIODE);
    if (p) {
      const [, j1, m1, a1, j2, m2, a2] = p;
      const entiere = +j1 === 1 && +m1 === 1 && +j2 === 31 && +m2 === 12;
      const finie = a2 !== undefined && `${a2}-${deuxChiffres(+m2)}-${deuxChiffres(+j2)}` < aujourdhui;
      const prefixe = entiere && !finie ? "" : `${jourMois(+j1, +m1, a2 && (a1 ?? a2))}-${jourMois(+j2, +m2, a2)} `;
      periodes.push({ prefixe, semaine: new Map(), fermes: new Set(), annonces: new Set(), finie });
      phrase = phrase.slice(p[0].length);
    }
    const q = p ? null : phrase.match(PERIODE_MOTS);
    if (q) {
      const [, j1, m1, j2, m2] = q;
      const prefixe = `${jourMois(parseInt(j1), NOMS_MOIS.indexOf(m1) + 1)}-${jourMois(parseInt(j2), NOMS_MOIS.indexOf(m2) + 1)} `;
      periodes.push({ prefixe, semaine: new Map(), fermes: new Set(), annonces: new Set(), finie: false });
      phrase = phrase.slice(q[0].length);
    }
    // "de 7h à 19h (20h l'été)": the shorter hours hold all year, the longer ones have no stated dates.
    phrase = phrase.replace(/\((?:jusqu'a )?(\d{1,2})h(\d{2}) ?(?:l'ete|en ete)\.?\)/g, "");
    phrase = phrase.replace(REMPLISSAGE, " ").replace(/\s+/g, " ").replace(/^[ ,:-]+|[ ,:-]+$/g, "");
    if (!phrase) continue;

    const { semaine, fermes, annonces } = courante();
    phrase = phrase.replace(/(?:,? (?:et|ainsi que)|,) (?:les )?jours feries$/, "").replace(/^elle est /, "");
    const ferme = phrase.match(new RegExp(`^ferme(?:e|s|es)? (${MOTIF_JOURS})$`));
    if (ferme) {
      const jours = lireJours(ferme[1]);
      if (!jours) return null;
      for (const j of jours) fermes.add(j);
      continue;
    }
    // Days first, their times in the next sentences: both must name the same days.
    if (new RegExp(`^${MOTIF_JOURS}$`).test(phrase)) {
      const jours = lireJours(phrase);
      if (!jours) return null;
      for (const j of jours) annonces.add(j);
      continue;
    }
    // "tous les jours de 10h à 18h sauf le lundi"
    const sauf = phrase.match(new RegExp(`^tous les jours[ ,:]*(${MOTIF_HEURES})[ ,]*sauf (${MOTIF_JOURS})$`));
    if (sauf) {
      const [heures, moins] = [lireHeures(sauf[1]), lireJours(sauf[2])];
      if (!heures || !moins || semaine.size) return null;
      for (let j = 0; j < 7; j++) if (!moins.includes(j)) semaine.set(j, heures);
      continue;
    }
    // Times alone, "de 9h à 18h" after "toute l'année": no day is named, so none is known.
    const service = phrase.match(/^(?:le )?(?:midi|soir|matin|apres-midi) ?: ?/);
    const groupes = lireGroupes(service ? phrase.slice(service[0].length) : phrase);
    if (!groupes) return null;
    for (const [jours, heures] of groupes) {
      for (const j of jours) {
        if (!heures.length) fermes.add(j);
        else if (semaine.has(j)) {
          // "Midi : …", then "Soir : …" add up; anything else said twice is a contradiction.
          const deux = [...semaine.get(j)!, ...heures].sort((a, b) => a[0] - b[0]);
          if (!service || deux.some((x, i) => i > 0 && x[0] < deux[i - 1][1])) return null;
          semaine.set(j, deux);
        } else semaine.set(j, heures);
      }
    }
  }

  const utiles = periodes.filter((p) => !p.finie && p.semaine.size > 0);
  // Two weeks for the same dates, or a day both open and closed: the text contradicts itself.
  if (!utiles.length || utiles.filter((p) => !p.prefixe).length > 1 || (utiles.length > 1 && utiles.some((p) => !p.prefixe))) return null;
  if (utiles.some((p) => p.annonces.size > 0 && (p.annonces.size !== p.semaine.size || [...p.annonces].some((j) => !p.semaine.has(j))))) return null;
  if (utiles.some((p) => [...p.fermes].some((j) => p.semaine.has(j)))) return null;
  return [...utiles.map((p) => ecrireSemaine(p.semaine, p.prefixe)), ...fermetures].join("; ");
}
