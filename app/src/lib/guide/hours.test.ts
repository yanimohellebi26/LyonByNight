import { describe, expect, it } from "vitest";
import type { Ouverture } from "@/types/guide";
import {
  holidayAt,
  implausible,
  isEve,
  isHoliday,
  isOpenAt,
  isOpenLate,
  lyonDate,
  openParts,
  openStatus,
  rangesOfDay,
  tonightRank,
  weekMinute,
} from "./hours";

const at = (day: number, h: number, m = 0) => day * 1440 + h * 60 + m;
/** Friday 18:00-03:00 and Sunday 20:00-02:00 */
const bar: Ouverture[] = [
  [at(4, 18), at(5, 3)],
  [at(6, 20), at(7, 2)],
];

describe("opening hours", () => {
  it("reads the week in Lyon, whatever the clock of the machine", () => {
    expect(weekMinute(new Date("2026-12-21T00:30:00Z"))).toBe(at(0, 1, 30)); // a Monday, in winter
    expect(weekMinute(new Date("2026-07-05T22:15:00Z"))).toBe(at(0, 0, 15)); // still Sunday in UTC
    expect(lyonDate(new Date("2026-07-05T22:15:00Z"))).toBe("2026-07-06");
  });

  it("follows a night past midnight, and Sunday night into Monday", () => {
    expect(isOpenAt(bar, at(5, 2, 59))).toBe(true);
    expect(isOpenAt(bar, at(5, 3))).toBe(false);
    expect(isOpenAt(bar, at(0, 1))).toBe(true);
    expect(isOpenAt(null, 0)).toBeNull();
  });

  it("tells who is still open after midnight, for the night in progress", () => {
    expect(isOpenLate(bar, at(4, 15))).toBe(true);
    expect(isOpenLate(bar, at(5, 1))).toBe(true); // one in the morning: still Friday night
    expect(isOpenLate(bar, at(5, 12))).toBe(false);
    expect(isOpenLate([[at(4, 18), at(5, 0)]], at(4, 15))).toBe(false); // closes at midnight sharp
  });

  it("says until when, or from when", () => {
    expect(openStatus(bar, at(4, 20))).toEqual({ state: "open", until: at(5, 3) });
    expect(openStatus(bar, at(5, 2, 30))).toEqual({ state: "closing", until: at(5, 3) });
    expect(openStatus(bar, at(0, 1))).toEqual({ state: "open", until: at(0, 2) });
    expect(openStatus(bar, at(5, 12))).toEqual({ state: "closed", from: at(6, 20) });
    expect(openStatus(bar, at(1, 12))).toEqual({ state: "closed", from: at(4, 18) });
    expect(openStatus([[0, 10080]], at(3, 3))).toEqual({ state: "open", until: null });
    expect(openStatus(null, 0)).toEqual({ state: "unknown" });
  });

  it("joins ranges that touch", () => {
    const split: Ouverture[] = [
      [at(4, 18), at(5, 0)],
      [at(5, 0), at(5, 4)],
    ];
    expect(openStatus(split, at(4, 20))).toEqual({ state: "open", until: at(5, 4) });
  });

  it("sees that the next opening falls on a public holiday", () => {
    const today = "2026-12-24"; // a Thursday
    expect(holidayAt(at(4, 18), at(3, 17), today)).toBe(true); // Christmas Day
    expect(holidayAt(at(3, 18), at(3, 17), today)).toBe(false); // tonight
    expect(holidayAt(at(5, 18), at(3, 17), today)).toBe(false);
    expect(holidayAt(at(4, 18), at(6, 17), "2026-12-27")).toBe(true); // the week after: New Year's Day
  });

  it("cuts the week by day", () => {
    expect(rangesOfDay(bar, 4)).toEqual([[1080, 1620]]);
    expect(rangesOfDay(bar, 5)).toEqual([]);
    expect(rangesOfDay([[0, 10080]], 3)).toEqual([[0, 1440]]);
  });

  it("draws a night, even the one that crosses the end of the week", () => {
    expect(openParts(bar, 4, 1080, 1800)).toEqual([{ from: 0, to: 0.75 }]);
    expect(
      openParts(
        [
          [at(6, 18), at(7, 0)],
          [0, at(0, 6)],
        ],
        6,
        1080,
        1800
      )
    ).toEqual([
      { from: 0, to: 0.5 },
      { from: 0.5, to: 1 },
    ]);
    expect(openParts(bar, 1, 1080, 1800)).toEqual([]);
  });

  it("knows the French public holidays", () => {
    for (const day of ["2026-12-25", "2027-03-29", "2027-05-06", "2027-05-17"]) expect(isHoliday(day), day).toBe(true);
    for (const day of ["2026-12-24", "2027-03-28", "2027-05-18"]) expect(isHoliday(day), day).toBe(false);
  });
});

describe("tonight", () => {
  it("puts what is open first, then what opens later, what does not say, what is closed", () => {
    expect(tonightRank(bar, at(4, 21))).toBe(0);
    expect(tonightRank(bar, at(4, 14))).toBe(1);
    expect(tonightRank(null, at(4, 21))).toBe(2);
    expect(tonightRank(bar, at(3, 21))).toBe(3);
    expect(tonightRank(bar, at(5, 1))).toBe(0); // still Friday night
    expect(tonightRank([[at(4, 8), at(4, 19)]], at(4, 14))).toBe(3); // open now, not tonight
    expect(tonightRank([[0, 10080]], at(6, 23))).toBe(0);
  });

  it("knows the two eves", () => {
    expect(["2026-12-24", "2026-12-31", "2026-12-25", "2027-01-15"].map(isEve)).toEqual([true, true, false, false]);
  });
});

describe("hours a source must have written wrong", () => {
  it("are a table open round the clock, or an evening that ends in the morning", () => {
    expect(implausible("manger", [[at(0, 0), at(5, 0)]])).toBe(true);
    expect(implausible("manger", [[at(0, 12), at(0, 14)], [at(0, 19), at(1, 10, 30)]])).toBe(true);
    expect(implausible("sortir", [[at(0, 0), at(2, 0)]])).toBe(true);
  });

  it("are not those of a long day, a club or a gym", () => {
    expect(implausible("manger", [[at(0, 6, 30), at(1, 0)]])).toBe(false);
    expect(implausible("sortir", [[at(4, 23), at(5, 7)]])).toBe(false);
    expect(implausible("sport", [[at(0, 0), at(7, 0)]])).toBe(false);
    expect(implausible("manger", null)).toBe(false);
  });
});
