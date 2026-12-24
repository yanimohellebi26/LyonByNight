import { describe, expect, it } from "vitest";
import { keywordPattern, normalizeText } from "./keywords";

describe("keywordPattern", () => {
  const matches = (keyword: string, text: string) => keywordPattern(keyword).test(normalizeText(text));

  it("matches whole words, singular or plural, without accents", () => {
    expect(matches("vin", "Vins nature")).toBe(true);
    expect(matches("bar à vin", "Bars à vins")).toBe(true);
    expect(matches("théâtre", "spectacles de theatre")).toBe(true);
    expect(matches("club", "club/bar")).toBe(true);
  });

  it("does not match inside another word", () => {
    expect(matches("vin", "vinyles")).toBe(false);
    expect(matches("expo", "exposé plein sud")).toBe(false);
  });
});
