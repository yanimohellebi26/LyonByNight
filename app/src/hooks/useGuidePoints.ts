"use client";

import { useEffect, useState } from "react";
import { unpackPoint, type PackedPoint } from "@/lib/guide/filters";
import type { LieuPoint } from "@/types/guide";

/** Every place that matches a query of /api/guide, as dots. Asks nothing while `query` is null. */
export function useGuidePoints(query: string | null): {
  readonly points: readonly LieuPoint[];
  readonly failed: boolean;
} {
  const [state, setState] = useState<{ readonly points: readonly LieuPoint[]; readonly failed: boolean }>({
    points: [],
    failed: false,
  });

  useEffect(() => {
    if (query === null) return;
    const controller = new AbortController();
    fetch(`/api/guide/points?${query}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) throw new Error("api");
        setState({ points: (json.data as PackedPoint[]).map(unpackPoint), failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ points: [], failed: true });
      });
    return () => controller.abort();
  }, [query]);

  return state;
}
