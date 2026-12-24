import { readFileSync } from "fs";
import { join } from "path";
import { getGuide } from "@/lib/data/guide";
import { searchScore } from "@/lib/guide/search";
import type { Lieu } from "@/types/guide";

/** One annotated question. Every field that is present is a constraint. */
export interface Question {
  readonly id: string;
  readonly split: "dev" | "test";
  /** User messages, oldest first; the last one is the question to answer */
  readonly turns: readonly string[];
  readonly type?: "bar" | "club";
  readonly univers?: string;
  readonly genres?: readonly string[];
  readonly cuisine?: readonly string[];
  readonly arrondissement?: readonly string[];
  readonly theme?: string;
}

interface QuestionFile {
  readonly themes: Record<string, string>;
  readonly questions: readonly Question[];
}

/** A search under test: user messages in, places out (best first) */
export type Search = (turns: readonly string[]) => Promise<readonly Lieu[]>;

export interface Scores {
  /** Mean share of the returned places that meet every constraint (0 if none returned) */
  readonly respect: number;
  /** Mean of relevant places returned / min(10, relevant places that exist) */
  readonly recall: number;
  readonly perQuestion: readonly { id: string; respect: number; recall: number; relevant: number }[];
}

const K = 10;

const file = JSON.parse(readFileSync(join(process.cwd(), "src/lib/rag/eval/questions.json"), "utf-8")) as QuestionFile;

export const questions = file.questions;
export const venues = getGuide();

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** What the record says of the place */
const textOf = (l: Lieu) =>
  plain([l.nom, ...l.genres, ...l.musique, ...l.ambiance, l.description, l.terrasse && "terrasse"].join(" | "));

/** Does this place meet every constraint of the question? Independent of the search code. */
export function isRelevant(l: Lieu, q: Question): boolean {
  const club = l.genres.includes("club");
  const zone = l.arrondissement ?? (l.commune === "Villeurbanne" ? "villeurbanne" : "");
  if (q.type && (l.univers !== "sortir" || club !== (q.type === "club"))) return false;
  if (q.univers && l.univers !== q.univers) return false;
  if (q.genres && !q.genres.some((g) => l.genres.includes(g))) return false;
  if (q.cuisine && !q.cuisine.some((c) => l.cuisine.includes(c))) return false;
  if (q.arrondissement && !q.arrondissement.includes(zone)) return false;
  if (q.theme && !new RegExp(file.themes[q.theme]).test(textOf(l))) return false;
  return true;
}

export async function evaluate(search: Search, set: readonly Question[]): Promise<Scores> {
  const perQuestion: { id: string; respect: number; recall: number; relevant: number }[] = [];
  for (const q of set) {
    const relevant = venues.filter((l) => isRelevant(l, q)).length;
    const returned = (await search(q.turns)).slice(0, K);
    const good = returned.filter((l) => isRelevant(l, q)).length;
    perQuestion.push({
      id: q.id,
      respect: returned.length ? good / returned.length : 0,
      recall: good / Math.min(K, relevant),
      relevant,
    });
  }
  const mean = (key: "respect" | "recall") => perQuestion.reduce((sum, r) => sum + r[key], 0) / perQuestion.length;
  return { respect: mean("respect"), recall: mean("recall"), perQuestion };
}

/** Baseline: the ten places named by the most guides, whatever the question */
export const mostCited: Search = async () => [...venues].sort((a, b) => b.guides.length - a.guides.length).slice(0, K);

/** Baseline: the search field of the explorer, given the whole conversation */
export const byWords: Search = async (turns) =>
  venues
    .map((lieu) => ({ lieu, score: searchScore(lieu, turns.join(" ")) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ lieu }) => lieu)
    .slice(0, K);
