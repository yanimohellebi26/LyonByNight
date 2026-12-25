"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import Map, { GeolocateControl, Layer, Marker, NavigationControl, ScaleControl, Source } from "react-map-gl/maplibre";
import type { MapRef } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import { useTranslations } from "next-intl";
import { PlaceSymbol } from "@/components/guide/PlaceSymbol";
import { useStreetStyle } from "@/hooks/useStreetStyle";
import { circle, clusterIndex, type Around, type Bounds } from "@/lib/map/clusters";
import { countQuarters, quarterMarks, type QuarterCounts } from "@/lib/map/quarters";
import { still } from "@/lib/map/streets";
import type { LieuPoint } from "@/types/guide";
import { DrawnMap } from "./DrawnMap";
import { MetroLayers } from "./MetroLayers";

const LYON = { latitude: 45.7598, longitude: 4.8395, zoom: 12.9 };
/** Below this zoom the map answers "which part of town", above it "which place". */
const QUARTER_ZOOM = 13.6;
/** From here names fit beside the marks. */
const NAME_ZOOM = 16;

const SIGNAL = { light: "#C4124A", dark: "#FF7FA3" } as const;

interface MapViewProps {
  readonly places: readonly LieuPoint[];
  /** The places of each quarter, given until `places` are there. */
  readonly quarters?: QuarterCounts;
  /** Picked for a route, in order. */
  readonly chosen: readonly LieuPoint[];
  readonly selected: LieuPoint | null;
  readonly onSelect: (place: LieuPoint | null) => void;
  /** The streets are there, or never will be. */
  readonly onDrawn?: () => void;
  /** The place pointed at in the list. */
  readonly activeId: string | null;
  readonly around: Around | null;
  readonly district: string | null;
  readonly className?: string;
}

