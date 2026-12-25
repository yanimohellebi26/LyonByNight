import { readFileSync } from "fs";
import { join } from "path";
import type { StyleSpecification } from "maplibre-gl";
import { describe, expect, it } from "vitest";
import { contrast } from "@/lib/utils/contrast";
import { quietStyle } from "./streets";

const style = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": "#fff" },
    },
    { id: "poi_r1", type: "symbol", source: "s", "source-layer": "poi" },
    {
      id: "highway-name-major",
      type: "symbol",
      source: "s",
      "source-layer": "transportation_name",
    },
  ],
} as unknown as StyleSpecification;

describe("street map", () => {
  it("drops the shops of the base map and keeps the names of the streets", () => {
    expect(quietStyle(style, "light").layers.map((l) => l.id)).toEqual(["background", "highway-name-major"]);
  });

  it("draws the rivers so that they stand out from the ground at night", () => {
    const dark = {
      ...style,
      layers: [style.layers[0], { id: "water", type: "fill", source: "s", paint: { "fill-color": "rgb(27,27,29)" } }],
    } as StyleSpecification;
    const [ground, water] = quietStyle(dark, "dark").layers.map((l) => Object.values(l.paint ?? {})[0] as string);
    expect(contrast(water, ground)).toBeGreaterThanOrEqual(3);
  });

  it("has the four metro lines, the two funiculars and their stations", () => {
    const { features } = JSON.parse(readFileSync(join(process.cwd(), "public/metro.geojson"), "utf-8"));
    const of = (kind: string) => features.filter((f: { properties: { kind: string } }) => f.properties.kind === kind);
    expect(
      of("line")
        .map((f: { properties: { ref: string } }) => f.properties.ref)
        .sort(),
    ).toEqual(["A", "B", "C", "D", "F1", "F2"]);
    const stops = of("stop").map((f: { properties: { name: string } }) => f.properties.name);
    expect(stops).toEqual(expect.arrayContaining(["Bellecour", "Gare de Vaise - Gérard Collomb", "Fourvière"]));
  });
});
