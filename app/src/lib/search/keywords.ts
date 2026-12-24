/** Lowercase, no accents, straight apostrophes: "Théâtre d’été" → "theatre d'ete" */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/gi, "oe")
    .replace(/[’`]/g, "'")
    .toLowerCase()
    .trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Matches a keyword as whole words, singular or plural: "vin" finds "vins"
 * but not "vinyle", and "bar à vin" finds "Bars à vins".
 * The text to test must have gone through normalizeText.
 */
export function keywordPattern(keyword: string): RegExp {
  const words = normalizeText(keyword).split(/\s+/).map((w) => `${escapeRegExp(w)}s?`);
  return new RegExp(`(?<![a-z0-9])${words.join("\\s+")}(?![a-z0-9])`);
}
