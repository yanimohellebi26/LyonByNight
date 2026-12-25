/**
 * "Le deuxième", "celui-là", "autre chose": what a message says of the places
 * given in the answer just before it. In Lyon "le 2e" is also a district, so the
 * ordinals are only read when an answer has named that many places.
 */
export interface Reference {
  /** Positions in the previous answer, from 0 */
  readonly ranks: readonly number[];
  /** Said by its position ("le deuxième"), rather than "celui-là" or "il est ouvert ?" */
  readonly exact: boolean;
}

const RANKS: Record<string, number> = {
  premier: 0, premiere: 0, first: 0, "1": 0, un: 0, one: 0,
  deuxieme: 1, second: 1, seconde: 1, "2": 1, deux: 1, two: 1,
  troisieme: 2, third: 2, "3": 2, trois: 2, three: 2,
  quatrieme: 3, fourth: 3, "4": 3, quatre: 3, four: 3,
};
const ORDINAL = "premiere?|deuxieme|seconde?|troisieme|quatrieme|first|second|third|fourth";
/** "Dans le deuxième" is the district; "le premier verre" is not a place. */
const NOT_A_PLACE =
  "(?! (?:arr\\w*|district|verre|rendez|rdv|date|etage|jour|day|metro|train|tram|bus|soir|night|week|fois|time|drink|floor|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\\b)";
const IN = "(?<!\\b(?:dans|vers|sur|in|around|near|a|pour|for) )";

const BY_WORD = new RegExp(`${IN}\\b(?:le|la|du|au|the|et le|et la) (${ORDINAL})\\b${NOT_A_PLACE}`, "g");
/** "Le 2e" is the district, unless something is asked about it: "le 2e est ouvert ?" */
const BY_FIGURE =
  /(?<!\b(?:dans|vers|sur|in|around|near) )\b(?:le|la|the) ([1-4])(?:er|ere|e|eme|nd|nde|st|rd|th)\b,? (?=(?:est|sont|il|elle|a (?!cote)|ont|ferme|ouvre|c'est|ca|coute|prend|accepte|is|does|has|looks|one|closes|opens)\b)/g;
const BY_NUMBER = /\b(?:numero|number|n°|no\.?|#) ?([1-4])\b/g;
const LAST = new RegExp(`${IN}\\b(?:le|la|du|the) (?:derniere?|last)\\b(?: one)?${NOT_A_PLACE}`);
const FIRST_FEW = /\b(?:les (deux|trois|quatre|2|3|4)(?: premiers?| premieres?)?|the first (two|three|2|3)|(?:tous|toutes) les (deux|trois)|both)\b(?! (?:semaines?|jours?|heures?|personnes?|soirs?))/;

const KIND = "lieu|lieux|bar|resto|restaurant|club|musee|cafe|endroit|cinema|boite|parc|pub|salle|librairie|adresse|place|museum|one|spot";
const THIS = new RegExp(
  `\\b(?:celui|celle|ceux|celles)(?:.(?:ci|la))?\\b|\\b(?:ce|cet|cette|ces) (?:${KIND})s?\\b(?! (?:qui|ou|que)\\b)|\\b(?:this|that|these|those) (?:${KIND})s?\\b|\\b(?:lequel|laquelle|lesquels|lesquelles|which (?:one|of)|parmi (?:eux|ces|les))\\b`
);
/** A question with no subject but "it": only about the places when nothing else is asked for. */
const IT =
  /^(?:(?:et|mais|and|but|ok|merci|d'accord|super|thanks)[ ,!.]*)*(?:(?:est.ce qu'|qu'est.ce qu')?(?:il|elle)s?\b(?! (?:y (?:en )?a|pleut|fait|faut que))|(?:c'est|ca)\b(?! (?:quoi|parti|va|marche)\b)|(?:is|does|do|are|can|has) (?:it|they)\b(?! (?:possible|safe|rain|true))|it\b|they\b|(?:il )?faut.(?:il )?(?:reserver|payer)|(?:y a|il y a)(?:.t.il)? (?:une? |des |du )?(?:terrasse|wi-?fi|parking|musique)|combien|a quelle heure|quels? horaires?|(?:les |quels sont les |leurs? )?(?:horaires|prix|tarifs|adresses?)\b|how (?:much|far)|what time|do i need to (?:book|reserve)|on peut (?:reserver|payer|y ))/;

const OTHER =
  /\b(?:autre chose|(?:une?|d')? ?autres? (?:idees?|propositions?|adresses?|options?|choix|endroits?|lieux?|bars?|restos?|restaurants?|clubs?|musees?|cafes?)|d'autres|(?:un|une) autre|(?:something|anything|somewhere|what|who) else|another(?: one)?|other (?:ones?|places?|options?|ideas?|bars?|restaurants?)|(?:plus|more) (?:d'(?:idees|options|adresses)|options|ideas|places)|pas (?:ceux|celui|celle)|aucun(?:e)? (?:ne|des))\b/;

/** Whether other places than those already given are asked for */
export const asksForOthers = (text: string): boolean => OTHER.test(text);
export const withoutOthers = (text: string): string => text.replace(new RegExp(OTHER, "g"), " ");

/** The places of the previous answer a message is about; null when it is about none. */
export function readReference(text: string, count: number): Reference | null {
  if (count === 0 || asksForOthers(text)) return null;
  const ranks = new Set<number>();
  for (const pattern of [BY_WORD, BY_FIGURE, BY_NUMBER]) for (const m of text.matchAll(pattern)) ranks.add(RANKS[m[1]]);
  if (ranks.size === 0 && LAST.test(text)) ranks.add(count - 1);
  if (ranks.size === 0 && count === 3 && /\b(?:(?:celui|celle) du milieu|the (?:middle one|one in the middle))\b/.test(text)) ranks.add(1);
  const few = FIRST_FEW.exec(text);
  if (ranks.size === 0 && few) {
    const n = (RANKS[few[1] ?? few[2] ?? few[3] ?? "deux"] ?? 1) + 1;
    for (let i = 0; i < Math.min(n, count); i++) ranks.add(i);
  }
  const known = [...ranks].filter((r) => r < count).sort();
  if (known.length > 0) return { ranks: known, exact: true };
  // "Le quatrième", after three places: the district.
  if (ranks.size > 0) return null;
  if (THIS.test(text) || IT.test(text)) return { ranks: Array.from({ length: count }, (_, i) => i), exact: false };
  return null;
}
