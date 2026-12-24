"use client";

import Map, { Marker } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";
import { useTheme } from "@/hooks/useTheme";
import { PlaceSymbol } from "@/components/guide/PlaceSymbol";
import type { Univers } from "@/types/guide";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

/** Without a token the page does without the street map: the drawn plan is above. */
export const hasStreetMap = MAPBOX_TOKEN !== "";

interface MiniMapProps {
  readonly lat: number;
  readonly lng: number;
  readonly univers: Univers;
  readonly className?: string;
}

export function MiniMap({ lat, lng, univers, className = "h-48" }: MiniMapProps) {
  const { theme } = useTheme();

  return (
    <div className={`overflow-hidden ${className}`}>
      <Map
        initialViewState={{ latitude: lat, longitude: lng, zoom: 15 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle={theme === "dark" ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/light-v11"}
        mapboxAccessToken={MAPBOX_TOKEN}
        performanceMetricsCollection={false}
        interactive={false}
      >
        <Marker latitude={lat} longitude={lng} anchor="center">
          <PlaceSymbol univers={univers} active className="size-9" />
        </Marker>
      </Map>
    </div>
  );
}
