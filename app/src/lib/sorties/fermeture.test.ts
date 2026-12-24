import { describe, expect, it } from "vitest";
import { getLieu } from "@/lib/data/guide";
import { fermetures } from "./fermeture";
import { resolveLieu, withHours } from "./lieux";

const SUNDAY = "2027-01-17";
const TUESDAY = "2027-01-19";
const bar = { nom: "Bar", ouvertures: [[1440 + 18 * 60, 2 * 1440 + 60] as const] };

describe("a place closed on the day of an outing", () => {
  it("is named, with the day", () => {
    expect(fermetures([bar], [SUNDAY, TUESDAY], "20:00")).toEqual([{ nom: "Bar", date: SUNDAY, heure: null }]);
  });
  it("is named when it opens later than the hour chosen", () => {
    expect(fermetures([bar], [TUESDAY], "15:00")).toEqual([{ nom: "Bar", date: TUESDAY, heure: "15:00" }]);
    expect(fermetures([bar], [TUESDAY], null)).toEqual([]);
  });
  it("says nothing without hours, nor on a public holiday", () => {
    expect(fermetures([{ nom: "Chez Karim" }], [SUNDAY], "20:00")).toEqual([]);
    expect(fermetures([bar], ["2026-12-25"], "20:00")).toEqual([]);
  });
  it("takes the hours of the guide, without saving them with the outing", async () => {
    const lieu = (await resolveLieu({ ref: "le-fantome-de-l-opera" }))!;
    expect(lieu).not.toHaveProperty("ouvertures");
    expect(withHours(lieu).ouvertures).toEqual(getLieu("le-fantome-de-l-opera")!.ouvertures);
  });
});
