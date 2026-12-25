/**
 * Records what the model writes for a few requests, so that the tests can check
 * it for free. BILLED: one call for each request, 15 at most. To run by hand
 * after changing the rules of lib/chat/prompt.ts or the model:
 *
 *   npm run eval:redaction
 *
 * It needs the key of the site (VERTEX_API_KEY or OPENAI_API_KEY) in app/.env.local.
 */
import { readFileSync, writeFileSync } from "fs";
import { generateText, type ModelMessage } from "ai";
import { LIMITS } from "@/lib/chat/answer";
import { faultsOf, promptVersion, shown, snapshot, takes, type Recording } from "@/lib/chat/eval/redaction";
import { fallbackFor, refsOf } from "@/lib/chat/fallback";
import { getChatModels } from "@/lib/chat/models";
import { languageOf, systemPrompt } from "@/lib/chat/prompt";
import { citedIn, prepare } from "@/lib/rag/assistant";
import { clockFor, demands } from "@/lib/rag/eval/demandes";

/** One request at least of each kind; none of those kept aside. */
const CHOSEN = ["a04", "a13", "a25", "a41", "a49", "a52", "a54", "a57", "a69", "a72", "a73", "a75", "a77", "e02", "e10"];
const FILE = "src/lib/chat/eval/enregistrements.json";

async function main() {
  const [model] = getChatModels();
  if (!model) {
    console.error("Aucune clé : rien n'a été enregistré.");
    process.exitCode = 1;
    return;
  }
  const reponses: Recording[] = [];
  for (const demand of CHOSEN.flatMap((id) => demands.find((d) => d.id === id && d.split === "dev") ?? [])) {
    // Only the last message is sent to the model: the earlier answers are those the search would give.
    const now = clockFor(demand);
    const turns: { text: string; cited: readonly string[] }[] = [];
    const messages: ModelMessage[] = [];
    let earlier = "";
    let found = await prepare([{ text: demand.turns[0] }], now);
    for (const [i, text] of demand.turns.entries()) {
      if (i > 0) messages.push({ role: "assistant", content: earlier });
      turns.push({ text, cited: citedIn(earlier) });
      messages.push({ role: "user", content: text });
      found = await prepare(turns, now);
      earlier = fallbackFor(found, "fr");
    }
    const last = demand.turns[demand.turns.length - 1];
    const langue = languageOf(last, "fr");
    const { text: reponse } = await generateText({
      model: model.model,
      providerOptions: model.providerOptions,
      system: systemPrompt(found.context, langue),
      messages,
      temperature: 0.3,
      maxOutputTokens: LIMITS.maxOutputTokens,
      maxRetries: 0,
    });
    const recording: Recording = {
      demande: demand.turns.join(" >> "),
      langue,
      ...snapshot(found, refsOf(found, turns.flatMap((t) => t.cited))),
      fallback: fallbackFor(found, langue),
      reponse,
    };
    reponses.push(recording);
    console.log(`${demand.id}  brut : ${faultsOf(recording, reponse).join(", ") || "rien"}  affiché : ${faultsOf(recording, shown(recording)).join(", ") || "rien"}`);
  }
  // The answers of before stay, to compare.
  const consigne = promptVersion();
  const kept = takes().filter((t) => t.consigne !== consigne);
  const all = [...kept, { consigne, modele: model.name, le: new Date().toISOString().slice(0, 10), reponses }];
  writeFileSync(FILE, `${JSON.stringify(all, null, 1)}\n`);
  console.log(`${reponses.length} réponses dans ${FILE} (${readFileSync(FILE, "utf-8").length} caractères)`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
