import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import type { Lieu } from "@/types";
import { ARRONDISSEMENTS, MUSIC_GENRES, PRICE_OPTIONS, toggleGenre } from "./filter-options";

const lieux = JSON.parse(
  readFileSync(join(process.cwd(), "..", "data", "merged-geocoded.json"), "utf-8")
) as Lieu[];

describe("toggleGenre", () => {
  it("adds a genre, then removes it", () => {
    expect(toggleGenre(null, "Jazz")).toBe("jazz");
    expect(toggleGenre("jazz", "Rock")).toBe("jazz,rock");
    expect(toggleGenre("jazz,rock", "Jazz")).toBe("rock");
    expect(toggleGenre("jazz", "Jazz")).toBeNull();
  });
});

describe("filter choices", () => {
  it("every choice matches at least one venue", () => {
    for (const genre of MUSIC_GENRES) {
      const found = lieux.some((l) => l.musique.some((m) => m.toLowerCase().includes(genre.toLowerCase())));
      expect(found, genre).toBe(true);
    }
    for (const price of PRICE_OPTIONS) {
      expect(lieux.some((l) => l.prix.fourchette === price), price).toBe(true);
    }
    for (const arr of ARRONDISSEMENTS) {
      expect(lieux.some((l) => l.arrondissement === arr), arr).toBe(true);
    }
  });
});
