"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Map, { Layer, Marker, NavigationControl, Source } from "react-map-gl/mapbox";
import type { MapRef } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";
import { useTranslations } from "next-intl";
import { PlaceSymbol } from "@/components/guide/PlaceSymbol";
import { useTheme } from "@/hooks/useTheme";
import { circle, clusterIndex, type Around, type Bounds } from "@/lib/map/clusters";
import { inkFor } from "@/lib/map/ink";
import type { LieuPoint } from "@/types/guide";
import { DrawnMap } from "./DrawnMap";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";
const LYON = { latitude: 45.7578, longitude: 4.832, zoom: 12.6 };

/* The red ink of each theme, for the layers Mapbox paints itself */
const SIGNAL = { light: "#FF4A4A", dark: "#FF7B74" } as const;

/** Mapbox draws with WebGL 2: without it (old or locked browsers), its canvas stays blank. */
function canDrawStreets(): boolean {
  try {
    return document.createElement("canvas").getContext("webgl2") !== null;
  } catch {
    return false;
  }
}

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface MapViewProps {
  readonly places: readonly LieuPoint[];
  /** Picked for a route, in order. */
  readonly chosen: readonly LieuPoint[];
  readonly selected: LieuPoint | null;
  readonly onSelect: (place: LieuPoint | null) => void;
  /** The place pointed at in the list. */
  readonly activeId: string | null;
  readonly around: Around | null;
  readonly district: string | null;
  readonly className?: string;
}

