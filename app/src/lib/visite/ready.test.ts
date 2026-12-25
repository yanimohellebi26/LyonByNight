import { describe, expect, it } from "vitest";
import { DEFAULTS } from "./address";
import { generateTrip } from "./generate";
import { loadPlaces } from "./load";
import { PRESETS } from "./presets";
import { makeReadyTrips } from "./ready";

describe("the trips /visiter opens with", () => {
  it.each(["fr", "en"])("are those of the generator, once written and read again (%s)", (locale) => {
    const trips = JSON.parse(JSON.stringify(makeReadyTrips(locale)));
    const places = loadPlaces(locale);
    expect(trips.first).toEqual(generateTrip(places, DEFAULTS, { locked: [], removed: [] }));
    expect(trips.presets.map((p: { id: string }) => p.id)).toEqual(PRESETS.map((p) => p.id));
    for (const p of trips.presets) expect(p.days.flat().length).toBeGreaterThan(0);
  }, 20_000);
});
