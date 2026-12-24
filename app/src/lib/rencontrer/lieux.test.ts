import { expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import fr from "../../../messages/fr.json";
import { RAISONS, lieuxPourParler, raisonsDe } from "./lieux";

it("gives a reason and a source for every place where one talks easily", () => {
  const lieux = lieuxPourParler(getGuide());
  expect(lieux.length).toBeGreaterThanOrEqual(10);
  for (const { lieu, raisons } of lieux) {
    expect(raisons.length, lieu.slug).toBeGreaterThan(0);
    expect(lieu.guides.every((g) => g.url.startsWith("https://") || g.url.startsWith("http://")), lieu.slug).toBe(true);
  }
});

it("reads the words of the sources, not the name", () => {
  expect(raisonsDe({ genres: ["bar"], ambiance: [] })).toEqual([]);
  expect(raisonsDe({ genres: ["jeux"], ambiance: ["karaoké"] })).toEqual(["jeux", "karaoke"]);
  expect(Object.keys(fr.meet.why)).toEqual([...RAISONS]);
});
