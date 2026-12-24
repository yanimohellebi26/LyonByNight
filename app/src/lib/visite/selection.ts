import { DEFAULTS, type Trip } from "./address";
import { reorderDay } from "./generate";
import type { Choices, Place } from "./types";

/** As many as the map lets the visitor pick. */
export const MAX_CHOSEN = 8;
/** Beyond that, a selection takes two days. */
const ONE_DAY = 5;

/** `?lieux=slug,slug`, from the map: the slugs, without repeats. */
export const readSelection = (value: string | null): string[] =>
  [...new Set((value ?? "").split(",").filter(Boolean))].slice(0, MAX_CHOSEN);

/** The places picked on the map as a trip: these and no others, in an order that holds, all kept. */
export function tripOf(places: readonly Place[], ids: readonly string[]): Trip {
  const choices: Choices = { ...DEFAULTS, duration: ids.length > ONE_DAY ? "weekend" : "jour" };
  const order = reorderDay(places, ids, choices, 0);
  const half = Math.ceil(order.length / 2);
  const days =
    choices.duration === "jour"
      ? [order]
      : [order.slice(0, half), order.slice(half)].map((day, i) => reorderDay(places, day, choices, i));
  return { choices, days: days.map((day) => day.map((id) => ({ id, locked: true }))), removed: [] };
}
