"use client";

import { useEffect, useRef } from "react";

/** For a line of buttons that slides on a phone: it opens on the choice already made. */
export function useChosenInView<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const line = ref.current;
    const chosen = line?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (line && chosen) line.scrollLeft = chosen.offsetLeft - line.offsetLeft - 16;
  }, []);
  return ref;
}
