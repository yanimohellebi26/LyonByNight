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
    "strip-club",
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
  ],
  manger: ["bouchon", "restaurant", "vegetarien", "cafe", "restauration-rapide", "boulangerie", "marche", "chocolatier", "glacier"],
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
  loisirs: ["activite", "salle-de-jeux", "escape-game", "bowling", "danse"],
  etudier: ["bibliotheque", "cafe-wifi", "coworking"],
  shopping: ["boutique", "librairie", "friperie"],
};

/** Given to a must-see that no open source describes; it can belong to any part. */
export const MUST_SEE = "incontournable";

/** Where a kind belongs when the place is filed elsewhere: a jazz club that is also a concert hall. */
const HOME = new Map(
  (Object.entries(GENRES) as [Univers, readonly string[]][])
    .reverse()
    .flatMap(([univers, genres]) => genres.map((g) => [g, univers] as const))
);
/** A library is filed under culture, and it is also where people go to study. */
const also = (genre: string, univers: Univers) =>
  genre === "bibliotheque" ? "etudier" : GENRES[univers].includes(genre) ? undefined : HOME.get(genre);

/** The parts of the guide a place is listed in, its own first. */
export function universOf(lieu: Pick<Lieu, "univers" | "genres">): readonly Univers[] {
  const others = lieu.genres.map((g) => also(g, lieu.univers)).filter((u) => u !== undefined);
  return [...new Set([lieu.univers, ...others])];
}
