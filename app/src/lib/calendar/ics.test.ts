import { describe, expect, it } from "vitest";
import { endOf, escapeText, foldLine, googleUrl, outlookUrl, subscribeUrls, toIcs, type CalendarEntry } from "./ics";
import { addDays, addMinutes, isDay, parisOffset, parisToday } from "./paris";

const entry: CalendarEntry = {
  uid: "sortie-abc@lyon-inky.vercel.app",
  title: "Quiz ; bières, vins\\ et plus",
  date: "2027-01-02",
  hour: "22:30",
  minutes: 180,
  place: "The Monkey Club, 19 Place Tolozan, 69001 Lyon",
  coordinates: { lat: 45.769567, lng: 4.837267 },
  description: "On se retrouve devant.\nRéponses : https://exemple.test/sortie/abc",
  url: "https://exemple.test/sortie/abc",
  sequence: 3,
  updatedAt: new Date("2026-12-24T15:04:05.678Z"),
};

/** What a calendar reads: the folds undone, one property per line. */
const unfold = (ics: string) => ics.replace(/\r\n[ \t]/g, "").split("\r\n");

describe("dates in Lyon", () => {
  it("names the day it is in Lyon, not in UTC", () => {
    expect(parisToday(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(parisToday(new Date("2027-07-01T21:59:00Z"))).toBe("2027-07-01");
    expect(parisToday(new Date("2027-07-01T22:01:00Z"))).toBe("2027-07-02");
  });

  it("knows winter and summer time, on both sides of the change", () => {
    expect(parisOffset("2027-01-02", "20:00")).toBe("+01:00");
    expect(parisOffset("2027-07-02", "20:00")).toBe("+02:00");
    // 28 March 2027: 02:00 becomes 03:00
    expect(parisOffset("2027-03-28", "01:30")).toBe("+01:00");
    expect(parisOffset("2027-03-28", "03:30")).toBe("+02:00");
    // 31 October 2027: 03:00 becomes 02:00
    expect(parisOffset("2027-10-30", "23:30")).toBe("+02:00");
    expect(parisOffset("2027-10-31", "03:30")).toBe("+01:00");
  });

  it("goes past midnight, the end of the month and of the year", () => {
    expect(addMinutes("2026-12-31", "22:30", 180)).toEqual({ date: "2027-01-01", hour: "01:30" });
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(isDay("2027-02-29")).toBe(false);
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay("2027-1-2")).toBe(false);
  });
});

describe("calendar file", () => {
  it("escapes text values", () => {
    expect(escapeText("a;b,c\\d\ne\r\nf\tg")).toBe("a\\;b\\,c\\\\d\\ne\\nf g");
  });

  it("folds at 75 octets without cutting a character", () => {
    const line = `SUMMARY:${"é🎉 soirée ".repeat(30)}`;
    const folded = foldLine(line);
    for (const part of folded.split("\r\n")) expect(Buffer.byteLength(part)).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
    expect(folded).not.toContain("\ufffd");
    expect(foldLine("A".repeat(75))).toBe("A".repeat(75));
  });

  it("writes the hour in Europe/Paris and ends the next day", () => {
    const lines = unfold(toIcs([entry]));
    expect(lines).toContain("DTSTART;TZID=Europe/Paris:20270102T223000");
    expect(lines).toContain("DTEND;TZID=Europe/Paris:20270103T013000");
    expect(lines).toContain("TZID:Europe/Paris");
    expect(lines).toContain("SUMMARY:Quiz \\; bières\\, vins\\\\ et plus");
    expect(lines).toContain("DTSTAMP:20261224T150405Z");
    expect(lines).toContain("SEQUENCE:3");
    expect(lines).toContain("GEO:45.769567;4.837267");
    expect(lines).toContain("STATUS:CONFIRMED");
    expect(lines).toContain(`UID:${entry.uid}`);
  });

  it("uses CRLF everywhere and closes what it opens", () => {
    const ics = toIcs([entry, { ...entry, uid: "b" }]);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    for (const block of ["VCALENDAR", "VTIMEZONE", "VEVENT"]) {
      expect(ics.split(`BEGIN:${block}\r\n`).length).toBe(ics.split(`END:${block}\r\n`).length);
    }
  });

  it("makes a whole-day entry when the hour is unknown", () => {
    const lines = unfold(toIcs([{ ...entry, hour: null }]));
    expect(lines).toContain("DTSTART;VALUE=DATE:20270102");
    expect(lines).toContain("DTEND;VALUE=DATE:20270103");
    expect(lines).toContain("TRANSP:TRANSPARENT");
  });

  it("names a feed and how often to read it again", () => {
    const lines = unfold(toIcs([entry], { feed: "Quiz, jeudi" }));
    expect(lines).toContain("X-WR-CALNAME:Quiz\\, jeudi");
    expect(lines).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT1H");
    expect(unfold(toIcs([entry])).some((l) => l.startsWith("X-WR-CALNAME"))).toBe(false);
  });

  it("a text cannot add a property of its own", () => {
    const lines = unfold(toIcs([{ ...entry, title: "x\r\nATTACH:http://mal.test", place: "y\nEND:VEVENT" }]));
    expect(lines.some((l) => l.startsWith("ATTACH"))).toBe(false);
    expect(lines.filter((l) => l === "END:VEVENT")).toHaveLength(1);
  });

  it("reads an end time before the start as the next day", () => {
    expect(endOf({ ...entry, endHour: "04:00" })).toEqual({ date: "2027-01-03", hour: "04:00" });
    expect(endOf({ ...entry, hour: "20:00", endHour: "23:00" })).toEqual({ date: "2027-01-02", hour: "23:00" });
  });
});

describe("calendar links", () => {
  it("Google: clock time and time zone", () => {
    const url = new URL(googleUrl(entry));
    expect(url.searchParams.get("dates")).toBe("20270102T223000/20270103T013000");
    expect(url.searchParams.get("ctz")).toBe("Europe/Paris");
    expect(url.searchParams.get("text")).toBe(entry.title);
    expect(new URL(googleUrl({ ...entry, hour: null })).searchParams.get("dates")).toBe("20270102/20270103");
  });

  it("Outlook: offset of the season, spaces that stay spaces", () => {
    const url = outlookUrl({ ...entry, date: "2027-07-02" });
    expect(new URL(url).searchParams.get("startdt")).toBe("2027-07-02T22:30:00+02:00");
    expect(new URL(url).searchParams.get("enddt")).toBe("2027-07-03T01:30:00+02:00");
    expect(url).not.toContain("+");
    expect(new URL(outlookUrl({ ...entry, hour: null })).searchParams.get("allday")).toBe("true");
  });

  it("subscription addresses", () => {
    const { webcal, google } = subscribeUrls("https://exemple.test/api/sorties/abc/agenda.ics?suivi");
    expect(webcal).toBe("webcal://exemple.test/api/sorties/abc/agenda.ics?suivi");
    expect(new URL(google).searchParams.get("cid")).toBe(webcal);
  });
});
