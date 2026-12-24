/**
 * Scores the assistant's search on the annotated questions.
 * No API key, no network, a few seconds:
 *
 *   npm run eval:rag            dev questions only (use this while tuning)
 *   npm run eval:rag -- --all   dev and held-out test questions
 *   npm run eval:rag -- --detail   one line per question for the current search
 */
import { byWords, evaluate, mostCited, questions, type Search } from "@/lib/rag/eval/evaluate";
import { retrieveLieux } from "@/lib/rag/retriever";

const searches: Record<string, Search> = {
  "Lieux les plus cités (référence)": mostCited,
  "Champ de recherche d'Explorer (référence)": byWords,
  Assistant: async (turns) => (await retrieveLieux(turns)).results.map((r) => r.lieu),
};

const pct = (x: number) => `${(100 * x).toFixed(0)} %`.padStart(6);

async function main() {
  const splits = process.argv.includes("--all") ? (["dev", "test"] as const) : (["dev"] as const);
  for (const split of splits) {
    const set = questions.filter((q) => q.split === split);
    console.log(`\n${split} (${set.length} questions)`);
    console.log(`${"".padEnd(42)} contraintes respectées | rappel à 10`);
    for (const [name, search] of Object.entries(searches)) {
      const s = await evaluate(search, set);
      console.log(`${name.padEnd(42)} ${pct(s.respect).padStart(22)} | ${pct(s.recall)}`);
      if (process.argv.includes("--detail") && search === Object.values(searches).at(-1)) {
        for (const r of s.perQuestion) {
          console.log(
            `   ${r.id}  respect ${pct(r.respect)}  rappel ${pct(r.recall)}  (${r.relevant} lieux pertinents)`
          );
        }
      }
    }
  }
}

main();
