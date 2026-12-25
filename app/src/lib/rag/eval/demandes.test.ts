import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { demandSets, demands, evaluateDemands, siteAssistant, type DemandScores } from "@/lib/rag/eval/demandes";

/**
 * Requests as people type them, on what is given to the model: no key, no call.
 * The floors leave room for the places and events of the week to change.
 */
const readme = readFileSync(join(process.cwd(), "..", "README.md"), "utf-8").replaceAll("**", "");
const names = Object.keys(demandSets) as (keyof typeof demandSets)[];
const scores = new Map<string, Promise<DemandScores>>();
const scoreOf = (name: keyof typeof demandSets) => {
  if (!scores.has(name)) scores.set(name, evaluateDemands(siteAssistant, demandSets[name]));
  return scores.get(name)!;
};

// Every request searches the whole guide, some of them twice: seconds when the machine is busy.
describe("requests as people type them", { timeout: 60_000 }, () => {
  it("are many, each once, with a part kept aside", () => {
    expect(demands.length).toBeGreaterThanOrEqual(150);
    expect(new Set(demands.map((d) => d.id)).size).toBe(demands.length);
    expect(demandSets["Gardées de côté"].length).toBeGreaterThanOrEqual(40);
  });

  it.each(names)("%s: nine in ten are answered with the right things", async (name) => {
    const { juste, echec, wronglyClaimed, each } = await scoreOf(name);
    expect(juste / each.length).toBeGreaterThanOrEqual(0.88);
    expect(echec / each.length).toBeLessThanOrEqual(0.06);
    // Said to be right and wrong: the worst of errors.
    expect(wronglyClaimed / each.length).toBeLessThanOrEqual(0.08);
  });

  it("no kind of request is left behind", async () => {
    const all = (await Promise.all(names.map(scoreOf))).flatMap((s) => s.each);
    const groups = Map.groupBy(all, (j) => j.group);
    const weak = [...groups].filter(([, set]) => set.length >= 4 && set.filter((j) => j.verdict === "juste").length / set.length < 0.75);
    expect(weak.map(([group, set]) => `${group}: ${set.filter((j) => j.verdict !== "juste").map((j) => j.id)}`)).toEqual([]);
  });

  it.skipIf(process.env.COLLECTE).each(names)("the README gives the measured scores of: %s", async (name) => {
    const { juste, partiel, echec, wronglyClaimed, each } = await scoreOf(name);
    expect(readme).toContain(`| ${name}, aujourd'hui | ${each.length} | ${juste} | ${partiel} | ${echec} | ${wronglyClaimed} |`);
  });
});
