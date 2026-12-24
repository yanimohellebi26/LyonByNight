import * as cheerio from "cheerio";

/** Lowercase, no accents: the rules below are written once. */
export const simple = (texte: string): string =>
  texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/gi, "oe")
    .replace(/[’`‘]/g, "'")
    .toLowerCase();

/** One line of plain text: no tag, no entity, no double space. */
export const propre = (texte: string): string =>
  (/[<&]/.test(texte) ? cheerio.load(texte).text() : texte).replace(/[\s\u200b]+/g, " ").trim();

/** Words that do not tell two places or two events apart. */
const VIDES = new Set(
  "le la les l de du des d et a au aux un une en the of and avec pour par sur chez dans lyon villeurbanne".split(" ")
);

export const jetons = (texte: string): string[] =>
  simple(texte)
    .split(/[^a-z0-9]+/)
    .filter((mot) => mot && !VIDES.has(mot));

/** Same word, or one letter away in a long one: "Olympiakos" and "Olympiacos". */
function memeMot(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 6 || a.length !== b.length) return false;
  return [...a].filter((lettre, i) => lettre !== b[i]).length === 1;
}

/** Shared words, against the shorter and the longer of the two texts. */
export function recoupement(a: readonly string[], b: readonly string[]): { court: number; long: number; communs: number } {
  const [petit, grand] = [new Set(a), new Set(b)].sort((x, y) => x.size - y.size);
  const communs = [...petit].filter((mot) => [...grand].some((autre) => memeMot(mot, autre))).length;
  return { communs, court: petit.size ? communs / petit.size : 0, long: grand.size ? communs / grand.size : 0 };
}