/** Every place on the streets of Lyon, grouped where they would overlap. */
export function MapView(props: MapViewProps) {
  const { places, quarters: given, chosen, selected, onSelect, onDrawn, activeId, around, district, className = "" } = props;
  const t = useTranslations("map");
  const { style, theme, failed, fail } = useStreetStyle();
  const mapRef = useRef<MapRef>(null);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<{ zoom: number; bounds: Bounds } | null>(null);

  const index = useMemo(() => clusterIndex(places), [places]);
  const wide = view !== null && view.zoom < QUARTER_ZOOM;
  const marks = useMemo(() => (view && !wide ? index.marks(view.zoom, view.bounds) : []), [index, view, wide]);
  const counts = useMemo(() => given ?? countQuarters(places), [given, places]);
  const quarters = useMemo(() => (view && wide ? quarterMarks(counts, view.zoom) : []), [counts, view, wide]);
  const named = view !== null && view.zoom >= NAME_ZOOM;
  const pointed = places.find((p) => p.id === activeId) ?? null;
  // Shown even when the map has it inside a group
  const lit = [selected, pointed].filter(
    (p, i, all): p is LieuPoint => p !== null && all.findIndex((q) => q?.id === p.id) === i,
  );

  const readView = useCallback(() => {
    const map = mapRef.current;
    const b = map?.getBounds();
    if (map && b)
      setView({
        zoom: map.getZoom(),
        bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
      });
  }, []);

  const drawn = useEffectEvent(() => onDrawn?.());
  useEffect(() => {
    if (ready || failed) drawn();
  }, [ready, failed]);

  const goTo = useCallback((lat: number, lng: number, zoom: number, offset: [number, number] = [0, 0]) => {
    const map = mapRef.current;
    map?.flyTo({
      center: [lng, lat],
      zoom: Math.max(zoom, map.getZoom()),
      duration: still() ? 0 : 700,
      offset,
    });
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
    const inside = places.filter((p) => p.zone === district);
    // From one district to another, the places of the new one come a moment later.
    if (district && inside.length === 0) return;
    framed.current = district;
    if (!district) return;
    const lats = inside.map((p) => p.coordonnees.lat);
    const lngs = inside.map((p) => p.coordonnees.lng);
    mapRef.current?.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 50, maxZoom: 15, duration: still() ? 0 : 700 },
    );
  }, [ready, places, district]);

  if (failed) {
    return (
      <div className={`overflow-hidden ${className}`}>
        <DrawnMap {...props} className="h-full w-full" />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {!ready && <div className="absolute inset-0 animate-pulse bg-secondary" aria-hidden="true" />}
      {style && (
        <Map
          ref={mapRef}
          initialViewState={LYON}
          minZoom={9.5}
          style={{ width: "100%", height: "100%" }}
          mapStyle={style}
          dragRotate={false}
          pitchWithRotate={false}
          touchPitch={false}
          attributionControl={{ compact: true }}
          locale={{
            "NavigationControl.ZoomIn": t("zoom_in"),
            "NavigationControl.ZoomOut": t("zoom_out"),
            "GeolocateControl.FindMyLocation": t("find_me"),
            "GeolocateControl.LocationNotAvailable": t("find_me_off"),
          }}
          onClick={() => onSelect(null)}
          // The quarters do not wait for the drawing of the streets under them.
          onStyleData={() => view === null && readView()}
          onLoad={() => {
            readView();
            setReady(true);
          }}
          onError={({ error }) => {
            if (/webgl/i.test(error.message)) fail();
          }}
          onMoveEnd={readView}
        >
          <NavigationControl position="bottom-right" showCompass={false} />
          <GeolocateControl position="bottom-right" fitBoundsOptions={{ maxZoom: 15 }} />
          <ScaleControl position="bottom-left" />
          <MetroLayers theme={theme} />

          {quarters.map(({ quarter, count }) => (
            <Marker key={quarter.id} latitude={quarter.lat} longitude={quarter.lng} anchor="center">
              <button
                type="button"
                data-testid="map-quarter"
                aria-label={t("open_quarter", { name: quarter.nom, count })}
                onClick={(e) => {
                  e.stopPropagation();
                  goTo(quarter.lat, quarter.lng, 15);
                }}
                className="flex h-8 items-center gap-2 whitespace-nowrap rounded-full bg-card pl-3 pr-1 text-sm font-semibold text-foreground shadow-[0_1px_4px_rgb(0_0_0/0.35)] hover:bg-primary hover:text-primary-foreground"
              >
                {quarter.nom}
                <span className="grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold tabular-nums text-primary-foreground">
                  {count}
                </span>
              </button>
            </Marker>
          ))}

          {around?.radius && (
            <Source id="around" type="geojson" data={circle(around, around.radius)}>
              <Layer id="around-fill" type="fill" paint={{ "fill-color": SIGNAL[theme], "fill-opacity": 0.08 }} />
              <Layer
                id="around-line"
                type="line"
                paint={{
                  "line-color": SIGNAL[theme],
                  "line-width": 2,
                  "line-dasharray": [3, 2],
                }}
              />
            </Source>
          )}
          {around && (
            <Marker latitude={around.lat} longitude={around.lng} anchor="center">
              <span
                className="block size-5 rounded-full border-4 border-signal bg-background"
                title={t("my_location")}
              />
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
                    className="grid place-items-center rounded-full border-2 border-primary bg-card font-bold tabular-nums text-foreground shadow-[0_1px_4px_rgb(0_0_0/0.35)] hover:bg-primary hover:text-primary-foreground"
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
                  <span className="relative block">
                    <PlaceSymbol univers={place.univers} className="size-8 hover:size-9" />
                    {named && (
                      <span className="absolute left-1/2 top-full max-w-32 -translate-x-1/2 truncate rounded-sm bg-card/90 px-1 text-xs font-semibold text-foreground">
                        {place.nom}
                      </span>
                    )}
                  </span>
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
                geometry: {
                  type: "LineString",
                  coordinates: chosen.map((p) => [p.coordonnees.lng, p.coordonnees.lat]),
                },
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
                <span className="absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap rounded-md bg-card px-2 py-0.5 font-semibold text-foreground shadow-[0_1px_4px_rgb(0_0_0/0.35)]">
                  {place.nom}
                </span>
              </span>
            </Marker>
          ))}
        </Map>
      )}
      {ready && wide === false && (
        <button
          type="button"
          onClick={() =>
            mapRef.current?.flyTo({
              center: [LYON.longitude, LYON.latitude],
              zoom: LYON.zoom,
              duration: still() ? 0 : 700,
            })
          }
          className="absolute right-3 top-16 z-10 min-h-10 rounded-md bg-card px-3 font-semibold text-foreground shadow-[0_1px_4px_rgb(0_0_0/0.35)] hover:bg-secondary md:top-[4.25rem]"
        >
          {t("whole_city")}
        </button>
      )}
    </div>
  );
}
