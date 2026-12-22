import { readFileSync } from "fs";
import { join } from "path";
import type { Lieu } from "@/types";

/** One annotated question. Every field that is present is a constraint. */
export interface Question {
  readonly id: string;
  readonly split: "dev" | "test";
  /** User messages, oldest first; the last one is the question to answer */
  readonly turns: readonly string[];
  readonly type?: string;
  readonly arrondissement?: readonly string[];
  readonly prix?: readonly string[];
  readonly theme?: string;
}

interface QuestionFile {
  readonly themes: Record<string, string>;
  readonly questions: readonly Question[];
}

/** A search under test: user messages in, venues out (best first) */
export type Search = (turns: readonly string[]) => Promise<readonly Lieu[]>;

export interface Scores {
  /** Mean share of the returned venues that meet every constraint (0 if none returned) */
  readonly respect: number;
  /** Mean of relevant venues returned / min(10, relevant venues that exist) */
  readonly recall: number;
  readonly perQuestion: readonly { id: string; respect: number; recall: number; relevant: number }[];
}

const K = 10;

const file = JSON.parse(
  readFileSync(join(process.cwd(), "src/lib/rag/eval/questions.json"), "utf-8")
) as QuestionFile;

export const questions = file.questions;

export const venues = JSON.parse(
  readFileSync(join(process.cwd(), "..", "data", "merged-geocoded.json"), "utf-8")
) as Lieu[];

function plain(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** What the venue says about itself; category names that lump kinds together are left out */
function venueText(l: Lieu): string {
  const category = l.categorie.includes("&") ? "" : l.categorie;
  return plain([l.nom, category, ...l.sous_categories, ...l.musique, ...l.specificites, l.description].join(" | "));
}

/** Does this venue meet every constraint of the question? Independent of the search code. */
export function isRelevant(l: Lieu, q: Question): boolean {
  if (q.type && l.type !== q.type) return false;
  if (q.arrondissement && !q.arrondissement.includes(l.arrondissement ?? "")) return false;
  if (q.prix && !q.prix.includes(l.prix.fourchette)) return false;
  if (q.theme && !new RegExp(file.themes[q.theme]).test(venueText(l))) return false;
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
  const mean = (key: "respect" | "recall") =>
    perQuestion.reduce((sum, r) => sum + r[key], 0) / perQuestion.length;
  return { respect: mean("respect"), recall: mean("recall"), perQuestion };
}

/** Baseline: the ten best-rated venues, whatever the question */
export const topRated: Search = async () =>
  [...venues].sort((a, b) => (b.note ?? 0) - (a.note ?? 0)).slice(0, K);
