"use client";

import { useSyncExternalStore } from "react";

type Theme = "light" | "dark";

const KEY = "lng-theme";
const listeners = new Set<() => void>();

const read = (): Theme => (document.documentElement.classList.contains("dark") ? "dark" : "light");

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Puts the saved theme on <html>; day is the default. */
export function applySavedTheme() {
  document.documentElement.classList.toggle("dark", localStorage.getItem(KEY) === "dark");
  listeners.forEach((l) => l());
}

function toggleTheme() {
  // Saved only on a click: a visitor who never chose keeps no trace.
  localStorage.setItem(KEY, read() === "dark" ? "light" : "dark");
  applySavedTheme();
}

/** The theme lives in the class of <html>, set before the first paint by the layout. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => "light" as Theme);
  return { theme, toggleTheme };
}
