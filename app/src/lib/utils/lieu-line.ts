import type { Lieu } from "@/types";

/** Number and street, without postcode, city or country; null when the address is only "Lyon 2e". */
export function streetOf(adresse: string): string | null {
  const street = adresse
    .replace(/,?\s*\(?\b69\d{3}\b.*$/i, "")
    .replace(/,\s*(Lyon|France|Villeurbanne)\b.*$/i, "")
    .trim();
  return !street || /^(lyon|villeurbanne|multiples)\b/i.test(street) ? null : street;
}

/** "Lyon 2e", "Villeurbanne", or null. */
export function cityOf(arrondissement: string | null): string | null {
  if (!arrondissement || /^multiples/i.test(arrondissement)) return null;
  return /^\d/.test(arrondissement) ? `Lyon ${arrondissement}` : arrondissement;
}

/** 6 → "6 €", 7.5 → "7,50 €" ("€7.50" in English). */
export function euros(value: number, locale: string): string {
  const digits = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return locale === "en" ? `€${digits}` : `${digits.replace(".", ",")}\u00a0€`;
}

/** Average price of a pint or a cocktail, when known. */
export function drinkPrice(prix: Lieu["prix"], locale: string): string | null {
  if (prix.pinte_moy) return `${locale === "en" ? "pint" : "pinte"} ${euros(prix.pinte_moy, locale)}`;
  if (prix.cocktail_moy) return `cocktail ${euros(prix.cocktail_moy, locale)}`;
  return null;
}

/** 4.5 → "4,5" ("4.5" in English). */
export function rating(note: number, locale: string): string {
  return locale === "en" ? note.toFixed(1) : note.toFixed(1).replace(".", ",");
}

/**
 * The description as sentences with capitals. The data often holds a list of
 * features glued with full stops ("bar chic. décor élégant.") and a remark on
 * the rating, already shown elsewhere.
 */
export function describe(description: string): string {
  return description
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.trim() && !/^(note parfaite|perfect (score|rating))/i.test(s))
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");
}

/** True when the description only repeats the feature list. */
export function isFeatureList(lieu: Pick<Lieu, "description" | "specificites">): boolean {
  const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  return flat(lieu.description) === flat(lieu.specificites.join(""));
}
