import { existsSync, readFileSync } from "fs";
import { getDataFilePath } from "@/lib/utils/data-path";
import { DEFAULTS } from "./address";
import { generateTrip } from "./generate";
import { loadPlaces } from "./load";
import { PRESETS, type PresetId } from "./presets";
import type { Choices, Stop } from "./types";

type Days = readonly (readonly Stop[])[];

/** The trips /visiter opens with. They only change with the guide's data. */
export interface ReadyTrips {
  /** The one shown before any choice. */
  readonly first: Days;
  readonly presets: readonly { readonly id: PresetId; readonly choices: Choices; readonly days: Days }[];
}

export const READY_FILE = "parcours-prets.json";

export function makeReadyTrips(locale: string): ReadyTrips {
  const places = loadPlaces(locale);
  return {
    first: generateTrip(places, DEFAULTS),
    presets: PRESETS.map((p) => ({ id: p.id, choices: p.choices, days: generateTrip(places, p.choices) })),
  };
}

const kept = new Map<string, ReadyTrips>();

/**
 * Written by the build (scripts/parcours-prets.ts): working them out takes about a second, which the first
 * visitor of each server would wait for. Outside production they follow the code at once.
 */
export function readyTrips(locale: string): ReadyTrips {
  let trips = kept.get(locale);
  if (!trips) {
    const path = getDataFilePath(READY_FILE);
    const written =
      process.env.NODE_ENV === "production" && existsSync(path)
        ? (JSON.parse(readFileSync(path, "utf-8")) as Record<string, ReadyTrips>)[locale]
        : undefined;
    trips = written ?? makeReadyTrips(locale);
    kept.set(locale, trips);
  }
  return trips;
}
