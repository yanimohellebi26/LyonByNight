"use client";

import { useCallback, useState } from "react";
import { haversineDistance } from "@/lib/utils/geo";

const LYON = { lat: 45.758, lng: 4.835 };
/** Further than this, "near me" would list places an hour away. */
const REACH_KM = 25;

export type NearMeState = "idle" | "asking" | "refused" | "far";

/** Asks for the position only when told to, and rounds it to about 100 m: it ends up in the address. */
export function useNearMe(onFound: (point: string) => void) {
  const [state, setState] = useState<NearMeState>("idle");

  const locate = useCallback(() => {
    if (!navigator.geolocation) return setState("refused");
    setState("asking");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const { latitude: lat, longitude: lng } = coords;
        if (haversineDistance(lat, lng, LYON.lat, LYON.lng) > REACH_KM) return setState("far");
        setState("idle");
        onFound(`${lat.toFixed(3)},${lng.toFixed(3)}`);
      },
      () => setState("refused"),
      { timeout: 10_000, maximumAge: 60_000 }
    );
  }, [onFound]);

  return { state, locate };
}
