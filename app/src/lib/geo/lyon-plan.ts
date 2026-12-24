import type { Coordonnees } from "@/types";
import { PLAN_HEIGHT, PLAN_WIDTH } from "./lyon-plan.data";

export { DISTRICTS, PLAN_HEIGHT, PLAN_WIDTH, RIVERS } from "./lyon-plan.data";
export type { PlanDistrict } from "./lyon-plan.data";

/** Where each district's label sits when its centre falls on a river or on dense dots. */
export const LABEL_SHIFT: Record<string, readonly [number, number]> = {
  "2e": [-4, 40],
  "5e": [-60, 0],
};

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

/**
 * Centres given by scripts/geocode-addresses.ts to the venues whose address is
 * only "Lyon 2e": they say the district, not a place.
 */
const DISTRICT_CENTRES = new Set([
  "45.7676,4.8344",
  "45.753,4.828",
  "45.758,4.85",
  "45.776,4.828",
  "45.759,4.821",
  "45.768,4.853",
  "45.746,4.84",
  "45.735,4.864",
  "45.778,4.805",
]);

/** Whether a coordinate is the position of a place, on the drawn plan. */
export function isPlaced(coords: Coordonnees | null): coords is Coordonnees {
  return isOnPlan(coords) && !DISTRICT_CENTRES.has(`${coords.lat},${coords.lng}`);
}
