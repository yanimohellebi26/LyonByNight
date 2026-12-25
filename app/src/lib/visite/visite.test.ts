import { describe, expect, it } from "vitest";
import { codeOf, decodeTrip, DEFAULTS, encodeTrip, type Trip } from "./address";
import { addDays, easter, isDate, isHoliday, sunsetOf, weekdayOf } from "./calendar";
import { closedOn, closuresInHours, longClosure, readClosures } from "./closures";
import { dayCalendar, mapsRoute } from "./export";
import { city, place } from "./fixtures";
import { isOpen, openOn } from "./hours";
import { progressOf } from "./now";
import { readMonths } from "./places";
import { dayContext, scheduleDay, totalsOf } from "./schedule";
import { legBetween, WALK_MAX_METERS } from "./travel";
import { startPoint } from "./zones";

const choices = { ...DEFAULTS, date: "2027-05-14" };

describe("calendar", () => {
  it("knows Easter and the public holidays that follow it", () => {
    expect(easter(2027)).toBe("2027-03-28");
    expect(["2027-03-29", "2027-05-06", "2027-05-17", "2027-07-14"].every(isHoliday)).toBe(true);
    expect(isHoliday("2027-05-14")).toBe(false);
  });
  it("reads dates strictly", () => {
    expect(isDate("2027-02-29")).toBe(false);
    expect(isDate("2028-02-29")).toBe(true);
    expect(isDate("demain")).toBe(false);
    expect(weekdayOf("2027-05-14")).toBe(4);
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
  });
  it("gives the sunset of Lyon within ten minutes", () => {
    // Almanac values: 21 June 21:34, 21 December 16:58.
    expect(Math.abs(sunsetOf("2027-06-21") - (21 * 60 + 34))).toBeLessThan(10);
    expect(Math.abs(sunsetOf("2027-12-21") - (16 * 60 + 58))).toBeLessThan(10);
  });
});

describe("opening hours", () => {
  const night: [number, number][] = [
    [6 * 1440 + 1200, 7 * 1440],
    [0, 120],
  ];
  it("joins Sunday night to Monday", () => {
    expect(openOn(night, 6, 1380, 1500)).toBe(true);
    expect(openOn(night, 6, 1380, 1620)).toBe(false);
  });
  it("without a date, asks for five days out of seven and says when some are closed", () => {
    const days = (n: number) => place("x", { hours: Array.from({ length: n }, (_, d) => [d * 1440 + 600, d * 1440 + 1080]) });
    const undated = { weekday: null, date: null };
    expect(isOpen(days(7), undated, 660, 720)).toEqual({ state: "open", someDays: false });
    expect(isOpen(days(5), undated, 660, 720)).toEqual({ state: "open", someDays: true });
    expect(isOpen(days(4), undated, 660, 720).state).toBe("closed");
  });
  it("says when the hours are unknown instead of guessing", () => {
    expect(scheduleDay([place("x", { disputed: true })], dayContext(choices, 0))[0].issues).toEqual(["disputed"]);
    const [stop] = scheduleDay([place("x", { hours: null })], dayContext(choices, 0));
    expect(stop.issues).toEqual(["unknown"]);
  });
});

