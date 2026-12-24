import { describe, expect, it } from "vitest";
import { DEFAULTS } from "./address";
import { NO_CLOSURES } from "./closures";
import { city, place } from "./fixtures";
import { allowed, alternatives, effort, generateTrip, reorderDay, RHYTHM } from "./generate";
import { loadPlaces } from "./load";
import { PRESETS } from "./presets";
import { dayContext, dayCount, entryPrice, scheduleDay } from "./schedule";
import { DURATIONS, PACES, WISHES, type Choices, type Duration, type Place, type Stop, type Wish } from "./types";

const choose = (over: Partial<Choices>): Choices => ({ ...DEFAULTS, ...over });
const CITY = city();

function timed(places: readonly Place[], days: readonly (readonly Stop[])[], choices: Choices) {
  const byId = new Map(places.map((p) => [p.id, p]));
  return days.map((d, i) => scheduleDay(d.map((s) => byId.get(s.id)!), dayContext(choices, i)));
}

/** What must hold for any answers. */
function check(places: readonly Place[], choices: Choices) {
  const label = JSON.stringify(choices);
  const days = generateTrip(places, choices);
  expect(days.length, label).toBe(dayCount(choices));
  const ids = days.flat().map((s) => s.id);
  expect(new Set(ids).size, `no place twice ${label}`).toBe(ids.length);

  for (const [index, stops] of timed(places, days, choices).entries()) {
    stops.forEach((s, i) => {
      const where = `${s.place.nom} ${label}`;
      expect(s.issues, where).not.toContain("closed");
      expect(s.issues, where).not.toContain("short");
      expect(s.issues, where).not.toContain("dark");
      expect(s.start, where).toBeGreaterThanOrEqual(s.arrive);
      if (i > 0) expect(s.arrive, where).toBeGreaterThanOrEqual(stops[i - 1].end);
      if (s.place.roles[0] === "visit") expect(allowed(s.place, choices), where).toBe(true);
      if (s.place.roles[0] === "bar") expect(s.start, where).toBeGreaterThanOrEqual(18 * 60);
    });
    expect(stops.filter((s) => s.meal === "lunch").length, label).toBeLessThanOrEqual(1);
    expect(stops.filter((s) => s.meal === "dinner").length, label).toBeLessThanOrEqual(1);
    const rhythm = RHYTHM[choices.pace];
    const visits = stops.filter((s) => s.place.roles.includes("visit") && !s.meal);
    expect(visits.reduce((n, s) => n + effort(s, dayContext(choices, index)), 0), label).toBeLessThan(rhythm.visits + 1);
    const walked = stops.reduce((n, s) => n + (s.leg?.mode === "walk" ? s.leg.meters : 0), 0);
    expect(walked, label).toBeLessThanOrEqual(rhythm.walkMeters);
  }
  return days;
}

/** Every set of wishes. */
const WISH_SETS: Wish[][] = Array.from({ length: 2 ** WISHES.length }, (_, n) => WISHES.filter((_, i) => n & (1 << i)));

