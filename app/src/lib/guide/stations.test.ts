import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import { haversineDistance } from "@/lib/utils/geo";
import { filterGuide, parseFilters } from "./filters";
import { STATION_RADIUS, STATIONS, stationIn } from "./stations";

const list = (q: string) => filterGuide(getGuide(), parseFilters(new URLSearchParams({ q })), 1200);

describe("the metro stations", () => {
  it("are those the map draws, at the same place", () => {
    const { features } = JSON.parse(readFileSync(join(process.cwd(), "public", "metro.geojson"), "utf-8")) as {
      features: { properties: { kind: string; name: string }; geometry: { coordinates: number[] } }[];
    };
    const drawn = features
      .filter((f) => f.properties.kind === "stop")
      .map(({ properties: { name }, geometry: { coordinates: [lng, lat] } }) => ({ nom: name, lat, lng }));
    expect(STATIONS.map(({ nom, lat, lng }) => ({ nom, lat, lng }))).toEqual(drawn);
  });

  it.each([
    ["Ampère", "Ampère - Victor Hugo", ""],
    ["Place Guichard", "Place Guichard - Bourse du Travail", ""],
    ["bar métro Bellecour", "Bellecour", "bar"],
    ["pub near metro Saxe-Gambetta", "Saxe - Gambetta", "pub"],
    ["gare part-dieu", "Gare Part-Dieu - Vivier Merle", ""],
  ])("%s names one", (query, nom, rest) => {
    expect(stationIn(query)).toMatchObject({ station: { nom }, rest });
  });

  it.each(["rue Garibaldi", "rue de la République", "Croix-Rousse", "Bellecour", "bouchon", "cours Gambetta"])(
    "%s does not",
    (query) => expect(stationIn(query)).toBeNull(),
  );

  it("bring the places around them, the nearest first", () => {
    for (const q of ["Ampère", "Place Guichard", "Grange Blanche", "Hôtel de Ville", "restaurant Saxe Gambetta"]) {
      const { lieux, station } = list(q);
      const at = STATIONS.find((s) => s.nom === station)!;
      expect(lieux.length, q).toBeGreaterThan(5);
      const far = lieux.map(({ lieu: { coordonnees: c } }) => haversineDistance(c.lat, c.lng, at.lat, at.lng));
      expect(Math.max(...far), q).toBeLessThanOrEqual(STATION_RADIUS);
      expect([...far].sort((a, b) => a - b), q).toEqual(far);
    }
  });

  it("a place whose name holds that of a station stays first", () => {
    expect(list("Hôtel de Ville de Villeurbanne").lieux[0].lieu.nom).toMatch(/Villeurbanne/);
  });
});
