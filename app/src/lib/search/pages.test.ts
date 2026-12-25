import { describe, expect, it } from "vitest";
import { searchPages } from "./pages";

const ids = (q: string, lang: "fr" | "en" = "fr") => {
  const { groups, practical } = searchPages(q, lang);
  return [...groups, ...practical].map((r) => r.href);
};

describe("the pages the search leads to", () => {
  it.each(["language exchange", "échange de langues", "tandem", "learn French"])("%s: the language groups first", (q) => {
    expect(ids(q, "en")[0]).toBe("/rencontrer#langues");
    expect(searchPages(q, "en").sure).toBe(true);
  });

  it.each(["transport card", "abonnement", "ticket de métro", "carte TCL"])("%s: the tickets", (q) => {
    expect(ids(q)).toContain("/visiter#tcl-tickets");
  });

  it("finds an association by its name or by what it does", () => {
    expect(ids("AEGEE")).toEqual([expect.stringMatching(/#aegee/)]);
    expect(ids("frisbee").length).toBeGreaterThan(0);
  });

  it("speaks the language of the page", () => {
    expect(searchPages("last metro", "en").practical[0].title).toBe("Getting home");
    expect(searchPages("vélo'v", "en").practical[0].title).toBe("Vélo'v shared bikes");
  });

  it("makes nothing up for what the site does not cover", () => {
    for (const q of ["bank account", "supermarket", "xyzzqq", "a", "bouchon"]) expect(ids(q), q).toEqual([]);
  });
});
