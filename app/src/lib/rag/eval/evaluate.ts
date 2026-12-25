import { readFileSync } from "fs";
import { join } from "path";
import { getGuide } from "@/lib/data/guide";
import { searchScore } from "@/lib/guide/search";
import { retrieveLieux } from "@/lib/rag/retriever";
import type { Now } from "@/lib/rag/when";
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

/** A question that names a day or a time (horaires.json) */
export interface TimedQuestion extends Question {
  readonly lang: "fr" | "en";
  /** Clock in Lyon when it is asked, "2027-01-13T15:00" */
  readonly now: string;
  /** Days meant, YYYY-MM-DD: any of them will do */
  readonly dates: readonly string[];
  /** Stretch of the day, in minutes from midnight, and how many of them the place has to be open */
  readonly from: number;
  readonly to: number;
  readonly need: number;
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

const timed = JSON.parse(readFileSync(join(process.cwd(), "src/lib/rag/eval/horaires.json"), "utf-8")) as {
  readonly now: string;
  readonly questions: readonly (Omit<TimedQuestion, "now"> & { readonly now?: string })[];
};
export const timedQuestions: readonly TimedQuestion[] = timed.questions.map((q) => ({ now: timed.now, ...q }));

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

/** "2027-01-13T15:00" → that day, at minute 900 */
export const clockOf = (now: string): Now => ({
  date: now.slice(0, 10),
  minute: Number(now.slice(11, 13)) * 60 + Number(now.slice(14)),
});

/** The search of the assistant, asked on an ordinary Wednesday: the scores must not depend on the day they are run. */
export const assistant: Search = async (turns) =>
  (await retrieveLieux(turns, { now: clockOf(timed.now) })).results.map((r) => r.lieu);

export const assistantTimed: TimedSearch = async (q) => {
  const { results } = await retrieveLieux(q.turns, { now: clockOf(q.now) });
  const fit = results.filter((r) => r.misses.length === 0);
  return { fit: fit.map((r) => r.lieu), unknown: fit.filter((r) => r.state === "unknown").map((r) => r.lieu) };
};

const WEEK = 7 * 1440;

/**
 * Is it open then, by the hours of its record? Counted minute by minute, on
 * purpose without the code of the search. Null when the record gives no hours.
 */
export function isOpenThen(l: Lieu, q: Pick<TimedQuestion, "dates" | "from" | "to" | "need">): boolean | null {
  const { ouvertures } = l;
  if (!ouvertures) return null;
  return q.dates.some((date) => {
    const midnight = ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) * 1440;
    let open = 0;
    for (let m = midnight + q.from; m < midnight + q.to; m++) {
      if (ouvertures.some(([a, b]) => [m - WEEK, m, m + WEEK].some((x) => x >= a && x < b))) open++;
    }
    return open >= q.need;
  });
}

/** What a search answers: the places it says fit, and among them those whose hours it says it does not know */
export type TimedSearch = (
  q: TimedQuestion
) => Promise<{ readonly fit: readonly Lieu[]; readonly unknown: readonly Lieu[] }>;

export interface TimedScores {
  /** Places given as fitting the request */
  readonly given: number;
  /** Among them, closed at that time by their own hours */
  readonly closed: number;
  /** Among them, without known hours and not said to be so */
  readonly unsaid: number;
  /** Mean of the places given that are open and relevant / min(10, those that exist), where some exist */
  readonly recall: number;
  readonly perQuestion: readonly { id: string; given: number; closed: number; unsaid: number; recall: number | null }[];
}

export async function evaluateTimed(search: TimedSearch, set: readonly TimedQuestion[]): Promise<TimedScores> {
  const perQuestion: { id: string; given: number; closed: number; unsaid: number; recall: number | null }[] = [];
  for (const q of set) {
    const { fit, unknown } = await search(q);
    const good = (l: Lieu) => isRelevant(l, q) && isOpenThen(l, q) === true;
    const exist = venues.filter(good).length;
    perQuestion.push({
      id: q.id,
      given: fit.length,
      closed: fit.filter((l) => isOpenThen(l, q) === false).length,
      unsaid: fit.filter((l) => isOpenThen(l, q) === null && !unknown.includes(l)).length,
      recall: exist > 0 ? fit.filter(good).length / Math.min(K, exist) : null,
    });
  }
  const sum = (key: "given" | "closed" | "unsaid") => perQuestion.reduce((n, r) => n + r[key], 0);
  const recalls = perQuestion.flatMap((r) => (r.recall === null ? [] : [r.recall]));
  return {
    given: sum("given"),
    closed: sum("closed"),
    unsaid: sum("unsaid"),
    recall: recalls.reduce((n, r) => n + r, 0) / recalls.length,
    perQuestion,
  };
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
