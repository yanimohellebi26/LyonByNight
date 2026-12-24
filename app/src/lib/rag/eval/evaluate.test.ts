import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { byWords, evaluate, isRelevant, mostCited, questions, venues, type Search } from "@/lib/rag/eval/evaluate";
import { retrieveLieux } from "@/lib/rag/retriever";

const searches: Record<string, Search> = {
  "Lieux les plus cités (référence)": mostCited,
  "Champ de recherche d'Explorer (référence)": byWords,
  Assistant: async (turns) => (await retrieveLieux(turns)).results.map((r) => r.lieu),
};
const pct = (x: number) => `${(100 * x).toFixed(0)} %`;

describe("assistant search evaluation", () => {
  it("has at least 60 questions, a held-out part, and a relevant place for each", () => {
    expect(questions.length).toBeGreaterThanOrEqual(60);
    expect(questions.filter((q) => q.split === "test").length).toBeGreaterThanOrEqual(25);
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    const impossible = questions.filter((q) => !venues.some((l) => isRelevant(l, q)));
    expect(impossible.map((q) => q.id)).toEqual([]);
  });

  // After a change of data: npm run eval:rag -- --all, and copy the figures.
  it.each(Object.keys(searches))("the README gives the measured scores of: %s", async (name) => {
    const dev = await evaluate(
      searches[name],
      questions.filter((q) => q.split === "dev")
    );
    const test = await evaluate(
      searches[name],
      questions.filter((q) => q.split === "test")
    );
    const row = `| ${name} | ${[dev.respect, dev.recall, test.respect, test.recall].map(pct).join(" | ")} |`;
    const readme = readFileSync(join(process.cwd(), "..", "README.md"), "utf-8").replaceAll("**", "");
    expect(readme).toContain(row);
  });
});
