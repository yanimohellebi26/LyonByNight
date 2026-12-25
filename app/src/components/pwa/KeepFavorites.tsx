"use client";

import { useEffect } from "react";
import { useLocale } from "next-intl";
import { useFavorites } from "@/hooks/useFavorites";
import { parisToday } from "@/lib/calendar/paris";
import { OFFLINE_KEY, OFFLINE_MAX, type OfflineCopy } from "@/lib/guide/offline";

/** After the page itself: nothing on the screen waits for this. */
const LATER = 3000;

function kept(): OfflineCopy | null {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_KEY) ?? "null") as OfflineCopy | null;
  } catch {
    return null;
  }
}

/** Keeps the address, hours and phone of the favourites in this browser, for the offline page. Once a day at most. */
export function KeepFavorites() {
  const locale = useLocale();
  const { favoriteIds, isHydrated } = useFavorites();
  const ids = favoriteIds.slice(-OFFLINE_MAX).join(",");

  useEffect(() => {
    if (!isHydrated) return;
    const copy = kept();
    if (!ids) {
      if (copy) localStorage.removeItem(OFFLINE_KEY);
      return;
    }
    const today = parisToday();
    if (copy?.ids === ids && copy.locale === locale && copy.le === today) return;
    const control = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ ids, locale });
        const json = await (await fetch(`/api/guide/hors-ligne?${params}`, { signal: control.signal })).json();
        if (!json.success) return;
        localStorage.setItem(OFFLINE_KEY, JSON.stringify({ locale, le: today, ids, lieux: json.data }));
      } catch {
        // Offline, or storage full: the copy of last time stays.
      }
    }, LATER);
    return () => {
      clearTimeout(timer);
      control.abort();
    };
  }, [ids, locale, isHydrated]);

  return null;
}
