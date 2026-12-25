import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { getDataFilePath } from "@/lib/utils/data-path";
import { descriptionIn } from "./descriptions";
import { getGuide, getLieu } from "./guide";

const texts = JSON.parse(readFileSync(getDataFilePath("descriptions-en.json"), "utf-8")) as Record<string, string>;
/** A must-see has its own sentence in both languages, shown in place of the description. */
const shown = () => getGuide().flatMap((l) => (l.description && !l.visite?.pourquoi.en ? [l.description] : []));

describe("descriptions in English", () => {
  it("gives the translation on an English page, the source everywhere else", () => {
    const french = getLieu("le-periscope")!.description!;
    expect(descriptionIn(french, "fr")).toEqual({ text: french, translated: false });
    expect(descriptionIn(french, "en")).toMatchObject({ translated: true, text: expect.stringMatching(/^Le Périscope is /) });
  });

  it("drops a translation as soon as the French changes", () => {
    const french = `${getLieu("le-periscope")!.description!} Fermé en août.`;
    expect(descriptionIn(french, "en")).toEqual({ text: french, translated: false });
    expect(descriptionIn("constructor", "en").translated).toBe(false);
  });

  // The collection brings new places: their French is shown until someone translates it.
  it.skipIf(process.env.COLLECTE)("covers nearly every description shown", () => {
    const all = shown();
    expect(all.filter((d) => texts[d]).length / all.length).toBeGreaterThan(0.95);
  });

  it("adds no figure of its own and keeps the cut of the source", () => {
    // Years and measures. Centuries ("XVe") and times ("21h30") are written another way in English.
    const figures = (t: string) => (t.replace(/(?<=\d)[ \u202f\u00a0,](?=\d{3})/g, "").match(/\d{3,}/g) ?? []).filter((n) => !/^19\d0$/.test(n)).sort();
    for (const [french, english] of Object.entries(texts)) {
      expect(figures(english), english).toEqual(figures(french));
      expect(english.endsWith("…"), english).toBe(french.trimEnd().endsWith("…"));
    }
  });
});
