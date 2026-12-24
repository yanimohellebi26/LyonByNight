"use client";

import { useRef, useState, useCallback, useEffect, useMemo } from "react";
import Map, { Marker, Popup, NavigationControl, GeolocateControl, Source, Layer } from "react-map-gl/mapbox";
import type { MapRef } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";
import Supercluster from "supercluster";
import type { Lieu } from "@/types";
import { LieuMiniCard } from "@/components/cards/LieuMiniCard";
import { useTheme } from "@/hooks/useTheme";
import { inkFor } from "@/lib/map/ink";
import { DrawnMap } from "./DrawnMap";
import { MapPinShape } from "./MapPinShape";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

/* Lyon center coordinates */
const LYON_CENTER = { latitude: 45.7578, longitude: 4.832, zoom: 13 };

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

/* Generate a GeoJSON circle polygon (64 points) */
function createCircleGeoJSON(lat: number, lng: number, radiusKm: number): GeoJSON.Feature<GeoJSON.Polygon> {
  const points = 64;
  const coords: [number, number][] = [];
  const kmPerDegreeLat = 111.32;
  const kmPerDegreeLng = 111.32 * Math.cos((lat * Math.PI) / 180);

  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * 2 * Math.PI;
    coords.push([
      lng + (radiusKm / kmPerDegreeLng) * Math.cos(angle),
      lat + (radiusKm / kmPerDegreeLat) * Math.sin(angle),
    ]);
  }

  return {
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [coords] },
  };
}

interface RadiusCircle {
  readonly lat: number;
  readonly lng: number;
  readonly radiusKm: number;
}

interface MapViewProps {
  readonly lieux: readonly Lieu[];
  readonly hoveredId?: string | null;
  readonly onHover?: (id: string | null) => void;
  readonly className?: string;
  readonly radiusCircle?: RadiusCircle | null;
  /** Pushes the zoom and locate buttons down, below an overlay drawn over the map's top edge. */
  readonly controlsOffsetTop?: number;
  /** Slug of a venue to open and centre once the map is ready. */
  readonly focusSlug?: string | null;
  /** Classes that keep the drawn plan clear of what is laid over the map. */
  readonly drawnInset?: string;
}

type LieuPointProperties = {
  id: string;
  type: string;
  cluster: false;
};

type LieuPoint = GeoJSON.Feature<GeoJSON.Point, LieuPointProperties>;

