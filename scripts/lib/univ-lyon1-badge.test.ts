import { describe, expect, it } from "vitest";
import { splitLyon1Badge } from "./univ-lyon1-badge";

const DEC_15 = new Date(2026, 11, 15);

describe("splitLyon1Badge", () => {
  it("strips a one-day badge and its label", () => {
    expect(splitLyon1Badge("15 déc. Événement Et le sexe dans tout ça ?", DEC_15)).toEqual({
      title: "Et le sexe dans tout ça ?",
      date: "2026-12-15",
    });
  });

  it("keeps the start day of a range in one month", () => {
    expect(
      splitLyon1Badge("Du 16 au 18 déc. Événement 3ᵉ édition du congrès Bioressources", DEC_15)
    ).toEqual({ title: "3ᵉ édition du congrès Bioressources", date: "2026-12-16" });
  });

  it("uses the start month of a range across two months", () => {
    expect(splitLyon1Badge("Du 30 déc. au 2 janv. Événement Nouvel an", DEC_15)).toEqual({
      title: "Nouvel an",
      date: "2026-12-30",
    });
  });

  it("puts January after December", () => {
    expect(splitLyon1Badge("05 janv. Événement Des virus de bactéries", DEC_15).date).toBe(
      "2027-01-05"
    );
  });

  it("leaves a title without a badge alone", () => {
    expect(splitLyon1Badge("  Fête de la science  ", DEC_15)).toEqual({
      title: "Fête de la science",
      date: null,
    });
  });
});
