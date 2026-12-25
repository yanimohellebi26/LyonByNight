"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import type { PageResults } from "@/lib/search/pages";

const NONE: PageResults = { groups: [], practical: [], sure: false };

export const fetchPages = (query: string, locale: string, signal?: AbortSignal): Promise<PageResults> =>
  fetch(`/api/pages?lang=${locale}&q=${encodeURIComponent(query)}`, { signal })
    .then((r) => r.json())
    .then((json) => (json.success ? (json.data as PageResults) : NONE))
    // These come beside the places: without them the search still answers.
    .catch(() => NONE);

/** Associations and practical entries that answer a search; nothing until they are known. */
export function usePages(query: string): PageResults {
  const locale = useLocale();
  const [found, setFound] = useState<{ readonly query: string; readonly pages: PageResults } | null>(null);
  useEffect(() => {
    if (query.trim().length < 2) return;
    const controller = new AbortController();
    void fetchPages(query, locale, controller.signal).then(
      (pages) => !controller.signal.aborted && setFound({ query, pages }),
    );
    return () => controller.abort();
  }, [query, locale]);
  return found?.query === query ? found.pages : NONE;
}
