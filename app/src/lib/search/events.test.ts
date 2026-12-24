import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import type { Evenement } from "@/types";
import { searchEvents } from "@/lib/search/events";

const event = (over: Partial<Evenement>): Evenement => ({
  id: "x",
  lieu_id: "",
  titre: "Nuit techno",
  description: "",
  date: "2026-12-22",
  heure_debut: "",
  type: "dj_set",
  ...over,
});

describe("searchEvents", () => {
  const today = "2026-12-22";

  it("leaves out past events, keeps today's and later ones", () => {
    const events = [
      event({ id: "past", date: "2026-12-21" }),
      event({ id: "today" }),
      event({ id: "later", date: "2027-01-10" }),
    ];
    expect(searchEvents(events, "techno", today).map((e) => e.id)).toEqual(["today", "later"]);
  });

  it("looks in the title, venue, description and type, ignoring accents", () => {
    const events = [
      event({ id: "title", titre: "Théâtre d'ombres" }),
      event({ id: "venue", lieu_nom: "Théâtre des Marronniers" }),
      event({ id: "text", description: "du theatre et de la danse" }),
      event({ id: "none" }),
    ];
    expect(searchEvents(events, "theatre", today).map((e) => e.id)).toEqual(["title", "venue", "text"]);
  });

  it("needs at least two characters", () => {
    expect(searchEvents([event({})], "n", today)).toEqual([]);
  });
});

describe("data/events.json", () => {
  const events = JSON.parse(
    readFileSync(join(process.cwd(), "..", "data", "events.json"), "utf-8")
  ) as Evenement[];

  it("every event names its source and links to it", () => {
    const unsourced = events.filter((e) => !e.source || !/^https?:\/\//.test(e.url ?? ""));
    expect(unsourced.map((e) => e.id)).toEqual([]);
  });

  it("has a real title, a readable date, a time or none, and no duplicate", () => {
    const wrong = events.filter(
      (e) =>
        !/^\d{4}-\d{2}-\d{2}$/.test(e.date) ||
        !/^(\d{2}:\d{2})?$/.test(e.heure_debut) ||
        /^voir (la fiche|plus)/i.test(e.titre) ||
        /^[ée]quipement\s/i.test(e.lieu_nom ?? "")
    );
    expect(wrong.map((e) => e.id)).toEqual([]);

    const keys = events.map((e) => `${e.titre}|${e.lieu_nom ?? ""}|${e.date}`.toLowerCase());
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
  });
});
