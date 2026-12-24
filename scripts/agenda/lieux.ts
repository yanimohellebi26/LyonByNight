import { recoupement, jetons, simple } from "./texte";
import type { Coordonnees, Lu } from "./types";

/** What is needed of a place of the guide (data/lieux.json, data/adresses.json). */
export interface LieuGuide {
  readonly id: string;
  readonly nom: string;
  readonly adresse: string | null;
  readonly coordonnees: Coordonnees;
  readonly site_web?: string | null;
}

/** Postcodes of the Métropole de Lyon, outside Lyon and Villeurbanne. */
const METROPOLE = new Set(
  `69110 69120 69130 69140 69150 69160 69190 69200 69230 69250 69260 69270 69280 69290 69300 69310 69320 69330 69340
   69350 69360 69370 69380 69390 69410 69450 69500 69520 69540 69570 69580 69600 69650 69660 69680 69700 69730 69760
   69780 69800 69890 69960`.split(/\s+/)
);
const LOIN = /\b(saint-etienne|st-etienne|roanne|bourg-en-bresse|grenoble|valence|villefranche|paris|lille|macon)\b/;

export const codePostal = (lu: Pick<Lu, "code_postal" | "adresse" | "ville">): string | undefined =>
  [lu.code_postal, lu.adresse, lu.ville].map((t) => t?.match(/\b\d{5}\b/)?.[0]).find(Boolean);

/** "1er" to "9e", "villeurbanne", "metropole"; "ailleurs" outside, undefined when nothing says. */
export function zoneDe(lu: Pick<Lu, "code_postal" | "adresse" | "ville" | "lieu_nom" | "titre">): string | undefined {
  const code = codePostal(lu);
  const lyon = code?.match(/^6900([1-9])$/);
  if (lyon) return lyon[1] === "1" ? "1er" : `${lyon[1]}e`;
  const ville = simple(lu.ville ?? "");
  if (code === "69100" || (!code && ville === "villeurbanne")) return "villeurbanne";
  if (code && METROPOLE.has(code)) return "metropole";
  // 69000 and 69123 are how some sources write "Lyon, several places".
  if (code) return code === "69000" || code === "69123" ? undefined : "ailleurs";
  return LOIN.test(simple([lu.ville, lu.lieu_nom, lu.titre].join(" "))) ? "ailleurs" : undefined;
}

const VOIE = /\b(rue|avenue|av|boulevard|bd|place|pl|quai|cours|chemin|route|impasse|allee|montee|passage|esplanade|square)\b/;
/** Titles that addresses abbreviate or leave out. */
const TITRES = new Set("docteur docteurs dr general gal marechal mal professeur pr saint st sainte ste rue avenue av boulevard bd".split(" "));

/** Number and street of an address, whatever its order: { numero: "149", voie: ["garibaldi"] } */
function rues(adresse: string | null | undefined): { numero: string | null; voie: string[] }[] {
  const texte = simple(adresse ?? "").replace(/\b\d{5}\b.*$/, "");
  // "Place Charles de Gaulle 149 rue Garibaldi" holds two.
  return texte
    .split(/,|(?=\b\d+(?:\s*(?:bis|ter))?\s+(?:rue|avenue|av|boulevard|bd|place|quai|cours|chemin|route|impasse|allee|montee)\b)/)
    .filter((part) => VOIE.test(part))
    .map((part) => ({
      numero: part.match(/\b(\d+)/)?.[1] ?? null,
      voie: jetons(part.replace(/\b\d+(\s*(bis|ter))?\b/g, " ")).filter((mot) => !TITRES.has(mot) && !VOIE.test(mot)),
    }))
    .filter((r) => r.voie.length > 0);
}

/** True or false when both addresses are precise enough to tell, else null. */
export function memeAdresse(a: string | null | undefined, b: string | null | undefined): boolean | null {
  const [ra, rb] = [rues(a), rues(b)];
  if (ra.length === 0 || rb.length === 0) return null;
  let incertain = false;
  for (const x of ra) {
    for (const y of rb) {
      if (recoupement(x.voie, y.voie).court < 1) continue;
      if (x.numero && y.numero && x.numero === y.numero) return true;
      if (!x.numero || !y.numero) incertain = true;
    }
  }
  return incertain ? null : false;
}

export function memeNom(a: string | undefined, b: string | undefined): boolean {
  const [ja, jb] = [jetons(a ?? ""), jetons(b ?? "")];
  if (ja.length === 0 || jb.length === 0) return false;
  if (ja.join(" ") === jb.join(" ")) return true;
  const { communs, court } = recoupement(ja, jb);
  // "Théâtre" alone is in every theatre: one shared word is not a name.
  return court === 1 && communs >= 2;
}

const metres = (a: Coordonnees, b: Coordonnees) =>
  Math.hypot((a.lat - b.lat) * 111_000, (a.lng - b.lng) * 111_000 * Math.cos((a.lat * Math.PI) / 180));

/** So close, two positions are the same address. */
const MEME_PORTE_M = 80;

/** The place of the guide with the same name at the same address, or none: never on the name alone. */
export function rattacher(
  lu: Pick<Lu, "lieu_nom" | "adresse" | "coordonnees">,
  guide: readonly LieuGuide[]
): LieuGuide | undefined {
  if (!lu.lieu_nom) return undefined;
  const candidats = guide.filter((l) => {
    // At the same number of the same street, one word of the name is enough: "Auditorium de Lyon".
    if (memeAdresse(lu.adresse, l.adresse) === true) {
      return recoupement(jetons(lu.lieu_nom ?? ""), jetons(l.nom)).court === 1;
    }
    const proche = lu.coordonnees !== undefined && metres(lu.coordonnees, l.coordonnees) <= MEME_PORTE_M;
    return proche && memeNom(lu.lieu_nom, l.nom);
  });
  const cle = jetons(lu.lieu_nom).join(" ");
  return candidats.find((l) => jetons(l.nom).join(" ") === cle) ?? candidats[0];
}
