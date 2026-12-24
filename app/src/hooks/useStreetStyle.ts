"use client";

import { useEffect, useState } from "react";
import type { StyleSpecification } from "maplibre-gl";
import { useTheme } from "@/hooks/useTheme";
import { STREET_STYLES, canDrawStreets, quietStyle } from "@/lib/map/streets";

type Theme = keyof typeof STREET_STYLES;
const loaded = new Map<Theme, Promise<StyleSpecification>>();

function load(theme: Theme): Promise<StyleSpecification> {
  const known = loaded.get(theme);
  if (known) return known;
  const style = fetch(STREET_STYLES[theme]).then(async (res) => {
    if (!res.ok) throw new Error(`style ${res.status}`);
    return quietStyle(await res.json(), theme);
  });
  // A failure is not remembered: the next map tries again.
  style.catch(() => loaded.delete(theme));
  loaded.set(theme, style);
  return style;
}

/** The street style of the current theme; `failed` when the map cannot be shown. */
export function useStreetStyle() {
  const { theme } = useTheme();
  const [style, setStyle] = useState<{
    theme: Theme;
    value: StyleSpecification;
  } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stale = false;
    const ask = canDrawStreets() ? load(theme) : Promise.reject(new Error("webgl"));
    ask.then(
      (value) => !stale && setStyle({ theme, value }),
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [theme]);

  return {
    style: style?.value ?? null,
    theme,
    failed,
    fail: () => setFailed(true),
  };
}
