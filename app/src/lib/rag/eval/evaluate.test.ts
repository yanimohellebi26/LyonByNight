import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { evaluate, isRelevant, questions, topRated, venues, type Search } from "@/lib/rag/eval/evaluate";
import { retrieveLieux } from "@/lib/rag/retriever";
import { retrieveLieux as retrieveV1 } from "@/lib/rag/eval/retriever-v1";

const searches: Record<string, Search> = {
  "Tri par note (référence)": topRated,
  "Avant correctif": (turns) => retrieveV1(turns[turns.length - 1], { limit: 10, minScore: 2 }),
  "Après correctif": async (turns) => (await retrieveLieux(turns)).results.map((r) => r.lieu),
};
const pct = (x: number) => `${(100 * x).toFixed(0)} %`;

describe("assistant search evaluation", () => {
  it("has at least 40 questions, a held-out part, and a relevant venue for each", () => {
    expect(questions.length).toBeGreaterThanOrEqual(40);
    expect(questions.filter((q) => q.split === "test").length).toBeGreaterThanOrEqual(15);
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    const impossible = questions.filter((q) => !venues.some((l) => isRelevant(l, q)));
    expect(impossible.map((q) => q.id)).toEqual([]);
  });

  it.each(Object.keys(searches))("the README gives the measured scores of: %s", async (name) => {
    const dev = await evaluate(searches[name], questions.filter((q) => q.split === "dev"));
    const test = await evaluate(searches[name], questions.filter((q) => q.split === "test"));
    const row = `| ${name} | ${[dev.respect, dev.recall, test.respect, test.recall].map(pct).join(" | ")} |`;
    const readme = readFileSync(join(process.cwd(), "..", "README.md"), "utf-8").replaceAll("**", "");
    expect(readme).toContain(row);
  });
});
