import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { getDataFilePath } from "@/lib/utils/data-path";
import { getOpenStatus, openingHours } from "./horaires";
import { clock, hoursOn, lyonNow, nightPart } from "./night";
import type { Lieu } from "@/types";

const texte = (t: string) => ({ texte: t });

describe("opening hours drawn on the night", () => {
  it("reads a week, closed days included", () => {
    const h = texte("Lun-Mar 17h30-23h, Mer-Ven 17h30-23h30, Sam 14h-23h30, Dim fermé");
    expect(hoursOn(h, 1)).toEqual({ state: "open", range: { open: 1050, close: 1380 } });
    expect(hoursOn(h, 0)).toEqual({ state: "closed" });
  });

  it("draws nothing when a part of the text is not understood", () => {
    for (const t of [
      "Mar-Sam",
      "Variable",
      "Tous les jours 17h-1h (2h ven-sam)",
      "Ven-Sam 23h-5h, Dim 18h-0h, Mar 19h-1h (variable selon events)",
      "Mar-Sam 12h30-14h et 19h-22h",
      "Dim-Mar + Jeu 11h30-1h, Mer 16h-1h, Ven-Sam 11h30-3h",
    ]) {
      expect(openingHours(texte(t)), t).toBeNull();
    }
    expect(openingHours(null)).toBeNull();
  });

  it("finds hours to draw for part of the venues only", () => {
    const lieux = JSON.parse(readFileSync(getDataFilePath("merged-geocoded.json"), "utf-8")) as Lieu[];
    const drawn = lieux.filter((l) => openingHours(l.horaires));
    expect(drawn.length).toBeGreaterThan(40);
    expect(drawn.length).toBeLessThan(lieux.length / 5);
  });

  it("keeps the part of the hours between 18:00 and 06:00", () => {
    expect(nightPart({ open: 18 * 60, close: 24 * 60 })).toEqual({ from: 0, to: 0.5 });
    expect(nightPart({ open: 10 * 60, close: 25 * 60 })).toEqual({ from: 0, to: 7 / 12 });
    expect(nightPart({ open: 10 * 60, close: 17 * 60 })).toBeNull();
  });

  it("counts the small hours in the night of the day before, on Lyon time", () => {
    expect(lyonNow(new Date("2026-12-26T00:30:00Z"))).toEqual({ day: 5, minutes: 1530 }); // Saturday 1:30 in Lyon
    expect(lyonNow(new Date("2026-07-14T19:00:00Z"))).toEqual({ day: 2, minutes: 1260 });
  });

  it("writes hours past midnight as a clock does", () => {
    expect(clock(1500, "fr")).toBe("1\u00a0h");
    expect(clock(1410, "en")).toBe("23:30");
  });
});

describe("open now", () => {
  const h = texte("Ven-Sam 23h-5h");
  it("follows a night past midnight", () => {
    expect(getOpenStatus(h, new Date(2026, 11, 25, 23, 30))).toBe("open"); // Friday
    expect(getOpenStatus(h, new Date(2026, 11, 26, 2, 0))).toBe("open");
    expect(getOpenStatus(h, new Date(2026, 11, 27, 4, 30))).toBe("closing_soon"); // Sunday, from Saturday
  });
  it("does not open a venue in the small hours before its first night", () => {
    expect(getOpenStatus(h, new Date(2026, 11, 25, 2, 0))).toBe("closed");
  });
  it("does not call closed what it could not read", () => {
    expect(getOpenStatus(texte("Mar-Sam"), new Date(2026, 11, 28, 20, 0))).toBe("unknown");
    expect(getOpenStatus(texte("Dim-Mar + Jeu 11h30-1h, Mer 16h-1h"), new Date(2026, 11, 24, 20, 0))).toBe("unknown");
  });
});
