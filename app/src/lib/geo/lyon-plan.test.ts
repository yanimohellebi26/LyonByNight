import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { DISTRICTS, isOnPlan, project } from "./lyon-plan";
import { getDataFilePath } from "@/lib/utils/data-path";
import { QUARTIERS } from "@/lib/quartiers";
import type { Lieu } from "@/types";

/** Ray casting on the straight-line paths written by build-lyon-plan.mjs. */
function contains(d: string, { x, y }: { x: number; y: number }): boolean {
  let inside = false;
  for (const ring of d.split("M").filter(Boolean)) {
    const pts = ring.replace("Z", "").split("L").map((p) => p.split(" ").map(Number));
    pts.forEach(([ax, ay], i) => {
      const [bx, by] = pts[(i + 1) % pts.length];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    });
  }
  return inside;
}

const lieux = JSON.parse(readFileSync(getDataFilePath("merged-geocoded.json"), "utf-8")) as Lieu[];

describe("plan of Lyon", () => {
  it("draws the nine districts", () => {
    expect(DISTRICTS.map((d) => d.id)).toEqual(["1er", "2e", "3e", "4e", "5e", "6e", "7e", "8e", "9e"]);
  });

  it("places a known landmark in its district", () => {
    const bellecour = project({ lat: 45.7578, lng: 4.832 });
    expect(contains(DISTRICTS[1].d, bellecour)).toBe(true);
    expect(contains(DISTRICTS[6].d, bellecour)).toBe(false);
  });

  it("puts nearly all geocoded venues inside the district on their record", () => {
    const placed = lieux.filter((l) => isOnPlan(l.coordonnees) && DISTRICTS.some((d) => d.id === l.arrondissement));
    const right = placed.filter((l) =>
      contains(DISTRICTS.find((d) => d.id === l.arrondissement)!.d, project(l.coordonnees!))
    );
    expect(placed.length).toBeGreaterThan(700);
    expect(right.length / placed.length).toBeGreaterThan(0.9);
  });
});

describe("district photos", () => {
  it.each(QUARTIERS.map((q) => [q.id, q] as const))("%s has a file per theme, an author and a licence", (_, q) => {
    for (const theme of ["jour", "nuit"]) {
      expect(existsSync(join(process.cwd(), "public/images/quartiers", `${q.id}-${theme}.webp`))).toBe(true);
    }
    expect(q.credit.author).not.toBe("");
    expect(q.credit.license).toMatch(/^CC /);
    expect(q.credit.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  });
});
