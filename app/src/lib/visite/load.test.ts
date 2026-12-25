import { describe, expect, it } from "vitest";
import { DEFAULTS } from "./address";
import { generateTrip } from "./generate";
import { loadPlaces } from "./load";

describe("the places of a trip", () => {
  it("come with their photographs: the default programme shows at least five", () => {
    const places = loadPlaces("fr");
    const byId = new Map(places.map((p) => [p.id, p]));
    const stops = generateTrip(places, DEFAULTS).flat();
    expect(stops.filter((s) => byId.get(s.id)?.photo).length).toBeGreaterThanOrEqual(5);
  });
});
