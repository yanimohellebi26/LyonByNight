import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import {
  assistant,
  assistantTimed,
  byWords,
  clockOf,
  evaluate,
  evaluateTimed,
  isRelevant,
  mostCited,
  questions,
  timedQuestions,
  venues,
  type Search,
} from "@/lib/rag/eval/evaluate";
import { parseConversation } from "@/lib/rag/query";

const searches: Record<string, Search> = {
  "Lieux les plus cités (référence)": mostCited,
  "Champ de recherche d'Explorer (référence)": byWords,
  Assistant: assistant,
};
const readme = readFileSync(join(process.cwd(), "..", "README.md"), "utf-8").replaceAll("**", "");
const pct = (x: number) => `${(100 * x).toFixed(0)} %`;

describe("assistant search evaluation", () => {
  it("has at least 60 questions, a held-out part, and a relevant place for each", () => {
    expect(questions.length).toBeGreaterThanOrEqual(60);
    expect(questions.filter((q) => q.split === "test").length).toBeGreaterThanOrEqual(25);
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    const impossible = questions.filter((q) => !venues.some((l) => isRelevant(l, q)));
    expect(impossible.map((q) => q.id)).toEqual([]);
  });

  const scoresOf = async (search: Search) => {
    const [dev, test] = await Promise.all(
      (["dev", "test"] as const).map((split) => evaluate(search, questions.filter((q) => q.split === split)))
    );
    return [dev.respect, dev.recall, test.respect, test.recall];
  };

  it("keeps the assistant above its floor, whatever the data of the week", async () => {
    for (const score of await scoresOf(assistant)) expect(score).toBeGreaterThanOrEqual(0.9);
  });

  // The figures of the README belong to the code: the weekly collection (COLLECTE=1) changes the places,
  // and must not be refused for one point. After it: npm run eval:rag -- --all, and copy the figures.
  it.skipIf(process.env.COLLECTE).each(Object.keys(searches))("the README gives the measured scores of: %s", async (name) => {
    const row = `| ${name} | ${(await scoresOf(searches[name])).map(pct).join(" | ")} |`;
    expect(readme).toContain(row);
  });
});

describe("questions with a day or a time", () => {
  it("is asked in French and in English, half of them held out", () => {
    const count = (key: "lang" | "split", value: string) => timedQuestions.filter((q) => q[key] === value).length;
    expect(count("lang", "fr")).toBeGreaterThanOrEqual(15);
    expect(count("lang", "en")).toBeGreaterThanOrEqual(14);
    expect(count("split", "test")).toBeGreaterThanOrEqual(15);
    expect(new Set(timedQuestions.map((q) => q.id)).size).toBe(timedQuestions.length);
  });

  it.each(timedQuestions.map((q) => [q.turns.join(" / "), q] as const))("reads the day and the time of: %s", (_, q) => {
    const now = clockOf(q.now);
    const { dates, moment } = parseConversation(q.turns, now).when ?? {};
    const { from: start = 480, to = 1680, need = 60 } = moment ?? {};
    // Of an afternoon already begun, only the rest was annotated.
    const from = dates?.[0] === now.date ? Math.max(start, now.minute) : start;
    expect({ dates, from, to, need }).toEqual({ dates: q.dates, from: q.from, to: q.to, need: q.need });
  });

  it("never gives as fitting a place closed at that time, nor hides that its hours are unknown", async () => {
    const { given, closed, unsaid, recall } = await evaluateTimed(assistantTimed, timedQuestions);
    expect(given).toBeGreaterThan(200);
    expect({ closed, unsaid }).toEqual({ closed: 0, unsaid: 0 });
    expect(recall).toBeGreaterThanOrEqual(0.9);
  });
});
