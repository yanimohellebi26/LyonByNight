import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import {
  scrapeEsnFrance,
  scrapeLyonFr,
  scrapeMuseeConfluences,
  scrapePetitBulletin,
  type ScrapedEvent,
} from "./scrape-events";
import {
  cleanVenueName,
  isNavigationTitle,
  mergeEvents,
  parseFrDate,
  parseFrPeriod,
  parseSchemaDate,
  parseTime,
  type EventFields,
} from "./lib/event-data";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", `${name}.html`), "utf-8");

/** Runs a scraper on a saved page (first request only), without network nor waiting. */
async function scrape(scraper: () => Promise<ScrapedEvent[]>, name: string) {
  let calls = 0;
  vi.stubGlobal("fetch", async () => new Response(calls++ === 0 ? fixture(name) : "<html></html>"));
  const result = scraper();
  await vi.runAllTimersAsync();
  return (await result).map((e) => [e.titre, e.date, e.heure_debut, e.lieu_nom]);
}

describe("scrapers on saved pages", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-22T10:00:00Z") });
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("ESN France: a card without an event date is ignored, a publication date is not one", async () => {
    expect(await scrape(scrapeEsnFrance, "esn-france")).toEqual([]);
  });

  it("Petit Bulletin: real time and venue, empty time when none, undated link ignored", async () => {
    expect(await scrape(scrapePetitBulletin, "petit-bulletin")).toEqual([
      ["One night of Queen", "2027-01-13", "20:00", "Halle Tony Garnier, Lyon 7e"],
      ["Patrice Giorda", "2027-03-07", "", "Musée Paul-Dini, Villefranche"],
    ]);
  });

  it("Musée des Confluences: menu entry without a date ignored", async () => {
    expect(await scrape(scrapeMuseeConfluences, "musee-confluences")).toEqual([
      ["Kerbez · Musiques nomades du Kirghizistan", "2027-01-29", "20:00", "Musée des Confluences, Lyon 2e"],
      ["Boréale, la naissance des aurores", "2027-02-17", "", "Musée des Confluences, Lyon 2e"],
    ]);
  });

  it("lyon.fr: first day of a period to come, venue without its label, no invented time", async () => {
    expect(await scrape(scrapeLyonFr, "lyon-fr")).toEqual([
      ["Nouvel An à Prague", "2026-12-30", "", "Auditorium - Orchestre national de Lyon"],
    ]);
  });
});

describe("dates and times", () => {
  it("reads French dates and refuses impossible ones", () => {
    expect(parseFrDate("2 salles, le 15 mars 2027")).toBe("2027-03-15");
    expect(parseFrDate("1er février 2027")).toBe("2027-02-01");
    expect(parseFrDate("31/02/2027")).toBeNull();
    expect(parseFrDate("sans date")).toBeNull();
  });

  it("reads periods", () => {
    expect(parseFrPeriod("Du 22 au 31 décembre 2026", "2026-12-20")).toBe("2026-12-22");
    expect(parseFrPeriod("Du 22 au 31 décembre 2026", "2026-12-25")).toBe("2026-12-31");
    expect(parseFrPeriod("Du 30 décembre 2026 au 2 janvier 2027", "2026-12-31")).toBe("2027-01-02");
    expect(parseFrPeriod("Du 03/12/2026 au 24/12/2026", "2026-12-22")).toBe("2026-12-24");
  });

  it("gives no day to what is open all year", () => {
    expect(parseFrPeriod("Du 01/01/2026 au 31/12/2026", "2026-12-22")).toBeNull();
    expect(parseFrPeriod("Du 1er janvier au 31 décembre 2027", "2026-12-22")).toBeNull();
  });

  it("reads start times, not durations nor nonsense", () => {
    expect(parseTime("à 20h")).toBe("20:00");
    expect(parseTime("20h30 - 23h")).toBe("20:30");
    expect(parseTime("9:15")).toBe("09:15");
    expect(parseTime("Durée : 1h30")).toBeNull();
    expect(parseTime("semaine de 35h")).toBeNull();
    expect(parseTime("aucune heure")).toBeNull();
  });

  it("reads schema.org dates in Lyon time, with no time for a day alone", () => {
    expect(parseSchemaDate("2026-12-24")).toEqual({ date: "2026-12-24", time: "" });
    expect(parseSchemaDate("2026-12-24T20:00:00+0100")).toEqual({ date: "2026-12-24", time: "20:00" });
    expect(parseSchemaDate("2026-12-24T23:30:00Z")).toEqual({ date: "2026-12-25", time: "00:30" });
    expect(parseSchemaDate(undefined)).toBeNull();
  });
});

describe("cleaning", () => {
  it("drops the lyon.fr label and line breaks from venue names", () => {
    expect(cleanVenueName("Equipement\n          Gadagne et ses deux musées")).toBe("Gadagne et ses deux musées");
    expect(cleanVenueName("Transbordeur")).toBe("Transbordeur");
  });

  it("recognises link labels, not real titles", () => {
    for (const label of ["Voir la fiche", "En savoir plus", "Toute la sélection scènes", "Lire la suite"]) {
      expect(isNavigationTitle(label), label).toBe(true);
    }
    for (const title of ["Voir le son", "Accueil des étudiants internationaux", "Lire en fête"]) {
      expect(isNavigationTitle(title), title).toBe(false);
    }
  });
});

describe("mergeEvents", () => {
  type Stored = EventFields & { id: string };
  const event = (over: Partial<Stored>): Stored => ({
    id: "scraped-1", titre: "Un concert", date: "2027-01-10", heure_debut: "", source: "x", url: "https://x/1", lieu_nom: "Salle A", ...over,
  });
  const merge = (stored: Stored[], scraped: EventFields[]) =>
    mergeEvents(stored, scraped, "2026-12-22", (e, id): Stored => ({ ...e, id }));
  const scraped = ({ id: _, ...rest }: Stored): EventFields => rest;

  it("drops past, unsourced and navigation entries already stored", () => {
    const stored = [
      event({ date: "2026-12-21" }),
      event({ id: "evt-001", source: "" }),
      event({ titre: "Voir la fiche" }),
    ];
    expect(merge(stored, [])).toEqual([]);
  });

  it("drops permanent exhibitions, dated years ahead", () => {
    expect(merge([event({ date: "2030-12-31" })], [])).toEqual([]);
  });

  it("cleans stored venue names", () => {
    expect(merge([event({ lieu_nom: "Equipement Transbordeur" })], [])[0].lieu_nom).toBe("Transbordeur");
  });

  it("a page scraped again updates its event, which keeps its id", () => {
    const result = merge([event({ id: "scraped-7" })], [scraped(event({ date: "2027-01-12", heure_debut: "20:00" }))]);
    expect(result).toEqual([event({ id: "scraped-7", date: "2027-01-12", heure_debut: "20:00" })]);
  });

  it("gives new events a new id", () => {
    const result = merge([event({ id: "scraped-7" })], [scraped(event({ titre: "Autre soirée", url: "https://x/2" }))]);
    expect(result.map((e) => e.id).sort()).toEqual(["scraped-7", "scraped-8"]);
  });

  it("keeps one event per title and venue: its next date", () => {
    const result = merge([], [
      scraped(event({ date: "2027-02-01", url: "https://x/2" })),
      scraped(event({ date: "2027-01-10" })),
      scraped(event({ date: "2027-01-15", lieu_nom: "Salle B", url: "https://x/3" })),
    ]);
    expect(result.map((e) => [e.date, e.lieu_nom])).toEqual([["2027-01-10", "Salle A"], ["2027-01-15", "Salle B"]]);
  });
});
