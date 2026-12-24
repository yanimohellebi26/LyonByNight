import type { Coordonnees } from "@/types";
import { DISTRICTS, NEIGHBOUR, isOnPlan, project } from "./lyon-plan";

/** A window on the drawn plan, in plan units. */
export interface PlanBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The nine districts, with the margins of the home page. */
export const CITY_BOX: PlanBox = { x: 40, y: 20, w: 900, h: 1000 };

/** The box around some plan positions, with a margin; never narrower than `min`. */
export function boxAround(
  points: readonly { readonly x: number; readonly y: number }[],
  { margin = 60, min = 240 }: { readonly margin?: number; readonly min?: number } = {}
): PlanBox {
  if (points.length === 0) return CITY_BOX;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [left, right] = [Math.min(...xs) - margin, Math.max(...xs) + margin];
  const [top, bottom] = [Math.min(...ys) - margin, Math.max(...ys) + margin];
  const w = Math.max(right - left, min);
  const h = Math.max(bottom - top, min);
  return { x: (left + right - w) / 2, y: (top + bottom - h) / 2, w, h };
}

/** The box that shows every located venue of a selection. */
export function boxOfVenues(
  venues: readonly { readonly coordonnees: Coordonnees | null }[],
  options?: { readonly margin?: number; readonly min?: number }
): PlanBox {
  return boxAround(
    venues.flatMap((v) => (isOnPlan(v.coordonnees) ? [project(v.coordonnees)] : [])),
    options
  );
}

/** The box of one district; the whole city when it is not one of the nine. */
export function boxOfDistrict(id: string | null): PlanBox {
  if (id === NEIGHBOUR.id) return { x: 640, y: 180, w: 320, h: 400 };
  const district = DISTRICTS.find((d) => d.id === id);
  if (!district) return CITY_BOX;
  const corners = [...district.d.matchAll(/([\d.]+) ([\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));
  return boxAround(corners, { margin: 24 });
}

/** The nearest point within `reach`, or null. */
export function nearest<T extends { readonly x: number; readonly y: number }>(
  points: readonly T[],
  x: number,
  y: number,
  reach: number
): T | null {
  let found: T | null = null;
  let best = reach * reach;
  for (const p of points) {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d <= best) {
      best = d;
      found = p;
    }
  }
  return found;
}
