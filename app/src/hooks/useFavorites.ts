"use client";

import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "lyon-night-guide-favorites";
const NONE: readonly string[] = [];

/* One list for the whole page: a heart ticked in one place shows everywhere. */
let ids: readonly string[] | null = null;
const listeners = new Set<() => void>();

function load(): readonly string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed : NONE;
  } catch {
    return NONE;
  }
}

const read = () => (ids ??= load());

function write(next: readonly string[]) {
  ids = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or unavailable: kept for this visit only.
  }
  listeners.forEach((notify) => notify());
}

/** Another tab changed the list. */
function handleStorage(e: StorageEvent) {
  if (e.key !== STORAGE_KEY && e.key !== null) return;
  ids = load();
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", handleStorage);
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (listeners.size === 0) window.removeEventListener("storage", handleStorage);
  };
}

const never = () => () => {};

export function useFavorites() {
  const favoriteIds = useSyncExternalStore(subscribe, read, () => NONE);
  const isHydrated = useSyncExternalStore(
    never,
    () => true,
    () => false
  );

  const toggleFavorite = useCallback((id: string) => {
    const current = read();
    write(current.includes(id) ? current.filter((fid) => fid !== id) : [...current, id]);
  }, []);
  const isFavorite = useCallback((id: string) => favoriteIds.includes(id), [favoriteIds]);
  const clearFavorites = useCallback(() => write([]), []);

  return { favoriteIds, toggleFavorite, isFavorite, clearFavorites, count: favoriteIds.length, isHydrated };
}
