import type { Lieu } from "@/types/guide";
import { estSortie } from "@/lib/soir/lieux";

/** What gives strangers a reason to talk, in the order it is said. Keys of `meet.why` in messages/*.json. */
export const RAISONS = [
  "international",
  "quiz",
  "blindtest",
  "jeux",
  "karaoke",
  "bingo",
  "billard",
  "flechettes",
  "babyfoot",
  "arcade",
  "etudiant",
] as const;
export type Raison = (typeof RAISONS)[number];

/** Words of the guides that name the place, or the kind our sources give it. Nothing is guessed from its name. */
const SIGNES: Record<Raison, RegExp> = {
  international: /étudiants internationaux/,
  quiz: /\bquiz\b/,
  blindtest: /blind.?test/,
  jeux: /^(jeux|jeu de plateau)$/,
  karaoke: /karaok/,
  bingo: /bingo/,
  billard: /billard/,
  flechettes: /fléchettes/,
  babyfoot: /baby-foot/,
  arcade: /arcade|console/,
  etudiant: /^étudiants?$/,
};

export function raisonsDe({ genres, ambiance }: Pick<Lieu, "genres" | "ambiance">): readonly Raison[] {
  const mots = [...genres, ...ambiance];
  return RAISONS.filter((r) => mots.includes(r) || mots.some((mot) => SIGNES[r].test(mot)));
}

export interface LieuPourParler {
  readonly lieu: Lieu;
  readonly raisons: readonly Raison[];
}

/** Bars with an activity that brings tables together, named by at least one guide; those with the most reasons first. */
export function lieuxPourParler(guide: readonly Lieu[]): readonly LieuPourParler[] {
  return guide
    .filter((l) => estSortie(l) && l.guides.length > 0)
    .map((lieu) => ({ lieu, raisons: raisonsDe(lieu) }))
    .filter(({ raisons }) => raisons.length > 0)
    .sort(
      (a, b) =>
        b.raisons.length - a.raisons.length ||
        b.lieu.guides.length - a.lieu.guides.length ||
        a.lieu.nom.localeCompare(b.lieu.nom, "fr"),
    );
}