/** Sentences as the sources of the guide write them. */
describe("closing days", () => {
  const closed = (text: string, date: string) => closedOn(readClosures(text), date);

  it("reads weekdays and yearly dates", () => {
    const text = "Lundi ; 1er janvier, 1er et 8 mai, 25 décembre";
    expect(readClosures(text)).toMatchObject({ weekdays: [0], dates: ["01-01", "05-01", "05-08", "12-25"] });
    expect(closed(text, "2027-05-10")).toBe(true);
    expect(closed(text, "2027-05-08")).toBe(true);
    expect(closed(text, "2027-05-11")).toBe(false);
  });
  it("reads holidays and their exceptions", () => {
    const text = "Lundi et mardi ; jours fériés sauf 8 mai et 11 novembre";
    expect(closed(text, "2027-07-14")).toBe(true);
    expect(closed(text, "2027-11-11")).toBe(false);
  });
  it("reads days that follow Easter", () => {
    const text = "Lundi et mardi ; 1er janvier, week-ends de Pâques et de Pentecôte";
    expect(closed(text, "2027-03-28")).toBe(true);
    expect(closed(text, "2027-05-16")).toBe(true);
    expect(closed(text, "2027-05-23")).toBe(false);
    // The hours know which Mondays are school holidays.
    const mondays = "Lundi hors vacances scolaires, et en été ; 1er janvier";
    expect(readClosures(mondays, true)).toMatchObject({ weekdays: [], dates: ["01-01"] });
    expect(readClosures(mondays)).toMatchObject({ weekdays: [0], dates: ["01-01"] });
    expect(readClosures("1er janvier, dimanche de Pâques").weekdays).toEqual([]);
  });
  it("reads periods, over a year's end and every year", () => {
    expect(closed("Fermé du 21 décembre 2026 au 10 janvier 2027", "2026-12-28")).toBe(true);
    expect(closed("Fermé du 21 décembre 2026 au 10 janvier 2027", "2027-12-28")).toBe(false);
    expect(closed("Du 16 octobre au 14 avril ; lundi et mardi", "2027-02-04")).toBe(true);
    expect(closed("Du 16 octobre au 14 avril ; lundi et mardi", "2027-07-01")).toBe(false);
    const works = "Dimanche, lundi et jours fériés ; du 19 au 23 janvier et du 3 au 21 août 2027";
    expect(closed(works, "2027-01-20")).toBe(true);
    expect(closed(works, "2027-08-04")).toBe(true);
    expect(closed(works, "2027-08-25")).toBe(false);
    expect(longClosure(readClosures("Fermé jusqu'au 25 février 2027"))).toBe(true);
    expect(longClosure(readClosures(works))).toBe(false);
  });
  it("keeps weekdays that close part of the year to that part", () => {
    const text = "Dimanche et lundi du 16 octobre au 30 avril";
    expect(closed(text, "2027-01-10")).toBe(true);
    expect(closed(text, "2027-07-11")).toBe(false);
  });
  it("turns an opening season round", () => {
    const text = "Ouvert le samedi en saison seulement (4 avril au 30 octobre en 2026)";
    expect(closed(text, "2027-06-12")).toBe(false);
    expect(closed(text, "2027-06-13")).toBe(true);
    expect(closed(text, "2027-12-11")).toBe(true);
  });
  it("leaves half days and general remarks alone", () => {
    for (const text of ["Mardi matin hors vacances scolaires", "Chaque commerce a ses horaires ; beaucoup ferment le lundi", "La nuit"])
      expect(readClosures(text)).toMatchObject({ weekdays: [], dates: [], ranges: [] });
    expect(readClosures("Lundi matin et dimanche").weekdays).toEqual([6]);
    expect(readClosures("Ouvre à 13h le 1er janvier, le lundi de Pâques").dates).toEqual([]);
  });
  it("reads seasons", () => {
    expect(readMonths("Juin et juillet")).toEqual([6, 7]);
    expect(readMonths("Baignade de juin à début septembre")).toEqual([6, 7, 8, 9]);
    expect(readMonths(null)).toBeNull();
  });
});

