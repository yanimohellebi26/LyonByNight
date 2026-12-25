"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Map, { Layer, Marker, NavigationControl, Source } from "react-map-gl/maplibre";
import type { MapRef } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import { useStreetStyle } from "@/hooks/useStreetStyle";
import { CityPlan } from "@/components/plan/CityPlan";
import { still } from "@/lib/map/streets";
import type { Coordonnees } from "@/types";
import { MetroLayers } from "./MetroLayers";
import { QuietDots } from "./QuietDots";
import type { StreetPlanProps } from "./StreetPlan";

const CITY: [[number, number], [number, number]] = [
  [4.795, 45.728],
  [4.885, 45.785],
];

interface Placed {
  readonly id: string;
  readonly nom: string;
  readonly at: Coordonnees;
  readonly rank: number;
}

const placed = (list: StreetPlanProps["venues"] = []): Placed[] =>
  list.flatMap((v, i) => (v.coordonnees ? [{ id: v.id, nom: v.nom, at: v.coordonnees, rank: i + 1 }] : []));

/** A few places on the real streets, numbered when they follow each other. */
export default function StreetCanvas(props: StreetPlanProps) {
  const {
    venues,
    others,
    othersFrom,
    stops,
    route = false,
    activeId = null,
    onActive,
    onPick,
    label,
    className = "",
    testId,
  } = props;
  const { style, theme, failed, fail } = useStreetStyle();
  const ref = useRef<MapRef>(null);
  const [ready, setReady] = useState(false);
  const dots = useMemo(() => placed(venues), [venues]);
  const numbered = useMemo(() => placed(stops), [stops]);

  const shown = numbered.length > 0 ? numbered : dots;
  const quiet = useMemo(() => {
    const above = new Set(shown.map((p) => p.id));
    return placed(others).filter((p) => !above.has(p.id));
  }, [others, shown]);
  const pointed = activeId ? quiet.find((p) => p.id === activeId) : undefined;
  const key = shown.map((p) => p.id).join();
  useEffect(() => {
    if (!ready) return;
    const duration = still() ? 0 : 600;
    if (shown.length === 0) return void ref.current?.fitBounds(CITY, { duration });
    const lats = shown.map((p) => p.at.lat);
    const lngs = shown.map((p) => p.at.lng);
    ref.current?.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 60, maxZoom: 15.5, duration },
    );
    // Moves when the places change, not each time the page draws itself again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);

  if (failed) return <CityPlan {...props} />;

  const name = (p: Placed) => (
    <span className="absolute left-1/2 top-full mt-0.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-card px-2 py-0.5 text-sm font-semibold text-foreground shadow-[0_1px_4px_rgb(0_0_0/0.35)]">
      {p.nom}
    </span>
  );
  const line = numbered.map((p) => [p.at.lng, p.at.lat]);
  const mark = (p: Placed, content: React.ReactNode, z: number) => (
    <Marker
      key={p.id}
      latitude={p.at.lat}
      longitude={p.at.lng}
      anchor="center"
      style={{ zIndex: p.id === activeId ? 5 : z }}
    >
      <button
        type="button"
        aria-label={p.nom}
        title={p.nom}
        onClick={() => onPick?.(p.id)}
        onMouseEnter={() => onActive?.(p.id)}
        onMouseLeave={() => onActive?.(null)}
        onFocus={() => onActive?.(p.id)}
        onBlur={() => onActive?.(null)}
        className={`relative block ${onPick ? "" : "cursor-default"}`}
      >
        {content}
        {p.id === activeId && name(p)}
      </button>
    </Marker>
  );

  return (
    <div
      role="group"
      aria-label={label}
      data-testid={testId ?? "city-plan"}
      className={`overflow-hidden bg-secondary ${className}`}
    >
      {style && (
        <Map
          ref={ref}
          initialViewState={{ bounds: CITY }}
          style={{ width: "100%", height: "100%" }}
          mapStyle={style}
          dragRotate={false}
          pitchWithRotate={false}
          touchPitch={false}
          cooperativeGestures={false}
          scrollZoom={false}
          attributionControl={{ compact: true }}
          onLoad={() => setReady(true)}
          onError={({ error }) => {
            if (/webgl/i.test(error.message)) fail();
          }}
        >
          <NavigationControl position="top-right" showCompass={false} />
          <MetroLayers theme={theme} />
          {route && line.length > 1 && (
            <Source
              id="route"
              type="geojson"
              data={{
                type: "Feature",
                properties: {},
                geometry: { type: "LineString", coordinates: line },
              }}
            >
              <Layer
                id="route-line"
                type="line"
                layout={{ "line-cap": "round" }}
                paint={{
                  "line-color": theme === "dark" ? "#E9ECF4" : "#1B2030",
                  "line-width": 2.5,
                  "line-dasharray": [0.5, 2],
                }}
              />
            </Source>
          )}
          {quiet.length > 0 && <QuietDots places={quiet} from={othersFrom} onActive={onActive} onPick={onPick} />}
          {pointed && (
            <Marker
              latitude={pointed.at.lat}
              longitude={pointed.at.lng}
              anchor="center"
              style={{ zIndex: 5, pointerEvents: "none" }}
            >
              <span className="relative block">
                <span className="block size-3.5 rounded-full border-2 border-card bg-primary" />
                {name(pointed)}
              </span>
            </Marker>
          )}
          {dots.map((p) =>
            mark(
              p,
              <span
                className={`block rounded-full border-[3px] border-card bg-signal shadow-[0_1px_4px_rgb(0_0_0/0.5)] ${p.id === activeId ? "size-7" : "size-5"}`}
              />,
              2,
            ),
          )}
          {numbered.map((p) =>
            mark(
              p,
              <span
                className={`grid size-9 place-items-center rounded-full border-2 border-card text-base font-bold shadow-[0_1px_4px_rgb(0_0_0/0.5)] ${p.id === activeId ? "bg-foreground text-background" : "bg-signal text-signal-foreground"}`}
              >
                {p.rank}
              </span>,
              3,
            ),
          )}
        </Map>
      )}
    </div>
  );
}
