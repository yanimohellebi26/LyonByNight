import { describe, expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import { packPoint, unpackPoint } from "@/lib/guide/filters";
import { CITY_BOX } from "@/lib/geo/plan-view";
import { circle, clusterIndex, zoomOfBox } from "./clusters";

const places = getGuide().map((l) => unpackPoint(packPoint(l)));
const index = clusterIndex(places);

describe("groups on the map", () => {
  it("counts every place once, whatever the zoom", () => {
    for (const zoom of [10, 13, 16]) {
      const total = index.marks(zoom).reduce((sum, m) => sum + (m.kind === "group" ? m.count : 1), 0);
      expect(total).toBe(places.length);
    }
  });

  it("keeps the whole city readable, and opens a group into its places", () => {
    const marks = index.marks(12);
    expect(marks.length).toBeLessThan(200);
    const group = marks.find((m) => m.kind === "group")!;
    expect(index.members(group.kind === "group" ? group.id : 0)).toHaveLength(group.kind === "group" ? group.count : 0);
  });

  it("gives the plan the zoom of the street map", () => {
    expect(zoomOfBox(CITY_BOX)).toBeGreaterThan(11);
    expect(zoomOfBox(CITY_BOX)).toBeLessThan(14);
    expect(zoomOfBox({ ...CITY_BOX, w: CITY_BOX.w / 2 })).toBeCloseTo(zoomOfBox(CITY_BOX) + 1);
  });

  it("draws a circle of the right size", () => {
    const ring = circle({ lat: 45.76, lng: 4.83 }, 1).geometry.coordinates[0];
    expect((ring[16][1] - 45.76) * 111.32).toBeCloseTo(1);
  });
});
