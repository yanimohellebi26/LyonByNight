"use client";

import { useEffect, useState } from "react";
import { lyonNow } from "@/lib/utils/night";

/** The night in progress in Lyon, minute by minute; null until the page is in the browser. */
export function useLyonNow(): ReturnType<typeof lyonNow> | null {
  const [now, setNow] = useState<ReturnType<typeof lyonNow> | null>(null);

  useEffect(() => {
    const update = () => setNow(lyonNow());
    const first = requestAnimationFrame(update);
    const interval = setInterval(update, 60_000);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(interval);
    };
  }, []);

  return now;
}