describe("closing days written in the hours", () => {
  const closed = (date: string, osm: string | null, text: string | null = null) =>
    closuresInHours(osm, text).some((c) => closedOn(c, date));

  it.each([
    ["2026 Dec 21-2026 Dec 30 off", ["2026-12-21", "2026-12-30"], ["2026-12-31", "2027-12-25"]],
    ["Jan 01,May 01,Dec 25 off", ["2027-01-01", "2028-12-25"], ["2027-01-02"]],
    ["Oct 15-Feb 15 off", ["2026-12-01", "2027-02-15"], ["2027-02-16"]],
    ["Nov-Mar off", ["2027-03-31"], ["2027-04-01"]],
    ["Aug 13-17 off", ["2027-08-17"], ["2027-08-18"]],
    ["Jul 09-Aug 31: Su-We off", ["2027-07-11", "2027-07-14"], ["2027-07-15"]],
    ['2027 Mar 29 closed "Lundi de Pâques"', ["2027-03-29"], ["2027-03-30"]],
    ["Mo,Su off", [], ["2027-01-11"]],
  ])("OpenStreetMap: %s", (rule, yes, no) => {
    const osm = `Mo-Su 10:00-18:00; ${rule}`;
    expect([yes.filter((d) => !closed(d, osm)), no.filter((d) => closed(d, osm))]).toEqual([[], []]);
  });

  it.each([
    ["Tous les jours. Fermetures exceptionnelles les 1er janvier, Jeudi de l'Ascension et 25 décembre.", ["2027-01-01", "2027-05-06"], ["2027-05-13"]],
    ["Fermé du 21/12/26 AU 10/03/27.", ["2027-02-01"], ["2027-03-11"]],
    ["Fermeture annuelle du 26 décembre à 17h au lundi 2 janvier inclus.", ["2026-12-28"], ["2027-01-04"]],
    ["Fermé en août.", ["2027-08-31"], ["2027-09-01"]],
    ["Fermé les lundis en août.", ["2027-08-02"], ["2027-08-03", "2027-09-06"]],
    ["Fermé les week-ends.", ["2027-01-16"], ["2027-01-15"]],
    ["Fermé temporairement. Réouverture en 2028", ["2027-06-01"], ["2028-06-01"]],
    ["Ouvert de 10h à 18h. En été, le magasin est fermé de 13h à 14h.", [], ["2027-07-20"]],
  ])("the tourist office: %s", (text, yes, no) => {
    expect([yes.filter((d) => !closed(d, null, text)), no.filter((d) => closed(d, null, text))]).toEqual([[], []]);
  });

  it("leaves the days of the week to the hours, when they can be read", () => {
    expect(closed("2027-01-11", "Mo-Su 10:00-18:00", "Fermé le lundi.")).toBe(false);
    expect(closed("2027-01-11", null, "Fermé le lundi.")).toBe(true);
  });
});

describe("the way between two stops", () => {
  const bellecour = startPoint("bellecour")!;
  it("lengthens the straight line and advises transport beyond the threshold", () => {
    const near = legBetween(bellecour, { lat: 45.7625, lng: 4.8325 });
    expect(near.mode).toBe("walk");
    expect(near.meters).toBeGreaterThan(520 * 1.25);
    const far = legBetween(bellecour, startPoint("vaise")!);
    expect(far.meters).toBeGreaterThan(WALK_MAX_METERS);
    expect(far.mode).toBe("transit");
  });
  it("counts the climb one way only", () => {
    const saintJean = { lat: 45.7607, lng: 4.8274 };
    const basilica = { lat: 45.7623, lng: 4.8226 };
    expect(legBetween(saintJean, basilica).climb).toBe(true);
    expect(legBetween(basilica, saintJean).climb).toBe(false);
    expect(legBetween(saintJean, basilica).minutes).toBeGreaterThan(legBetween(basilica, saintJean).minutes);
  });
});

describe("the order of the visitor", () => {
  it("is kept, and what goes wrong is said", () => {
    const morning = place("matin", { hours: [[4 * 1440 + 540, 4 * 1440 + 690]] });
    const long = place("long", { minutes: 150 });
    const stops = scheduleDay([long, morning], dayContext(choices, 0));
    expect(stops.map((s) => s.place.id)).toEqual(["long", "matin"]);
    expect(stops[1].issues).toContain("closed");
  });
  it("adds up what is known only", () => {
    const list = [place("a", { price: 9, studentPrice: 5 }), place("b", { free: true }), place("c")];
    const stops = scheduleDay(list, dayContext(choices, 0));
    expect(totalsOf(stops, false)).toMatchObject({ entries: 9, unknownPrices: 1 });
    expect(totalsOf(stops, true)).toMatchObject({ entries: 5, unknownPrices: 1 });
  });
});

