"use client";

import Map, { Marker } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";
import { LieuPlan } from "@/components/shared/LieuPhoto";
import { useTheme } from "@/hooks/useTheme";
import { MapPinShape } from "./MapPinShape";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

interface MiniMapProps {
  readonly lat: number;
  readonly lng: number;
  readonly name: string;
  readonly className?: string;
}

export function MiniMap({ lat, lng, name, className = "h-48" }: MiniMapProps) {
  const { theme } = useTheme();

  // Without a Mapbox token, the drawn plan still says where the venue is.
  if (!MAPBOX_TOKEN) {
    return (
      <div className={`relative overflow-hidden ${className}`}>
        <LieuPlan lieu={{ nom: name, photo_cover: null, coordonnees: { lat, lng } }} wide />
      </div>
    );
  }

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
        <Marker latitude={lat} longitude={lng} anchor="bottom">
          <MapPinShape type="bar" active />
        </Marker>
      </Map>
    </div>
  );
}
