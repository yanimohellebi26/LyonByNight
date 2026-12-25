import { useCallback, useEffect, useRef, useState } from "react";
import type { Place } from "@/lib/visite/types";

/** Once the page is quiet, so that a first change does not wait. */
const QUIET = 2500;

/**
 * The places a trip can use. Those of the first trips come with the page; the others, a megabyte
 * of them, are asked for afterwards and only take part once the visitor changes something.
 */
export function useTripPlaces(given: readonly Place[], locale: string) {
  const [all, setAll] = useState<readonly Place[] | null>(null);
  const asked = useRef<Promise<readonly Place[]> | null>(null);

  const ask = useCallback(() => {
    asked.current ??= fetch(`/api/visite?locale=${locale}`)
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) throw new Error("api");
        const rest = json.data as readonly Place[];
        const known = new Set(rest.map((p) => p.id));
        // A place chosen on the map may be one the generator never proposes.
        return [...rest, ...given.filter((p) => !known.has(p.id))];
      })
      .catch(() => {
        // Offline: the places already here still make a trip, and the next change asks again.
        asked.current = null;
        return given;
      });
    return asked.current;
  }, [given, locale]);

  useEffect(() => {
    const timer = setTimeout(() => void ask(), QUIET);
    return () => clearTimeout(timer);
  }, [ask]);

  /** Calls back with every place: at once when they are here, else as soon as they are. */
  const withAll = useCallback(
    (then: (places: readonly Place[]) => void) => {
      if (all) return then(all);
      void ask().then((places) => {
        if (places !== given) setAll(places);
        then(places);
      });
    },
    [all, ask, given],
  );

  return { places: all ?? given, withAll };
}
