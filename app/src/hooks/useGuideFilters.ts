"use client";

import { useCallback, useMemo } from "react";
import { parseAsString, useQueryStates } from "nuqs";
import { TOGGLES, parseFilters, type Criterion } from "@/lib/guide/filters";

/** Every filter of the guide, under its name in the address and in /api/guide. */
const KEYS = [
  "univers",
  "genre",
  "q",
  "ouvert",
  ...TOGGLES,
  "arrondissement",
  "pres",
  "rayon",
  "inconnus",
  "favoris",
  "tri",
  "page",
] as const;
export type GuideKey = (typeof KEYS)[number];
export type GuideParams = Record<GuideKey, string | null>;

const PARSERS = Object.fromEntries(KEYS.map((k) => [k, parseAsString])) as Record<GuideKey, typeof parseAsString>;
const EMPTY = Object.fromEntries(KEYS.map((k) => [k, null])) as GuideParams;
/** What does not narrow the list. */
const NEUTRAL: readonly GuideKey[] = ["tri", "page", "pres", "inconnus"];

/** The filters of the guide, kept in the address: the explorer and the map read the same ones. */
export function useGuideFilters() {
  const [params, setParams] = useQueryStates(PARSERS);

  /** Any change of filter goes back to the first page. */
  const set = useCallback((updates: Partial<GuideParams>) => void setParams({ page: null, ...updates }), [setParams]);
  const clear = useCallback(() => void setParams(EMPTY), [setParams]);
  /** Takes one criterion away; those that depend on it go too. */
  const drop = useCallback(
    (key: Criterion) =>
      set(key === "univers" ? { univers: null, genre: null } : key === "ids" ? { favoris: null } : { [key]: null }),
    [set]
  );

  const filters = useMemo(() => parseFilters({ get: (k) => params[k as GuideKey] ?? null }), [params]);

  /** The query of an API call, some keys left out. */
  const query = useCallback(
    (without: readonly GuideKey[] = []) => {
      const search = new URLSearchParams();
      for (const key of KEYS) {
        const value = params[key];
        if (value && key !== "favoris" && !without.includes(key)) search.set(key, value);
      }
      return search.toString();
    },
    [params]
  );

  return {
    params,
    filters,
    set,
    clear,
    drop,
    query,
    /** Choices that narrow the list, the words typed left out: what a "Filters" button counts. */
    count:
      TOGGLES.filter((k) => filters[k]).length +
      [filters.genre.length, filters.ouvert, filters.arrondissement, filters.pres, params.favoris].filter(Boolean).length,
    active: KEYS.some((k) => params[k] && !NEUTRAL.includes(k)),
  };
}

export type GuideFiltersState = ReturnType<typeof useGuideFilters>;
