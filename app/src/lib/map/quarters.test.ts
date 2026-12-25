import { describe, expect, it } from "vitest";
import type { LieuPoint } from "@/types/guide";
import { QUARTERS, countQuarters, quarterMarks, quarterOf } from "./quarters";

const at = (lat: number, lng: number, i = 0) =>
  ({
    id: `${lat}-${lng}-${i}`,
    nom: "x",
    slug: "x",
    univers: "sortir",
    genre: "bar",
    zone: null,
    coordonnees: { lat, lng },
  }) as LieuPoint;

describe("quarters of the map", () => {
  it.each([
    ["Le Sucre", 45.7369, 4.8152, "confluence"],
    ["Cathédrale Saint-Jean", 45.7607, 4.8272, "vieux-lyon"],
    ["Gare de la Part-Dieu", 45.7605, 4.8596, "part-dieu"],
    ["Place Bellecour", 45.7577, 4.8321, "bellecour"],
    ["Mur des Canuts", 45.7781, 4.8281, "croix-rousse"],
  ])("puts %s where people say it is", (_, lat, lng, id) => {
    expect(quarterOf({ lat, lng }).id).toBe(id);
  });

  it("keeps every place, however far the map is zoomed out", () => {
    const places = QUARTERS.flatMap((q, i) => Array.from({ length: i + 1 }, (_, n) => at(q.lat, q.lng, n)));
    const counts = countQuarters(places);
    for (const zoom of [9, 11, 12, 13, 15]) {
      expect(quarterMarks(counts, zoom).reduce((n, m) => n + m.count, 0)).toBe(places.length);
    }
    expect(quarterMarks(counts, 15)).toHaveLength(QUARTERS.length);
    expect(quarterMarks(counts, 11).length).toBeLessThan(QUARTERS.length);
  });
});
