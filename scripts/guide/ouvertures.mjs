// Traduit les horaires OpenStreetMap (« Tu-Sa 18:00-02:00; PH off ») en plages d'une semaine ordinaire,
// pour que le site sache ce qui est ouvert sans embarquer l'analyseur dans le navigateur.
import OpeningHours from "opening_hours";
process.env.TZ = "Europe/Paris";

const LIEU = { lat: 45.76, lon: 4.84, address: { country_code: "fr", state: "Auvergne-Rhône-Alpes" } };
const LUNDI = new Date(2027, 0, 11); // semaine sans jour férié ni vacances scolaires, celle de construire.mjs
const JOUR = 86400000;

/** Minutes depuis le lundi 0 h, à l'heure affichée : un changement d'heure dans la semaine ne décale rien. */
const depuis = (lundi) => (d) =>
  Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(lundi.getFullYear(), lundi.getMonth(), lundi.getDate())) / JOUR) * 1440 +
  d.getHours() * 60 + d.getMinutes();

/** Dimanche de Pâques (algorithme de Meeus). */
function paques(annee) {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(annee, Math.floor(n / 31) - 1, (n % 31) + 1);
}
const cleJour = (d) => `${d.getMonth() + 1}-${d.getDate()}`;
const plus = (d, jours) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + jours);
const estFerie = (d) => {
  const p = paques(d.getFullYear());
  return ["1-1", "5-1", "5-8", "7-14", "8-15", "11-1", "11-11", "12-25", ...[1, 39, 50].map((n) => cleJour(plus(p, n)))].includes(cleJour(d));
};

/** Le lundi de la semaine en cours, ou de la première qui suit sans jour férié. */
export function semaineOrdinaire(date) {
  const [a, m, j] = date.split("-").map(Number);
  let lundi = new Date(a, m - 1, j);
  lundi = plus(lundi, -((lundi.getDay() + 6) % 7));
  while ([0, 1, 2, 3, 4, 5, 6].some((n) => estFerie(plus(lundi, n)))) lundi = plus(lundi, 7);
  return lundi;
}

const JOURS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const REGLE = /^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?: ?[-,] ?(?:Mo|Tu|We|Th|Fr|Sa|Su))*) (\d[\d:,\- ]*|off|closed)$/;
function joursDe(selection) {
  return selection.split(",").flatMap((partie) => {
    const [de, a = de] = partie.split("-").map((j) => JOURS.indexOf(j.trim()));
    return Array.from({ length: ((a - de + 7) % 7) + 1 }, (_, i) => (de + i) % 7);
  });
}

/** Heures d'une règle, en minutes ; une nuit passe 24 h. */
const heuresDe = (heures) =>
  heures.split(",").map((plage) => {
    const [a, b] = plage.split("-").map((h) => h.trim().split(":").reduce((t, n) => t * 60 + Number(n), 0));
    return [a, b > a ? b : b + 1440];
  });
const seTouchent = (x, y) => x.some(([a, b]) => y.some(([c, d]) => a <= d && c <= b));

/**
 * « We 18:00-01:00; Th 18:00-03:00 » : pour la bibliothèque, la règle du jeudi efface tout le jeudi, y compris l'heure
 * qui finit la nuit du mercredi. Quand les règles parlent de jours différents, la virgule les ajoute sans rien effacer.
 * Même chose pour « Mo-Sa 12:00-14:00; Tu-Sa 19:00-22:00 » : le midi et le soir, pas le soir à la place du midi.
 */
export function sansCoupure(texte) {
  const regles = texte.split(";").map((r) => r.trim()).filter(Boolean);
  const vus = new Map();
  let n = 0;
  for (; n < regles.length; n++) {
    const [, selection = "", heures = ""] = regles[n].match(REGLE) ?? [];
    const jours = joursDe(selection);
    if (jours.includes(-1)) break;
    const plagesDuJour = /^\d/.test(heures) ? heuresDe(heures) : null;
    if (jours.some((j) => vus.has(j) && !(plagesDuJour && vus.get(j) && !seTouchent(plagesDuJour, vus.get(j))))) break;
    for (const j of jours) vus.set(j, plagesDuJour && [...(vus.get(j) ?? []), ...plagesDuJour]);
  }
  const semaine = regles.slice(0, n).filter((r) => !/ (off|closed)$/.test(r));
  return n < 2 || !semaine.length ? texte : [semaine.join(", "), ...regles.slice(n)].join("; ");
}

/** « Fr 13:45-13:45, 17:00-19:00 » : une plage sans durée est une faute de frappe, la bibliothèque y lit un jour entier. */
const sansPlageVide = (texte) =>
  texte.replace(/(?!00:00)(\d\d:\d\d)-\1, ?/g, "").replace(/, ?(?!00:00)(\d\d:\d\d)-\1/g, "");

/** [[début, fin], …] en minutes depuis le lundi 0 h, ou null si les horaires sont absents ou illisibles. */
export function plages(texte, lundi = LUNDI) {
  if (!texte) return null;
  try {
    const minutes = depuis(lundi);
    const l = new OpeningHours(sansCoupure(sansPlageVide(texte)), LIEU, { locale: "fr" }).getOpenIntervals(lundi, plus(lundi, 7))
      .filter(([, , incertain]) => !incertain)
      .map(([a, b]) => [minutes(a), minutes(b)]);
    return l.length ? l : null;
  } catch { return null; }
}