describe("the address of a trip", () => {
  const CITY = city();
  const trip: Trip = {
    choices: { duration: "weekend", wishes: ["manger", "vues"], pace: "doux", student: true, date: "2027-05-14", start: "perrache", variant: 3 },
    days: [
      [
        { id: "v0-1", locked: true },
        { id: "r0-0", locked: false },
      ],
      [{ id: "v2-2", locked: false }],
    ],
    removed: ["b0-0"],
  };
  const read = (s: string) => decodeTrip(new URLSearchParams(s), CITY);

  it("comes back whole", () => {
    expect(read(encodeTrip(trip))).toEqual({ ...trip, missing: 0 });
  });
  it("stays short for a full week", () => {
    const days = Array.from({ length: 7 }, (_, d) => CITY.slice(d * 10, d * 10 + 10).map((p) => ({ id: p.id, locked: false })));
    expect(encodeTrip({ ...trip, choices: { ...trip.choices, duration: "semaine" }, days }).length).toBeLessThan(420);
  });
  it("survives nonsense, and counts the stops that are gone", () => {
    expect(read("d=siecle&e=rien.manger&r=vite&j=hier&de=mars&n=-4&p=")).toEqual({
      choices: { ...DEFAULTS, wishes: ["manger"] },
      days: null,
      removed: [],
      missing: 0,
    });
    expect(read(`p=${codeOf("v0-1")}${codeOf("parti")}${codeOf("v0-1")}`)).toMatchObject({
      days: [[{ id: "v0-1", locked: false }]],
      missing: 1,
    });
  });
});

describe("leaving the site", () => {
  const stops = scheduleDay(
    [place("a", { nom: "Musée, place d'essai", adresse: "1 rue d'Essai, Lyon" }), place("b"), place("c")],
    dayContext(choices, 0)
  );
  it("writes a calendar in universal time", () => {
    const ics = dayCalendar(stops, "2027-05-14", { title: "Essai", url: "https://example.org/?p=1", describe: () => "ligne\nautre" });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics).toContain("DTSTART:20270514T080000Z"); // 10:00 in Lyon, summer time
    expect(ics).toContain("SUMMARY:Musée\\, place d'essai");
    expect(ics).toContain("DESCRIPTION:ligne\\nautre");
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it("sends the stops in order to Google Maps", () => {
    const url = new URL(mapsRoute(stops, startPoint("perrache"))!);
    expect(url.searchParams.get("origin")).toBe("45.7492,4.8262");
    expect(url.searchParams.get("waypoints")!.split("|")).toHaveLength(2);
    expect(mapsRoute(stops.slice(0, 1), null)).toBeNull();
  });
});

describe("now", () => {
  const stops = scheduleDay(
    [place("a"), place("b", { coordonnees: { lat: 45.7676, lng: 4.8338 } }), place("c", { coordonnees: { lat: 45.7395, lng: 4.8175 } })],
    dayContext(choices, 0)
  );
  it("follows the clock", () => {
    expect(progressOf(stops, 8 * 60, null)).toEqual({ current: null, next: 0 });
    expect(progressOf(stops, stops[0].start + 5, null)).toEqual({ current: 0, next: 1 });
    expect(progressOf(stops, stops[0].end + 1, null)).toEqual({ current: null, next: 1 });
    expect(progressOf(stops, 23 * 60, null)).toEqual({ current: null, next: null });
  });
  it("believes the position before the clock", () => {
    expect(progressOf(stops, stops[2].start, stops[1].place.coordonnees)).toEqual({ current: 1, next: 2 });
    expect(progressOf(stops, stops[0].start, { lat: 45.7, lng: 4.9 })).toEqual({ current: 0, next: 1 });
  });
});
