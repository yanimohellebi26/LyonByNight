"use client";

import { useLayoutEffect } from "react";
import { applySavedTheme } from "@/hooks/useTheme";

/** Changing language rebuilds <html> and drops its class: put the saved theme back. */
export function ThemeSync() {
  useLayoutEffect(applySavedTheme, []);
  return null;
}