export function MapView({
  lieux,
  hoveredId,
  onHover,
  className,
  radiusCircle,
  controlsOffsetTop = 0,
  focusSlug,
  drawnInset,
}: MapViewProps) {
  const { theme } = useTheme();
  const [ready, setReady] = useState(false);
  const [streets, setStreets] = useState(MAPBOX_TOKEN !== "");
  const focused = useRef<string | null>(null);
  const mapRef = useRef<MapRef>(null);
  const [selectedLieu, setSelectedLieu] = useState<Lieu | null>(null);
  const [viewport, setViewport] = useState({
    zoom: LYON_CENTER.zoom,
    bounds: undefined as [number, number, number, number] | undefined,
  });

  /* Filter to only lieux with coordinates */
  const geoLieux = useMemo(
    () => lieux.filter((l): l is Lieu & { coordonnees: NonNullable<Lieu["coordonnees"]> } => l.coordonnees != null),
    [lieux]
  );

  /* Build GeoJSON points for supercluster */
  const points: LieuPoint[] = useMemo(
    () =>
      geoLieux.map((l) => ({
        type: "Feature" as const,
        properties: { id: l.id, type: l.type, cluster: false as const },
        geometry: {
          type: "Point" as const,
          coordinates: [l.coordonnees.lng, l.coordonnees.lat],
        },
      })),
    [geoLieux]
  );

  /* Create supercluster index */
  const superclusterIndex = useMemo(() => {
    const index = new Supercluster<LieuPointProperties>({
      radius: 60,
      maxZoom: 16,
    });
    index.load(points);
    return index;
  }, [points]);

  /* Get clusters for current viewport */
  const clusters = useMemo(() => {
    if (!viewport.bounds) return [];
    return superclusterIndex.getClusters(viewport.bounds, Math.floor(viewport.zoom));
  }, [superclusterIndex, viewport]);

  /* Update viewport bounds on move */
  const handleMoveEnd = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const b = map.getBounds();
    if (!b) return;
    setViewport({
      zoom: map.getZoom(),
      bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
    });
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

  const handleMarkerClick = useCallback((lieu: Lieu) => {
    setSelectedLieu(lieu);
    if (lieu.coordonnees && mapRef.current) {
      mapRef.current.flyTo({
        center: [lieu.coordonnees.lng, lieu.coordonnees.lat],
        zoom: 15,
        duration: 800,
      });
    }
  }, []);

  /* Fly to hovered lieu */
  useEffect(() => {
    if (!hoveredId || !mapRef.current) return;
    const lieu = geoLieux.find((l) => l.id === hoveredId);
    if (lieu?.coordonnees) {
      mapRef.current.flyTo({
        center: [lieu.coordonnees.lng, lieu.coordonnees.lat],
        zoom: 15,
        duration: 600,
      });
    }
  }, [hoveredId, geoLieux]);

  /* Open the venue asked for in the address, once */
  useEffect(() => {
    if (!ready || !focusSlug || focused.current === focusSlug) return;
    const lieu = geoLieux.find((l) => l.slug === focusSlug);
    if (!lieu) return;
    focused.current = focusSlug;
    const id = requestAnimationFrame(() => handleMarkerClick(lieu));
    return () => cancelAnimationFrame(id);
  }, [ready, focusSlug, geoLieux, handleMarkerClick]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (!canDrawStreets()) setStreets(false);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  /* Without the street map, a venue asked for in the address opens on the drawn plan */
  const asked = !streets && focusSlug ? (geoLieux.find((l) => l.slug === focusSlug) ?? null) : null;
  const [dismissed, setDismissed] = useState(false);
  const drawnSelection = selectedLieu ?? (dismissed ? null : asked);
  const drawn = (
    <DrawnMap
      lieux={geoLieux}
      selected={drawnSelection}
      onSelect={(lieu) => {
        setSelectedLieu(lieu);
        setDismissed(true);
      }}
      hoveredId={hoveredId ?? null}
      onHover={onHover}
      inset={drawnInset}
      className="h-full w-full"
    />
  );

  if (!streets) return <div className={`overflow-hidden ${className ?? ""}`}>{drawn}</div>;

  return (
    <div className={`relative overflow-hidden ${className ?? ""}`}>
      {/* The streets take a few seconds to arrive: the plan holds the place, not a white page. */}
      {!ready && <div className="absolute inset-0">{drawn}</div>}
      <Map
        ref={mapRef}
        initialViewState={LYON_CENTER}
        style={{ width: "100%", height: "100%" }}
        mapStyle={theme === "dark" ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/light-v11"}
        mapboxAccessToken={MAPBOX_TOKEN}
        performanceMetricsCollection={false}
        onClick={() => setSelectedLieu(null)}
        onLoad={() => {
          handleMoveEnd();
          setReady(true);
        }}
        onStyleData={paintStreets}
        onError={({ error }) => {
          // A refused token or a lost canvas: nothing will ever be drawn.
          const status = (error as Error & { status?: number }).status;
          if (status === 401 || status === 403 || /webgl/i.test(error.message)) setStreets(false);
        }}
        onMoveEnd={handleMoveEnd}
      >
        <NavigationControl
          position="top-right"
          style={controlsOffsetTop ? { marginTop: controlsOffsetTop } : undefined}
        />
        <GeolocateControl position="top-right" />

        {clusters.map((feature) => {
          const [lng, lat] = feature.geometry.coordinates;
          const props = feature.properties;

          /* ─── Cluster marker ─── */
          if (props.cluster) {
            const count = props.point_count;
            const size = count < 10 ? 36 : count < 50 ? 44 : 52;

            return (
              <Marker
                key={`cluster-${feature.id}`}
                latitude={lat}
                longitude={lng}
                anchor="center"
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  const zoom = superclusterIndex.getClusterExpansionZoom(feature.id as number);
                  mapRef.current?.flyTo({
                    center: [lng, lat],
                    zoom,
                    duration: 500,
                  });
                }}
              >
                <div
                  className="flex cursor-pointer items-center justify-center rounded-full border-2 border-background bg-primary text-sm font-bold text-primary-foreground transition-transform hover:scale-110"
                  style={{ width: size, height: size }}
                >
                  {count}
                </div>
              </Marker>
            );
          }

          /* ─── Individual marker ─── */
          const lieu = geoLieux.find((l) => l.id === props.id);
          if (!lieu) return null;

          const isHovered = lieu.id === hoveredId;

          return (
            <Marker
              key={lieu.id}
              latitude={lat}
              longitude={lng}
              anchor="bottom"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                handleMarkerClick(lieu);
              }}
            >
              <div
                className="cursor-pointer"
                onMouseEnter={() => onHover?.(lieu.id)}
                onMouseLeave={() => onHover?.(null)}
              >
                <MapPinShape type={lieu.type} active={isHovered || lieu.id === selectedLieu?.id} />
              </div>
            </Marker>
          );
        })}

        {selectedLieu?.coordonnees && (
          <Popup
            latitude={selectedLieu.coordonnees.lat}
            longitude={selectedLieu.coordonnees.lng}
            anchor="bottom"
            offset={40}
            closeOnClick={false}
            onClose={() => setSelectedLieu(null)}
            maxWidth="none"
            className="lieu-popup"
          >
            <div className="w-64 font-sans text-base text-foreground [&>a]:border-b-0" data-testid="map-popup">
              <LieuMiniCard lieu={selectedLieu} />
            </div>
          </Popup>
        )}

        {/* Radius circle overlay */}
        {radiusCircle && (
          <Source
            id="radius-circle"
            type="geojson"
            data={createCircleGeoJSON(radiusCircle.lat, radiusCircle.lng, radiusCircle.radiusKm)}
          >
            <Layer
              id="radius-fill"
              type="fill"
              paint={{
                "fill-color": SIGNAL[theme],
                "fill-opacity": 0.08,
              }}
            />
            <Layer
              id="radius-border"
              type="line"
              paint={{
                "line-color": SIGNAL[theme],
                "line-width": 2,
                "line-opacity": 0.5,
                "line-dasharray": [3, 2],
              }}
            />
          </Source>
        )}
      </Map>
    </div>
  );
}
