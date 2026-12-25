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

type Colours = Readonly<Record<string, Readonly<Record<string, string>>>>;

const DAY: Colours = {
  background: { "background-color": "#F4F3F0" },
  water: { "fill-color": "#A9CDE8" },
  "waterway-river": { "line-color": "#A9CDE8" },
};

/** The dark style draws grey on black: the two rivers must read first, then the streets. */
const NIGHT: Colours = {
  background: { "background-color": "#1B1218" },
  landuse_residential: { "fill-color": "#1F151C" },
  landcover_wood: { "fill-color": "#1F2A22" },
  landuse_park: { "fill-color": "#1F2A22" },
  building: { "fill-color": "#261B23" },
  water: { "fill-color": "#35708F" },
  waterway: { "line-color": "#35708F" },
  water_name: { "text-color": "#DCEBF5", "text-halo-color": "#1B1218" },
  highway_path: { "line-color": "#33262F" },
  highway_minor: { "line-color": "#3A2B36" },
  highway_major_inner: { "line-color": "#4A3845" },
  highway_major_subtle: { "line-color": "#4A3845" },
  highway_motorway_inner: { "line-color": "#4A3845" },
  highway_motorway_subtle: { "line-color": "#4A3845" },
  highway_name_other: { "text-color": "#B9A6B1" },
  highway_name_motorway: { "text-color": "#B9A6B1" },
  place_other: { "text-color": "#A794A0" },
  place_suburb: { "text-color": "#A794A0" },
  place_village: { "text-color": "#A794A0" },
  place_town: { "text-color": "#A794A0" },
};
const COLOURS = { light: DAY, dark: NIGHT } as const;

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
        if (/^(label_other|place_other|place_suburb)$/.test(layer.id)) layer = { ...layer, minzoom: 13.6 };
        const colour = COLOURS[theme][layer.id];
        return colour ? ({ ...layer, paint: { ...layer.paint, ...colour } } as typeof layer) : layer;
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
