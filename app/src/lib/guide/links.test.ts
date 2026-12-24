import { describe, expect, it } from "vitest";
import { getGuide, getLieu } from "@/lib/data/guide";
import { lieuJsonLd } from "./json-ld";
import { directionsTo, instagramUrl, reportUrl } from "./links";

describe("links of a place", () => {
  it("reads every form an Instagram account has in the data", () => {
    for (const value of [
      "@mos_pub",
      "https://mos_pub",
      "https://www.instagram.com/mos_pub/",
      "instagram.com/mos_pub?hl=fr",
    ]) {
      expect(instagramUrl(value)).toBe("https://www.instagram.com/mos_pub/");
    }
  });

  it("goes to the street when there is one, else to the position", () => {
    const base = { nom: "Test", arrondissement: "1er", commune: "Lyon", coordonnees: { lat: 45.76, lng: 4.83 } };
    expect(decodeURIComponent(directionsTo({ ...base, adresse: "1 rue X, 69001 Lyon" }))).toContain(
      "Test, 1 rue X, Lyon 1er"
    );
    expect(decodeURIComponent(directionsTo({ ...base, adresse: null }))).toContain("destination=45.76,4.83");
  });

  it("opens an issue that names the place", () => {
    const url = new URL(reportUrl({ id: "x1", nom: "Café & Co", slug: "cafe-co" }, "fr"));
    expect(url.searchParams.get("title")).toBe("Erreur sur une fiche : Café & Co");
    expect(url.searchParams.get("body")).toContain("/fr/lieu/cafe-co\nx1");
  });
});

describe("what search engines read", () => {
  it("never holds a rating, a price range or a photo", () => {
    for (const lieu of getGuide()) {
      expect(JSON.stringify(lieuJsonLd(lieu))).not.toMatch(/aggregateRating|priceRange|"image"/);
    }
  });

  it("gives the hours of each opening", () => {
    const lieu = { ...getLieu("le-sucre-club")!, ouvertures: [[8250, 8820]] as const };
    expect(lieuJsonLd(lieu)).toMatchObject({
      "@type": "NightClub",
      openingHoursSpecification: [{ dayOfWeek: "Saturday", opens: "17:30", closes: "03:00" }],
    });
  });
});
