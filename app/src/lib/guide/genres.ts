import type { Lieu, Univers } from "@/types/guide";

/**
 * Kinds of places, by part of the guide, in the order they are offered.
 * These are the kinds scripts/guide/construire.mjs can give; their names are
 * under `genres` in messages/*.json. genres.test.ts keeps the three in step.
 */
export const GENRES: Record<Univers, readonly string[]> = {
  sortir: [
    "bar",
    "pub",
    "club",
    "bieres",
    "cocktails",
    "vins",
    "concert",
    "rooftop",
    "jeux",
    "karaoke",
    "peniche",
    "lgbt",
    "etudiant",
    "vue",
  ],
  manger: ["bouchon", "restaurant", "vegetarien", "boulangerie", "marche", "chocolatier", "glacier"],
  culture: ["musee", "theatre", "salle", "cinema", "galerie", "bibliotheque", "centre-culturel"],
  patrimoine: ["monument", "traboule", "lieu-de-culte", "mur-peint", "promenade", "excursion"],
  sport: [
    "salle-de-sport",
    "piscine",
    "escalade",
    "basket",
    "musculation-plein-air",
    "skatepark",
    "ping-pong",
    "petanque",
    "activite",
    "promenade",
  ],
  nature: ["parc", "vue", "excursion"],
  loisirs: ["activite", "salle-de-jeux", "escape-game", "bowling"],
  etudier: ["bibliotheque", "cafe-wifi", "coworking"],
  shopping: ["librairie", "friperie"],
};

/** Given to a must-see that no open source describes; it can belong to any part. */
export const MUST_SEE = "incontournable";

/** A library is filed under culture, and it is also where people go to study. */
const ALSO: Readonly<Record<string, Univers>> = { bibliotheque: "etudier" };

/** The parts of the guide a place is listed in, its own first. */
export function universOf(lieu: Pick<Lieu, "univers" | "genres">): readonly Univers[] {
  const also = lieu.genres.map((g) => ALSO[g]).filter((u) => u && u !== lieu.univers);
  return [lieu.univers, ...also];
}