describe("generateTrip", () => {
  it.each(Object.keys(DURATIONS) as Duration[])("holds for every set of wishes: %s", (duration) => {
    for (const wishes of WISH_SETS) {
      const days = check(CITY, choose({ duration, wishes, date: "2027-05-14" }));
      if (!wishes.includes("pluie") || !wishes.includes("gratuit")) expect(days[0].length).toBeGreaterThan(2);
    }
  }, 60_000);

  it("holds for every pace, budget, start and season", () => {
    for (const pace of PACES)
      for (const student of [true, false])
        for (const start of [null, "perrache", "vaise"])
          for (const date of [null, "2027-01-04", "2027-07-14", "2027-12-25"])
            check(CITY, choose({ duration: "trois", pace, student, start, date, wishes: ["culture", "vues", "fetes"] }));
  }, 30_000);

  it("gives the same trip for the same answers, another for another variant", () => {
    const choices = choose({ duration: "trois", wishes: ["culture", "manger"] });
    expect(generateTrip(CITY, choices)).toEqual(generateTrip(CITY, choices));
    expect(generateTrip([...CITY].reverse(), choices)).toEqual(generateTrip(CITY, choices));
    expect(generateTrip(CITY, { ...choices, variant: 1 })).not.toEqual(generateTrip(CITY, choices));
  });

  it("serves lunch at noon and dinner in the evening", () => {
    const choices = choose({ duration: "weekend", date: "2027-05-14" });
    for (const stops of timed(CITY, generateTrip(CITY, choices), choices)) {
      const lunch = stops.find((s) => s.meal === "lunch");
      const dinner = stops.find((s) => s.meal === "dinner");
      expect(lunch?.start).toBeGreaterThanOrEqual(11 * 60 + 45);
      expect(lunch?.start).toBeLessThanOrEqual(14 * 60);
      expect(dinner?.start).toBeGreaterThanOrEqual(19 * 60);
      expect(dinner?.start).toBeLessThanOrEqual(21 * 60 + 15);
    }
  });

  it("does not send anyone to a museum on its closing day", () => {
    const museum = place("musee", { priority: 1, hours: [2, 3, 4].map((d) => [d * 1440 + 600, d * 1440 + 1080]) });
    const others = CITY.filter((p) => p.id.startsWith("r"));
    const on = (date: string) => generateTrip([museum, ...others], choose({ date }))[0].some((s) => s.id === "musee");
    expect(on("2027-05-12")).toBe(true); // Wednesday
    expect(on("2027-05-10")).toBe(false); // Monday
    expect(on("2027-05-15")).toBe(false); // Saturday
  });

  it("respects a yearly closing date", () => {
    const museum = place("musee", { priority: 1, closed: { ...NO_CLOSURES, dates: ["05-01"] } });
    const on = (date: string) => generateTrip([museum], choose({ date }))[0].length;
    expect(on("2027-05-01")).toBe(0);
    expect(on("2027-05-02")).toBe(1);
  });

  it("covers each wish asked for", () => {
    const choices = choose({ duration: "weekend", wishes: ["culture", "patrimoine", "vues", "sport"], date: "2027-05-14" });
    const themes = timed(CITY, generateTrip(CITY, choices), choices)
      .flat()
      .map((s) => s.place.themes[0]);
    for (const wish of ["culture", "patrimoine", "vues", "sport"]) expect(themes).toContain(wish);
  });

  it("puts a view at sunset", () => {
    const view = place("vue", { themes: ["vues"], interior: false, minutes: 30, hours: [[0, 10080]], priority: 1 });
    const near = CITY.filter((p) => p.themes[0] !== "vues");
    const choices = choose({ date: "2027-10-13", wishes: ["vues"] }); // sunset about 18:55
    const [stops] = timed([view, ...near], generateTrip([view, ...near], choices), choices);
    const s = stops.find((x) => x.place.id === "vue")!;
    expect(s.start).toBeGreaterThan(17 * 60);
    expect(s.start).toBeLessThan(19 * 60 + 15);
  });

  it("keeps free visits free, for a student too", () => {
    for (const student of [true, false]) {
      const choices = choose({ duration: "trois", wishes: ["gratuit"], student });
      for (const s of timed(CITY, generateTrip(CITY, choices), choices).flat())
        if (s.place.roles[0] === "visit") expect(entryPrice(s.place, student)).toBe(0);
    }
  });

  it("keeps the student budget away from the dear tables", () => {
    const choices = choose({ duration: "trois", student: true, date: "2027-05-11" });
    const meals = timed(CITY, generateTrip(CITY, choices), choices)
      .flat()
      .filter((s) => s.meal);
    expect(meals.length).toBe(6);
    for (const s of meals) expect(s.place.priceRange![0]).toBeLessThan(30);
  });

  it("keeps locked stops on their day and forgets removed ones", () => {
    const choices = choose({ duration: "weekend", date: "2027-05-14" });
    const first = generateTrip(CITY, choices);
    const kept = first[1][1].id;
    const gone = first[0][0].id;
    const next = generateTrip(CITY, { ...choices, wishes: ["sport"] }, { locked: [[], [kept]], removed: [gone] });
    expect(next[1]).toContainEqual({ id: kept, locked: true });
    expect(next.flat().map((s) => s.id)).not.toContain(gone);
    const shorter = generateTrip(CITY, { ...choices, duration: "jour" }, { locked: [[], [kept]], removed: [] });
    expect(shorter[0].map((s) => s.id)).toContain(kept);
  });
});

describe("alternatives", () => {
  it("offers open places of the same kind, none already in the trip", () => {
    const choices = choose({ date: "2027-05-14" });
    const [day] = generateTrip(CITY, choices);
    const ids = day.map((s) => s.id);
    const used = new Set(ids);
    const [stops] = timed(CITY, [day], choices);
    ids.forEach((_, i) => {
      for (const { place: p, stop } of alternatives(CITY, ids, i, choices, 0, used)) {
        expect(used.has(p.id)).toBe(false);
        expect(stop.issues).not.toContain("closed");
        expect(stop.meal).toBe(stops[i].meal);
      }
    });
  });
});

describe("reorderDay", () => {
  it("finds an order that respects the opening hours", () => {
    const early = place("matin", { hours: [[4 * 1440 + 540, 4 * 1440 + 720]] });
    const late = place("soir", { hours: [[4 * 1440 + 900, 4 * 1440 + 1140]] });
    const choices = choose({ date: "2027-05-14" }); // Friday
    expect(scheduleDay([late, early], dayContext(choices, 0)).some((s) => s.issues.includes("closed"))).toBe(true);
    expect(reorderDay([late, early], ["soir", "matin"], choices, 0)).toEqual(["matin", "soir"]);
  });
});

describe("with the data of the guide", () => {
  const places = loadPlaces("fr");

  it("gives every place its own code", () => {
    expect(new Set(places.map((p) => p.code)).size).toBe(places.length);
  });

  it.each(PRESETS.map((p) => [p.id, p.choices] as const))("the ready-made trip %s holds", (_, choices) => {
    for (const day of check(places, choices)) expect(day.length).toBeGreaterThanOrEqual(3);
  });

  it("holds for each duration and pair of wishes, on every weekday", { timeout: 120_000 }, () => {
    const pairs = WISH_SETS.filter((w) => w.length <= 2);
    pairs.forEach((wishes, i) => {
      for (const duration of Object.keys(DURATIONS) as Duration[])
        check(places, choose({ duration, wishes, date: `2027-03-${String(1 + (i % 7)).padStart(2, "0")}` }));
    });
  });
});
