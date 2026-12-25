"use client";

import { useEffect, useEffectEvent, useMemo } from "react";
import { Layer, Source, useMap } from "react-map-gl/maplibre";
import type { MapMouseEvent } from "maplibre-gl";
import { nearest } from "@/lib/geo/plan-view";
import type { Coordonnees } from "@/types";

const ID = "quiet-dots";
/** Around the pointer, in pixels: a finger needs more room than a mouse. */
const REACH = { mouse: 8, touch: 18 } as const;

interface QuietDotsProps {
  readonly places: readonly { readonly id: string; readonly at: Coordonnees }[];
  /** Zoom from which they are drawn. */
  readonly from?: number;
  readonly onActive?: (id: string | null) => void;
  readonly onPick?: (id: string) => void;
}

/**
 * The places around the ones that matter, drawn by the map itself: as buttons, three thousand of them froze
 * the page and stood in the way of the keyboard. Each is also in a list or a search beside the map.
 */
export function QuietDots({ places, from = 0, onActive, onPick }: QuietDotsProps) {
  const { current: map } = useMap();
  const data = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: places.map(({ id, at }) => ({
        type: "Feature" as const,
        properties: { id },
        geometry: { type: "Point" as const, coordinates: [at.lng, at.lat] },
      })),
    }),
    [places],
  );

  const say = useEffectEvent((id: string | null) => {
    if (map && onPick) map.getCanvas().style.cursor = id ? "pointer" : "";
    onActive?.(id);
  });
  const pick = useEffectEvent((id: string) => onPick?.(id));

  useEffect(() => {
    if (!map) return;
    const canvas = map.getCanvas();
    let hovered: string | null = null;

    /** Null too over a button of the map, which answers for itself. */
    const dotAt = (e: MapMouseEvent, reach: number): string | null => {
      if (e.originalEvent.target !== canvas || !map.getLayer(ID)) return null;
      const { x, y } = e.point;
      const found = map.queryRenderedFeatures(
        [
          [x - reach, y - reach],
          [x + reach, y + reach],
        ],
        { layers: [ID] },
      );
      const dots = found.flatMap(({ geometry, properties }) =>
        geometry.type === "Point"
          ? [{ id: String(properties.id), ...pixel(map.project(geometry.coordinates as [number, number])) }]
          : [],
      );
      return nearest(dots, x, y, reach + 7)?.id ?? null;
    };
    const hover = (id: string | null) => {
      if (id === hovered) return;
      hovered = id;
      say(id);
    };
    const move = (e: MapMouseEvent) => hover(dotAt(e, REACH.mouse));
    const leave = () => hover(null);
    const click = (e: MapMouseEvent) => {
      const touch = (e.originalEvent as Partial<PointerEvent>).pointerType === "touch";
      const id = dotAt(e, touch ? REACH.touch : REACH.mouse);
      if (id) pick(id);
    };

    map.on("mousemove", move);
    map.on("mouseout", leave);
    map.on("click", click);
    return () => {
      map.off("mousemove", move);
      map.off("mouseout", leave);
      map.off("click", click);
    };
  }, [map]);

  // The colours of the band the map stands in, day or night.
  const ink = map && getComputedStyle(map.getContainer());
  return (
    <Source id={ID} type="geojson" data={data}>
      <Layer
        id={ID}
        type="circle"
        minzoom={from}
        paint={{
          "circle-radius": 5,
          "circle-color": ink?.getPropertyValue("--muted-foreground").trim() || "#695562",
          "circle-stroke-width": 2,
          "circle-stroke-color": ink?.getPropertyValue("--card").trim() || "#FFFFFF",
        }}
      />
    </Source>
  );
}

const pixel = ({ x, y }: { readonly x: number; readonly y: number }) => ({ x, y });
