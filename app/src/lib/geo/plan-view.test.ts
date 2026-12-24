import { describe, expect, it } from "vitest";
import { isOnPlan, project } from "./lyon-plan";
import { boxAround, boxOfDistrict, boxOfVenues, CITY_BOX, nearest } from "./plan-view";
import { distanceBetween, formatDistance, orderStops, routeLength } from "./route";
import type { LieuType } from "@/types";

const at = (id: string, lat: number, lng: number, type: LieuType = "bar") => ({ id, type, coordonnees: { lat, lng } });

describe("windows on the plan", () => {
  it("shows the city by default and zooms on a district", () => {
    expect(boxOfDistrict(null)).toEqual(CITY_BOX);
    const first = boxOfDistrict("1er");
    expect(first.w).toBeLessThan(CITY_BOX.w / 3);
    expect(first.x).toBeGreaterThan(CITY_BOX.x);
  });

  it("keeps every point inside, and does not zoom in too far on one", () => {
    const box = boxAround(
      [
        { x: 100, y: 100 },
        { x: 500, y: 200 },
      ],
      { margin: 50, min: 100 }
    );
    expect(box).toEqual({ x: 50, y: 50, w: 500, h: 200 });
    expect(boxAround([{ x: 100, y: 100 }], { min: 240 }).w).toBe(240);
    expect(boxOfVenues([{ coordonnees: null }])).toEqual(CITY_BOX);
  });

  it("finds the nearest point within reach only", () => {
    const points = [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 10, y: 0 },
    ];
    expect(nearest(points, 7, 0, 5)?.id).toBe("b");
    expect(nearest(points, 50, 0, 5)).toBeNull();
  });
});

describe("the evening as a route", () => {
  const a = at("a", 45.76, 4.83);
  const b = at("b", 45.77, 4.83);
  const c = at("c", 45.78, 4.83);

  it("orders the bars by the shortest path, clubs after them", () => {
    expect(orderStops([a, c, b]).map((s) => s.id)).toEqual(["a", "b", "c"]);
    expect(
      orderStops([at("club", 45.765, 4.83, "club"), c, b])
        .map((s) => s.id)
        .at(-1)
    ).toBe("club");
  });

  it("keeps venues without a position, at the end", () => {
    const lost = { id: "x", type: "bar" as const, coordonnees: null };
    expect(orderStops([lost, a]).map((s) => s.id)).toEqual(["a", "x"]);
    expect(routeLength([a, lost])).toBe(0);
  });

  it("writes distances in metres, then in kilometres", () => {
    expect(formatDistance(0.423, "fr")).toBe("420\u00a0m");
    expect(formatDistance(1.26, "fr")).toBe("1,3\u00a0km");
    expect(formatDistance(1.26, "en")).toBe("1.3\u00a0km");
  });
});

describe("the plan and the town next door", () => {
  it("shows Villeurbanne, and no window for a place that is not known", () => {
    const box = boxOfDistrict("villeurbanne");
    const { x, y } = project({ lat: 45.7672, lng: 4.8801 }); // its town hall
    expect(x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h).toBe(true);
    expect(boxOfDistrict("10e")).toEqual(CITY_BOX);
    expect(isOnPlan({ lat: 45.9, lng: 4.8 })).toBe(false);
  });
});
