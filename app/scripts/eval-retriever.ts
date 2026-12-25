/**
 * Scores what the assistant gives to the model, on the annotated questions and
 * on requests as people type them.
 * No API key, no network, a few seconds:
 *
 *   npm run eval:rag            dev questions only (use this while tuning)
 *   npm run eval:rag -- --all   dev and held-out test questions
 *   npm run eval:rag -- --detail   one line per question for the current search
 */
import {
  assistant,
  assistantTimed,
  byWords,
  evaluate,
  evaluateTimed,
  mostCited,
  questions,
  timedQuestions,
  type Search,
} from "@/lib/rag/eval/evaluate";
import { demandSets, evaluateDemands, siteAssistant } from "@/lib/rag/eval/demandes";

const searches: Record<string, Search> = {
  "Lieux les plus cités (référence)": mostCited,
  "Champ de recherche d'Explorer (référence)": byWords,
  Assistant: assistant,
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

    const timedSet = timedQuestions.filter((q) => q.split === split);
    const t = await evaluateTimed(assistantTimed, timedSet);
    console.log(`\n${split}, avec un jour ou une heure (${timedSet.length} questions)`);
    console.log(`  lieux proposés : ${t.given}, dont fermés à ce moment : ${t.closed}, sans horaires et sans le dire : ${t.unsaid}`);
    console.log(`  rappel à 10 : ${pct(t.recall).trim()}`);
    if (process.argv.includes("--detail")) {
      for (const r of t.perQuestion) {
        console.log(`   ${r.id}  proposés ${r.given}  fermés ${r.closed}  rappel ${r.recall === null ? "-" : pct(r.recall)}`);
      }
    }

    const requests = demandSets[split === "dev" ? "Mise au point" : "Gardées de côté"];
    const d = await evaluateDemands(siteAssistant, requests);
    console.log(`\n${split}, demandes telles qu'on les tape (${requests.length})`);
    console.log(`  justes ${d.juste}, en partie ${d.partiel}, ratées ${d.echec}, lieux donnés à tort comme convenant ${d.wronglyClaimed}`);
    if (process.argv.includes("--detail")) {
      for (const j of d.each.filter((x) => x.verdict !== "juste")) {
        console.log(`   ${j.id} ${j.verdict.padEnd(7)} ${requests.find((r) => r.id === j.id)!.turns.join(" >> ")}`);
      }
    }
  }
}

main();
