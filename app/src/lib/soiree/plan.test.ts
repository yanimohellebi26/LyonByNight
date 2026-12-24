import { describe, expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import { fits, hourText, isEveningEvent, orderEvening, startOf, timesOf, type Etape } from "./plan";
import { VIBE_KEYS, suggestVenues } from "./vibes";

/** New Year's Eve 2026 is a Thursday, like the case of the audit. */
const THURSDAY = "2026-12-31";
const FRIDAY = "2027-01-15";
const H = 60;
const place = (id: string, genre: string, from?: number, to?: number, day = 3): Etape => ({
  id,
  genres: [genre],
  coordonnees: { lat: 45.75, lng: 4.83 },
  ouvertures: from === undefined || to === undefined ? null : [[day * 1440 + from * H, day * 1440 + to * H]],
});

describe("the order of an evening", () => {
  it("does not put a place that closes at 22:00 after two clubs", () => {
    const stops = [place("club1", "club", 23.5, 30), place("club2", "club", 23, 28), place("diner", "club", 19, 22)];
    const order = orderEvening(stops, THURSDAY);
    expect(order[0].id).toBe("diner");
    const times = timesOf(order, THURSDAY);
    expect(times[0]).toBe(19 * H);
    expect(times.every((t) => t !== null)).toBe(true);
    expect([...times].sort((a, b) => a! - b!)).toEqual(times);
  });

  it("says which stop is closed when the order is changed by hand", () => {
    const stops = [place("club", "club", 23, 29), place("diner", "bar", 19, 22)];
    expect(timesOf(stops, THURSDAY)).toEqual([23 * H, null]);
  });

  it("does not fit five clubs in one night, nor a place closed that day", () => {
    const clubs = [1, 2, 3, 4, 5].map((n) => place(`c${n}`, "club", 23, 29));
    expect(fits(clubs, THURSDAY)).toBe(false);
    expect(fits(clubs.slice(0, 2), THURSDAY)).toBe(true);
    expect(fits([place("lundi", "bar", 18, 25, 0)], THURSDAY)).toBe(false);
  });

  it("puts a club without hours at the end", () => {
    expect(orderEvening([place("club", "club"), place("bar", "bar")], THURSDAY).map((s) => s.id)).toEqual(["bar", "club"]);
  });

  it("starts from the time it is, when the evening has begun", () => {
    expect(startOf("2027-01-15", new Date("2027-01-15T20:10:00Z"))).toBe(21.5 * H);
    expect(startOf("2027-01-16", new Date("2027-01-15T20:10:00Z"))).toBe(19 * H);
    expect(hourText(25 * H)).toBe("01:00");
  });

  it.each(VIBE_KEYS)("%s: every suggestion is open when it is reached", (vibe) => {
    for (const date of [THURSDAY, FRIDAY]) {
      const order = orderEvening(suggestVenues(getGuide(), [vibe], date), date);
      expect(order).toHaveLength(5);
      expect(timesOf(order, date)).not.toContain(null);
    }
  });

  it("proposes the events of the evening only", () => {
    expect(isEveningEvent({ heure_debut: "10:30" })).toBe(false);
    expect(isEveningEvent({ heure_debut: "" })).toBe(false);
    expect(isEveningEvent({ heure_debut: "20:00", categories: ["famille"] })).toBe(false);
    expect(isEveningEvent({ heure_debut: "18:00" })).toBe(true);
  });
});
