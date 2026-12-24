import type { Coordonnees } from "@/types";
import { PLAN_HEIGHT, PLAN_WIDTH } from "./lyon-plan.data";

export { DISTRICTS, PLAN_HEIGHT, PLAN_WIDTH, RIVERS } from "./lyon-plan.data";
export type { PlanDistrict } from "./lyon-plan.data";

/** Where each district's label sits when its centre falls on a river or on dense dots. */
export const LABEL_SHIFT: Record<string, readonly [number, number]> = {
  "2e": [-4, 40],
  "5e": [-60, 0],
};

/** The town next door, east of the plan: named and clickable, its limits are not drawn. */
export const NEIGHBOUR = { id: "villeurbanne", name: "Villeurbanne", cx: 838, cy: 415, w: 200, h: 110 } as const;

// Same constants as scripts/build-lyon-plan.mjs, which draws the paths.
const WEST = 4.765;
const NORTH = 45.812;
const COS = Math.cos((45.757 * Math.PI) / 180);
const SCALE = 9884;

/** Position of a coordinate on the drawn plan, in plan units (about 11 m each). */
export function project({ lat, lng }: Coordonnees): { x: number; y: number } {
  return {
    x: Math.round((lng - WEST) * COS * SCALE * 10) / 10,
    y: Math.round((NORTH - lat) * SCALE * 10) / 10,
  };
}

/** Whether a coordinate falls inside the drawn plan. */
export function isOnPlan(coords: Coordonnees | null): coords is Coordonnees {
  if (!coords) return false;
  const { x, y } = project(coords);
  return x >= 0 && x <= PLAN_WIDTH && y >= 0 && y <= PLAN_HEIGHT;
}
