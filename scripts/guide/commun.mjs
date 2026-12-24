// Outils partagés par la chaîne de données du guide : noms, distances, appariement.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const RACINE = fileURLToPath(new URL("../../", import.meta.url));
export const lire = (chemin) => JSON.parse(readFileSync(chemin, "utf8"));
export const ecrire = (chemin, donnees) => writeFileSync(chemin, JSON.stringify(donnees, null, 1) + "\n");
export const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

export const sansAccent = (s) => (s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const MOTS_VIDES = /\b(le|la|les|l|un|une|de|du|des|d|bar|pub|cafe|club|the|lyon|restaurant|brasserie|a|au|aux|chez|et|and)\b/g;

/** Nom réduit à ce qui distingue un lieu : « Le Bar du Smoking-Dog, Lyon » → « smoking dog ». */
export function cle(nom) {
  const brut = sansAccent(nom).replace(/[^a-z0-9]+/g, " ").trim();
  const court = brut.replace(MOTS_VIDES, " ").replace(/\s+/g, " ").trim();
  return court || brut;
}

export function slug(nom) {
  return sansAccent(nom).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Coefficient de Dice sur les paires de lettres, de 0 à 1. */
export function ressemblance(a, b) {
  const x = cle(a).replace(/ /g, ""), y = cle(b).replace(/ /g, "");
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length < 2 || y.length < 2) return 0;
  const paires = new Map();
  for (let i = 0; i < x.length - 1; i++) paires.set(x.slice(i, i + 2), (paires.get(x.slice(i, i + 2)) ?? 0) + 1);
  let communs = 0;
  for (let i = 0; i < y.length - 1; i++) {
    const p = y.slice(i, i + 2), n = paires.get(p) ?? 0;
    if (n) { communs++; paires.set(p, n - 1); }
  }
  return (2 * communs) / (x.length + y.length - 2);
}

/** Distance en mètres entre deux points { lat, lng }. */
export function metres(a, b) {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

/**
 * Le même lieu dans une autre source : un nom proche et une position proche.
 * Plus les noms se ressemblent, plus on tolère d'écart (les géocodages divergent).
 */
export function trouver(nom, position, candidats) {
  let meilleur = null;
  for (const c of candidats) {
    const r = ressemblance(nom, c.nom);
    if (r < 0.72) continue;
    const d = position && c.position ? metres(position, c.position) : Infinity;
    const limite = r >= 0.95 ? 300 : r >= 0.85 ? 150 : 60;
    if (d > limite) continue;
    const score = r - d / 1000;
    if (!meilleur || score > meilleur.score) meilleur = { ...c, score, distance: Math.round(d) };
  }
  return meilleur;
}

const VOIES = { bd: "boulevard", bld: "boulevard", av: "avenue", ave: "avenue", pl: "place", r: "rue", crs: "cours", imp: "impasse", mte: "montee", st: "saint", ste: "sainte", dr: "docteur", gal: "general", mal: "marechal" };

/** Numéro et voie comparables d'une adresse à l'autre : « 16 Bd. St-Jean, 69005 » → « 16 boulevard saint jean ». */
export function voie(adresse) {
  const s = sansAccent(adresse).split(/,|\b69\d{3}\b/)[0].replace(/[^a-z0-9]+/g, " ").trim();
  return s.split(" ").map((m) => VOIES[m] ?? m).filter((m) => !/^(bis|ter|b|de|du|des|la|le|les|l|d)$/.test(m)).join(" ");
}

export const memeAdresse = (a, b) => {
  const x = voie(a), y = voie(b);
  const [nx, ny] = [x.match(/^\d+/)?.[0], y.match(/^\d+/)?.[0]];
  return !!nx && nx === ny && ressemblance(x.replace(/^\d+ /, ""), y.replace(/^\d+ /, "")) > 0.8;
};
