"use client";

import { Layer, Source } from "react-map-gl/maplibre";
import { METRO_DATA, METRO_LINES, METRO_STOPS } from "@/lib/map/streets";

/** The metro in its own colours: what people in Lyon find their way with. */
export function MetroLayers({ theme }: { readonly theme: "light" | "dark" }) {
  const paper = theme === "light" ? "#FFFFFF" : "#11141C";
  const ink = theme === "light" ? "#1B2030" : "#E9ECF4";
  return (
    <Source id="metro" type="geojson" data={METRO_DATA} attribution="© OpenStreetMap">
      <Layer
        id="metro-edge"
        type="line"
        filter={METRO_LINES}
        layout={{ "line-join": "round", "line-cap": "round" }}
        paint={{
          "line-color": paper,
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 3.5, 16, 8],
          "line-opacity": 0.8,
        }}
      />
      <Layer
        id="metro-line"
        type="line"
        filter={METRO_LINES}
        layout={{ "line-join": "round", "line-cap": "round" }}
        paint={{
          "line-color": ["get", "colour"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2, 16, 4.5],
        }}
      />
      <Layer
        id="metro-stop"
        type="circle"
        filter={METRO_STOPS}
        minzoom={12}
        paint={{
          "circle-color": paper,
          "circle-stroke-color": ["get", "colour"],
          "circle-stroke-width": 2.5,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 2.5, 16, 6],
        }}
      />
      <Layer
        id="metro-name"
        type="symbol"
        filter={METRO_STOPS}
        minzoom={13.2}
        layout={{
          "text-field": ["concat", "M ", ["get", "lines"], "  ", ["get", "name"]],
          "text-font": ["Noto Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 13, 11, 16, 13],
          "text-variable-anchor": ["left", "right", "top", "bottom"],
          "text-radial-offset": 0.8,
          "text-justify": "auto",
          "text-max-width": 9,
          "symbol-sort-key": ["-", 0, ["get", "rank"]],
        }}
        paint={{
          "text-color": ink,
          "text-halo-color": paper,
          "text-halo-width": 1.6,
        }}
      />
    </Source>
  );
}
