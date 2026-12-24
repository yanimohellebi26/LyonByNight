import { simple } from "./texte";

export interface Prix {
  prix_entree?: string;
  gratuit?: boolean;
  gratuit_etudiants?: boolean;
}

const euros = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ","));

/**
 * "7 € - 30 € (selon la catégorie)" → "7 à 30 €". Free only when the source
 * says so and names no price; a suggested price does not make it a paid event.
 * Its own output reads the same again: prices kept from one run to the next come back here.
 */
export function lirePrix(texte: string | undefined): Prix {
  const brut = simple(texte ?? "").replace(/\s+/g, " ").replace(/\d+(?:[.,]\d+)? ?(?:€|euros?) de (?:remise|reduction)/g, "");
  if (!brut) return {};
  const libre = /\b(gratuit\w*|entree libre|prix libre|offert)\b/.test(brut);
  const conseille = /prix (conseille|libre)/.test(brut);
  const montants = [
    ...brut.matchAll(/(\d+(?:[.,]\d{1,2})?)\s*(?:€|euros?\b)|(?<![\d.,])(\d+(?:[.,]\d{1,2})?)(?= (?:a|et) \d+(?:[.,]\d{1,2})? ?(?:€|euros?))/g),
  ].map((m) => Number((m[1] ?? m[2]).replace(",", ".")));

  if (libre && (montants.length === 0 || conseille || montants.every((m) => m === 0))) {
    return { prix_entree: conseille && !/entree libre|gratuit/.test(brut) ? "Prix libre" : "Gratuit", gratuit: true };
  }
  if (montants.length === 0) return {};

  const etudiants =
    /gratuit\w*(?: pour)?(?: les)? etudiant/.test(brut) || /(?<!\d)0 ?€ ?\([^)]*etudiant/.test(brut);
  const payants = montants.filter((m) => m > 0);
  if (payants.length === 0) return { prix_entree: "Gratuit", gratuit: true };
  const [min, max] = [Math.min(...payants), Math.max(...payants)];
  return {
    prix_entree: min === max ? `${euros(max)} €` : `${euros(min)} à ${euros(max)} €`,
    gratuit: false,
    ...(etudiants && { gratuit_etudiants: true }),
  };
}
