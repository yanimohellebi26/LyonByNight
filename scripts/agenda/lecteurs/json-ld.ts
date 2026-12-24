import * as cheerio from "cheerio";

export interface EvenementJsonLd {
  titre: string;
  debut: string;
  fin: string;
  url: string;
  lieu_nom: string;
  adresse: string;
  code_postal: string;
  ville: string;
  prix: string;
}

type Noeud = Record<string, unknown>;
const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
const objet = (v: unknown): Noeud => (v && typeof v === "object" ? (v as Noeud) : {});
const texte = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

function* noeuds(valeur: unknown): Generator<Noeud> {
  for (const item of liste(valeur)) {
    const n = objet(item);
    yield n;
    yield* noeuds(n["@graph"]);
    yield* noeuds(n.itemListElement);
    yield* noeuds(n.item);
  }
}

/** schema.org events written in a page, whatever they are wrapped in. */
export function lireJsonLd(html: string): EvenementJsonLd[] {
  const $ = cheerio.load(html);
  return $('script[type="application/ld+json"]')
    .toArray()
    .flatMap((script) => {
      try {
        return [...noeuds(JSON.parse($(script).text()))];
      } catch {
        return []; // One broken block does not spoil the others.
      }
    })
    .filter((n) => liste(n["@type"]).some((t) => /(^|\/)\w*Event$/.test(texte(t))))
    .map((n) => {
      const lieu = objet(liste(n.location)[0]);
      const adresse = objet(lieu.address);
      const offre = objet(liste(n.offers)[0]);
      return {
        titre: texte(n.name),
        debut: texte(n.startDate),
        fin: texte(n.endDate),
        url: texte(n.url),
        lieu_nom: texte(lieu.name) || texte(adresse.name),
        adresse: texte(adresse.streetAddress) || texte(lieu.address),
        code_postal: texte(adresse.postalCode),
        ville: texte(adresse.addressLocality),
        prix: texte(n.priceRange) || (texte(offre.price) && `${texte(offre.price)} €`) || (n.isAccessibleForFree === true ? "Gratuit" : ""),
      };
    });
}
