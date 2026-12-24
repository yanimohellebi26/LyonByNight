import { describe, it, expect } from "vitest";
import { compareEvents, formatHour, toAgenda } from "@/lib/utils/event-time";
import type { Evenement } from "@/types";

const at = (date: string, heure_debut: string) => ({ date, heure_debut });

describe("events without a known start time", () => {
  it("come last in their day", () => {
    const events = [at("2027-01-02", ""), at("2027-01-01", ""), at("2027-01-01", "20:00"), at("2027-01-01", "09:00")];
    expect(events.sort(compareEvents).map((e) => `${e.date} ${e.heure_debut}`)).toEqual([
      "2027-01-01 09:00",
      "2027-01-01 20:00",
      "2027-01-01 ",
      "2027-01-02 ",
    ]);
  });

  it("get their own slot at the end of the day, without an invented hour", () => {
    const events = [at("2027-01-01", ""), at("2027-01-02", "19:00"), at("2027-01-01", "20:00"), at("2027-01-01", "20:00")];
    expect(toAgenda(events).map((d) => [d.date, d.slots.map((s) => [s.hour, s.events.length])])).toEqual([
      ["2027-01-01", [["20:00", 2], [null, 1]]],
      ["2027-01-02", [["19:00", 1]]],
    ]);
  });

  it("times follow the language", () => {
    expect(formatHour("20:30", "fr")).toBe("20\u00a0h\u00a030");
    expect(formatHour("09:00", "fr")).toBe("9\u00a0h");
    expect(formatHour("20:30", "en")).toBe("20:30");
  });
});
