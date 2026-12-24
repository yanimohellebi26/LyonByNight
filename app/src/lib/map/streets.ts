import type { FilterSpecification, StyleSpecification } from "maplibre-gl";

/** Street maps drawn from OpenStreetMap and served without a key by OpenFreeMap. */
export const STREET_STYLES = {
  light: "https://tiles.openfreemap.org/styles/bright",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

/** Lines and stations of the Lyon metro and funiculars, from OpenStreetMap. */
export const METRO_DATA = "/metro.geojson";
export const METRO_LINES: FilterSpecification = ["==", ["get", "kind"], "line"];
export const METRO_STOPS: FilterSpecification = ["==", ["get", "kind"], "stop"];

/** Shops and stops of the base map: they would compete with the places of the guide and the metro. */
const NOISE = /^poi|^highway-shield|^road_shield|oneway|^boundary|^airport/;

const DAY: Readonly<Record<string, readonly [string, string]>> = {
  background: ["background-color", "#F4F3F0"],
  water: ["fill-color", "#A9CDE8"],
  "waterway-river": ["line-color", "#A9CDE8"],
};

/** The street style as the guide shows it: less noise, clearer water. */
export function quietStyle(style: StyleSpecification, theme: keyof typeof STREET_STYLES): StyleSpecification {
  return {
    ...style,
    layers: style.layers
      .filter((layer) => !NOISE.test(layer.id))
      .map((layer) => {
        if (layer.type === "symbol" && layer.layout?.["text-field"] && !/water|shield/.test(layer.id)) {
          layer = {
            ...layer,
            layout: { ...layer.layout, "text-field": ["coalesce", ["get", "name:fr"], ["get", "name"]] },
          };
        }
        // From afar the guide names the quarters itself, with their number of places.
        if (layer.id === "label_other") layer = { ...layer, minzoom: 13.6 };
        const colour = theme === "light" ? DAY[layer.id] : undefined;
        return colour
          ? ({
              ...layer,
              paint: { ...layer.paint, [colour[0]]: colour[1] },
            } as typeof layer)
          : layer;
      }),
  };
}

/** The street map is drawn with WebGL: without it, its canvas stays blank. */
export function canDrawStreets(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) !== null;
  } catch {
    return false;
  }
}

export const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