/** Every place on the streets of Lyon, grouped where they would overlap. */
export function MapView(props: MapViewProps) {
  const { places, chosen, selected, onSelect, activeId, around, district, className = "" } = props;
  const t = useTranslations("map");
  const { theme } = useTheme();
  const mapRef = useRef<MapRef>(null);
  const [ready, setReady] = useState(false);
  const [streets, setStreets] = useState(MAPBOX_TOKEN !== "");
  const [view, setView] = useState<{ zoom: number; bounds: Bounds } | null>(null);

  const index = useMemo(() => clusterIndex(places), [places]);
  const marks = useMemo(() => (view ? index.marks(view.zoom, view.bounds) : []), [index, view]);
  const pointed = places.find((p) => p.id === activeId) ?? null;
  // Shown even when the map has it inside a group
  const lit = [selected, pointed].filter(
    (p, i, all): p is LieuPoint => p !== null && all.findIndex((q) => q?.id === p.id) === i
  );

  const readView = useCallback(() => {
    const map = mapRef.current;
    const b = map?.getBounds();
    if (map && b) setView({ zoom: map.getZoom(), bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] });
  }, []);

  /* Mapbox's greys become the inks of the site, each time a style arrives */
  const paintStreets = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    for (const layer of map.getStyle()?.layers ?? []) {
      for (const [property, colour] of inkFor(layer, theme)) {
        if (map.getPaintProperty(layer.id, property as "fill-color") !== colour) {
          map.setPaintProperty(layer.id, property as "fill-color", colour);
        }
      }
    }
  }, [theme]);

  const goTo = useCallback((lat: number, lng: number, zoom: number, offset: [number, number] = [0, 0]) => {
    const map = mapRef.current;
    map?.flyTo({ center: [lng, lat], zoom: Math.max(zoom, map.getZoom()), duration: still() ? 0 : 700, offset });
  }, []);

  useEffect(() => {
    if (!ready || !selected) return;
    // On a phone the card covers the lower half: the place goes above it.
    const low = window.innerWidth < 768;
    goTo(selected.coordonnees.lat, selected.coordonnees.lng, 15, low ? [0, -140] : [0, 0]);
  }, [ready, selected, goTo]);

  useEffect(() => {
    if (ready && around) goTo(around.lat, around.lng, around.radius ? 15.2 - Math.log2(around.radius * 2) : 15);
  }, [ready, around, goTo]);

  /* A district chosen: its places fill the map. Only then, or typing a name would shake it. */
  const framed = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || places.length === 0 || framed.current === district) return;
    framed.current = district;
    if (!district) return;
    const inside = places.filter((p) => p.zone === district);
    if (inside.length === 0) return;
    const lats = inside.map((p) => p.coordonnees.lat);
    const lngs = inside.map((p) => p.coordonnees.lng);
    mapRef.current?.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 50, maxZoom: 15, duration: still() ? 0 : 700 }
    );
  }, [ready, places, district]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (!canDrawStreets()) setStreets(false);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const drawn = <DrawnMap {...props} className="h-full w-full" />;
  if (!streets) return <div className={`overflow-hidden ${className}`}>{drawn}</div>;

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {/* The streets take a few seconds to arrive: the plan holds the place, not a white page. */}
      {!ready && <div className="absolute inset-0">{drawn}</div>}
      <Map
        ref={mapRef}
        initialViewState={LYON}
        style={{ width: "100%", height: "100%" }}
        mapStyle={theme === "dark" ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/light-v11"}
        mapboxAccessToken={MAPBOX_TOKEN}
        performanceMetricsCollection={false}
        onClick={() => onSelect(null)}
        onLoad={() => {
          readView();
          setReady(true);
        }}
        onStyleData={paintStreets}
        onError={({ error }) => {
          // A refused token or a lost canvas: nothing will ever be drawn.
          const status = (error as Error & { status?: number }).status;
          if (status === 401 || status === 403 || /webgl/i.test(error.message)) setStreets(false);
        }}
        onMoveEnd={readView}
      >
        <NavigationControl position="top-right" showCompass={false} />

        {around?.radius && (
          <Source id="around" type="geojson" data={circle(around, around.radius)}>
            <Layer id="around-fill" type="fill" paint={{ "fill-color": SIGNAL[theme], "fill-opacity": 0.08 }} />
            <Layer
              id="around-line"
              type="line"
              paint={{ "line-color": SIGNAL[theme], "line-width": 2, "line-dasharray": [3, 2] }}
            />
          </Source>
        )}
        {around && (
          <Marker latitude={around.lat} longitude={around.lng} anchor="center">
            <span className="block size-5 rounded-full border-4 border-signal bg-background" title={t("my_location")} />
          </Marker>
        )}

        {marks.map((mark) => {
          if (mark.kind === "group") {
            const size = mark.count < 10 ? 34 : mark.count < 100 ? 42 : 52;
            return (
              <Marker key={`group-${mark.id}`} latitude={mark.at.lat} longitude={mark.at.lng} anchor="center">
                <button
                  type="button"
                  data-testid="map-group"
                  aria-label={t("open_group", { count: mark.count })}
                  onClick={(e) => {
                    e.stopPropagation();
                    goTo(mark.at.lat, mark.at.lng, index.opensAt(mark.id));
                  }}
                  className="grid place-items-center rounded-full border-2 border-background bg-primary font-bold text-primary-foreground hover:bg-signal hover:text-signal-foreground"
                  style={{ width: size, height: size }}
                >
                  {mark.count}
                </button>
              </Marker>
            );
          }
          const { place } = mark;
          if (lit.some((p) => p.id === place.id)) return null;
          return (
            <Marker key={place.id} latitude={mark.at.lat} longitude={mark.at.lng} anchor="center">
              <button
                type="button"
                data-testid="map-place"
                aria-label={place.nom}
                title={place.nom}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(place);
                }}
              >
                <PlaceSymbol univers={place.univers} className="size-8 hover:size-9" />
              </button>
            </Marker>
          );
        })}

        {chosen.length > 1 && (
          <Source
            id="route"
            type="geojson"
            data={{
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: chosen.map((p) => [p.coordonnees.lng, p.coordonnees.lat]) },
            }}
          >
            <Layer id="route-line" type="line" paint={{ "line-color": SIGNAL[theme], "line-width": 3 }} />
          </Source>
        )}
        {chosen.map((place, i) => (
          <Marker
            key={`chosen-${place.id}`}
            latitude={place.coordonnees.lat}
            longitude={place.coordonnees.lng}
            anchor="center"
            style={{ zIndex: 3 }}
          >
            <button
              type="button"
              aria-label={place.nom}
              title={place.nom}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(place);
              }}
              className="grid size-8 place-items-center rounded-full border-2 border-background bg-signal font-bold text-signal-foreground"
            >
              {i + 1}
            </button>
          </Marker>
        ))}

        {lit.map((place) => (
          <Marker
            key={`lit-${place.id}`}
            latitude={place.coordonnees.lat}
            longitude={place.coordonnees.lng}
            anchor="center"
            style={{ zIndex: 2 }}
          >
            <span className="relative block">
              <PlaceSymbol univers={place.univers} active className="size-11" />
              <span className="absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap bg-background px-1.5 font-display text-xl font-extrabold leading-tight text-foreground">
                {place.nom}
              </span>
            </span>
          </Marker>
        ))}
      </Map>
    </div>
  );
}
