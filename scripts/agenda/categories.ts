import { simple } from "./texte";
import type { CategorieEvenement, EventType, Lu, Source } from "./types";

type Regle = readonly [motif: RegExp, type: EventType | null, categories: readonly CategorieEvenement[]];

/**
 * Read on the title, then on the labels of the source, accents removed. The
 * first rule that names a type gives the type; every rule adds its categories.
 */
const REGLES: readonly Regle[] = [
  [/\b(erasmus|esn|cafe[- ]langues?|cafe des langues|speed[- ]friending|langues du monde|language exchange|international students?|tandem)\b/, "erasmus", ["langues"]],
  [/\b(quiz|blind[- ]?tests?|karaoke|loto)\b/, "quiz", ["soiree"]],
  [/^club\s*:|\b(b2b|dj|techno|house|clubbing|rave|electro|dancefloor)\b/, "dj_set", ["soiree"]],
  [/\b(ligue|elite|euroleague|match|matchs|basket|rugby|football|handball|volley|hockey|tennis|marathon|trail|course a pied|running|yoga|boxe|bootcamp|freesport|fitness|pilates|escalade|sports?|activites? sportives?|tournoi|roller|randonnees?|run|hockey|lhc)\b/, "sport", ["sport"]],
  [/\b(logiciels? libres?|jeudi du (libre|graphisme)|informatique|numerique|numeriques|fablab|decoupeuse laser|ligne de commande|developpeurs?|devops|cloud|data|python|javascript|java|php|meetup|hackathon|agile|autodefense numerique)\b/, "workshop", ["tech"]],
  [/\b(concerts?|recital|symphoni\w*|orchestres?|chorale|choeurs?|jazz|rock|gospel|musiques? actuelles?|chanson|quatuor|big band|musique|musique & concerts|opera)\b/, "concert", ["concert"]],
  [/\b(expo|expos|expositions?|vernissage|art contemporain)\b/, "expo", ["culture"]],
  [/\b(festivals?|biennale|carnaval)\b/, "festival", ["culture"]],
  [/\b(theatre|spectacles?|danse|ballet|cirque|impro|improvisation|stand[- ]?up|humour|one[- ]?(wo)?man[- ]show|cabaret|comedie|marionnettes?|guignol|magie|seule?[- ]en[- ]scene)\b/, "theater", ["culture"]],
  [/\b(conferences?|debats?|rencontres?|sciences?|table ronde|cafe mortel|universite populaire|recherche)\b/, "scientific", ["culture"]],
  [/\b(ateliers?|stages?|masterclass|initiations?|formation|cours)\b/, "workshop", []],
  [/\b(cinema|cine|projections?|films?|musees?|patrimoine|visites?|livres?|lecture|litterature|poesie|dedicace)\b/, "cultural", ["culture"]],
  [/\b(soirees?|bal|fiesta|party|reveillon|afterworks?|aperos?|nouvel an|nuit|halloween)\b/, "soiree_theme", ["soiree"]],
];

/** Said on labels as well: whom it is for comes on top of what it is. */
const ETUDIANT = /\b(etudiants?|etudiantes?|campus|crous|bde|universitaires?)\b/;
const ENFANTS_TITRE = /\b(pour (les |des )?(enfants|petits)|(des|a partir de) [1-7] ans)\b/;
const ENFANTS =
  /\b(jeune public|bebes?|tout[- ]petits?|0-3 ans|comptines?|contes?|en famille|ados?|12-17 ans|petites oreilles|marionnettes?|guignol|pere noel|parents)\b/;
/** On a label only: a lecture may well be about children. */
const ENFANTS_MOT = /\benfants?\b/;
const ADULTES = /\b(adultes?|tout public|tous publics)\b/;

/** Up to that age, an event is for children or teenagers. */
const AGE_JEUNESSE = 17;

export function classer(lu: Lu, source: Pick<Source, "categories">): { type: EventType; categories: CategorieEvenement[] } {
  const titre = simple(lu.titre);
  const mots = simple((lu.mots ?? []).join(" ; "));
  const categories = new Set<CategorieEvenement>([...(lu.categories ?? []), ...(source.categories ?? [])]);
  let type = lu.type;

  // The title first, for the whole list: a label such as "Musique & Concerts" is only a fallback.
  for (const texte of [titre, mots]) {
    for (const [motif, sorte, ajout] of REGLES) {
      if (!motif.test(texte)) continue;
      if (!type && sorte) type = sorte;
      ajout.forEach((c) => categories.add(c));
    }
  }

  if (ETUDIANT.test(titre) || ETUDIANT.test(mots)) categories.add("etudiant");
  const jeune = lu.age_max != null && lu.age_max > 0 && lu.age_max <= AGE_JEUNESSE;
  if (jeune || ENFANTS.test(titre) || ENFANTS_TITRE.test(titre) || ((ENFANTS.test(mots) || ENFANTS_MOT.test(mots)) && !ADULTES.test(mots))) categories.add("famille");
  // "12h marathon" is the length of a club night.
  if (lu.type === "dj_set" || lu.type === "concert") categories.delete("sport");
  // An opera or a children's show is not a night out, and a story time in another language not a meeting for students.
  if (categories.has("famille")) {
    categories.delete("soiree");
    if (categories.delete("langues") && type === "erasmus") {
      type = "cultural";
      categories.add("culture");
    }
  }

  return { type: type ?? "autre", categories: [...categories] };
}
