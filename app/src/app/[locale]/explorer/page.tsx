"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Heart, Moon, Search } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { GuideRow, GuideRowSkeletons } from "@/components/cards/GuideRow";
import { NightPanel } from "@/components/explorer/NightPanel";
import { QuickFilters } from "@/components/filters/QuickFilters";
import { useCompare } from "@/hooks/useCompare";
import { useDebounce } from "@/hooks/useDebounce";
import { useFavorites } from "@/hooks/useFavorites";
import { useFilters } from "@/hooks/useFilters";
import { translateLieu } from "@/lib/utils/translations";
import type { Lieu } from "@/types";

const PAGE_SIZE = 25;
const NOTES = [3, 4, 4.5] as const;

interface ApiResponse {
  success: boolean;
  data: Lieu[];
  meta: { total: number; page: number; limit: number; pages: number };
}

const FIELD = "h-11 rounded-sm border border-input bg-card px-3 text-base";

function Toggle({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly icon: typeof Moon;
  readonly children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-11 items-center gap-2 whitespace-nowrap rounded-sm border px-3 text-base ${
        active ? "border-signal bg-signal font-semibold text-signal-foreground" : "border-input hover:bg-secondary"
      }`}
    >
      <Icon className="size-4" aria-hidden="true" />
      {children}
    </button>
  );
}

export default function ExplorerPage() {
  const t = useTranslations("filters");
  const tSort = useTranslations("sort");
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");
  const locale = useLocale();

  const { filters, setFilters, clearFilters, activeCount } = useFilters();
  const { compareIds, addToCompare, removeFromCompare, isInCompare, clearCompare } = useCompare();
  const { toggleFavorite, isFavorite, favoriteIds, isHydrated } = useFavorites();

  const [lieux, setLieux] = useState<Lieu[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [searchInput, setSearchInput] = useState(filters.q ?? "");
  const [tonightMode, setTonightMode] = useState(false);
  const [favoritesMode, setFavoritesMode] = useState(false);
  const [fetchKey, setFetchKey] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const debouncedSearch = useDebounce(searchInput, 300);
  // Only a list limited to the favourites has to change when one is added.
  const favoriteKey = favoritesMode && isHydrated ? favoriteIds.join(",") : null;

  /* ── Sync debounced search → URL param ── */
  useEffect(() => {
    if (debouncedSearch !== (filters.q ?? "")) {
      setFilters({ q: debouncedSearch || null, page: "1" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  /* Everything but the district and the page: the plan shows the matches of the whole city. */
  const cityQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.type) params.set("type", filters.type);
    if (filters.musique) params.set("musique", filters.musique);
    if (filters.fourchette) params.set("fourchette", filters.fourchette);
    if (filters.note_min) params.set("note_min", String(filters.note_min));
    if (filters.q) params.set("q", filters.q);
    if (tonightMode) params.set("tonight", "true");
    return params.toString();
  }, [filters.type, filters.musique, filters.fourchette, filters.note_min, filters.q, tonightMode]);

  /* ── Fetch data when filters change ── */
  useEffect(() => {
    const controller = new AbortController();

    async function fetchLieux() {
      setLoading(true);
      setError(false);
      const params = new URLSearchParams(cityQuery);
      if (filters.arrondissement) params.set("arrondissement", filters.arrondissement);
      if (filters.sort) params.set("sort", filters.sort);
      // Favourites live in the browser: filter the whole list, not one page of it.
      params.set("page", favoriteKey === null ? filters.page : "1");
      params.set("limit", favoriteKey === null ? String(PAGE_SIZE) : "1000");

      try {
        const res = await fetch(`/api/lieux?${params}`, { signal: controller.signal });
        const json: ApiResponse = await res.json();
        if (!json.success) throw new Error("api");
        const kept = favoriteKey === null ? json.data : json.data.filter((l) => favoriteKey.split(",").includes(l.id));
        setLieux(kept.map((l) => translateLieu(l, locale)));
        setTotal(favoriteKey === null ? json.meta.total : kept.length);
        setTotalPages(favoriteKey === null ? json.meta.pages : 1);
        setLoading(false);
      } catch {
        if (controller.signal.aborted) return;
        setError(true);
        setLoading(false);
      }
    }

    void fetchLieux();
    return () => controller.abort();
  }, [cityQuery, filters.arrondissement, filters.sort, filters.page, favoriteKey, locale, fetchKey]);

  const handleCompare = useCallback(
    (id: string) => (isInCompare(id) ? removeFromCompare(id) : addToCompare(id)),
    [isInCompare, removeFromCompare, addToCompare]
  );

  const currentPage = parseInt(filters.page || "1", 10);
  const goTo = (page: number) => {
    void setFilters({ page: String(page) });
    window.scrollTo({ top: 0 });
  };

  const hasFilter = activeCount > 0 || tonightMode || favoritesMode;
  const reset = () => {
    void clearFilters();
    setSearchInput("");
    setTonightMode(false);
    setFavoritesMode(false);
  };

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,38vw)]">
      <div className="px-4 pb-24 pt-8 md:px-8 md:pt-10 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))]">
        <h1 className="mb-6 text-5xl md:text-6xl">{t("page_title")}</h1>

        <div className="mb-4 flex flex-wrap gap-2">
          <div className="relative w-full sm:w-auto sm:min-w-64 sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              aria-label={t("search_label")}
              placeholder={t("search_placeholder")}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className={`${FIELD} w-full pl-9 placeholder:text-muted-foreground`}
            />
          </div>
          <Toggle
            active={tonightMode}
            icon={Moon}
            onClick={() => {
              setTonightMode((v) => !v);
              setFavoritesMode(false);
              void setFilters({ page: "1" });
            }}
          >
            {t("open_tonight")}
          </Toggle>
          <Toggle
            active={favoritesMode}
            icon={Heart}
            onClick={() => {
              setFavoritesMode((v) => !v);
              setTonightMode(false);
              void setFilters({ page: "1" });
            }}
          >
            {tNav("favorites")}
          </Toggle>
        </div>

        <QuickFilters
          filters={filters}
          onFilterChange={(updates) => setFilters({ ...updates, page: "1" })}
          extraActive={filters.note_min !== null}
          extra={
            <select
              aria-label={t("rating")}
              value={filters.note_min ?? ""}
              onChange={(e) => setFilters({ note_min: e.target.value ? Number(e.target.value) : null, page: "1" })}
              className={`${FIELD} h-10 pr-1`}
            >
              <option value="">{t("any_rating")}</option>
              {NOTES.map((n) => (
                <option key={n} value={n}>
                  {t("rating_from", { note: locale === "en" ? String(n) : String(n).replace(".", ",") })}
                </option>
              ))}
            </select>
          }
        />

        <div className="mb-3 mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p aria-live="polite">
            <span data-testid="result-count" className="font-semibold">
              {loading ? tCommon("loading") : t("results", { count: total })}
            </span>
            {hasFilter && (
              <button
                type="button"
                onClick={reset}
                className="ml-3 min-h-9 underline underline-offset-4 hover:no-underline"
              >
                {t("clear")}
              </button>
            )}
          </p>
          <div className="flex gap-2">
            <select
              aria-label={tSort("label")}
              value={filters.sort}
              onChange={(e) => setFilters({ sort: e.target.value, page: "1" })}
              className={`${FIELD} h-10 pr-1`}
            >
              {(["note", "price", "name"] as const).map((key) => (
                <option key={key} value={key}>
                  {tSort(key)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading && lieux.length === 0 ? (
          <GuideRowSkeletons />
        ) : error ? (
          <div role="alert" className="border-t-2 border-primary py-8">
            <p className="mb-3">{t("error_loading")}</p>
            <button
              type="button"
              onClick={() => setFetchKey((k) => k + 1)}
              className="min-h-11 rounded-sm bg-primary px-4 font-semibold text-primary-foreground"
            >
              {t("retry")}
            </button>
          </div>
        ) : lieux.length === 0 ? (
          <p className="border-t-2 border-primary py-8">
            {favoritesMode && favoriteIds.length === 0 ? t("no_favorites") : t("no_match")}
          </p>
        ) : (
          <>
            <ul className={`border-t-2 border-primary transition-opacity ${loading ? "opacity-50" : ""}`}>
              {lieux.map((lieu) => (
                <GuideRow
                  key={lieu.id}
                  lieu={lieu}
                  onCompare={handleCompare}
                  isCompared={isInCompare(lieu.id)}
                  onToggleFavorite={toggleFavorite}
                  isFavorite={isHydrated && isFavorite(lieu.id)}
                  active={activeId === lieu.id}
                  onActive={setActiveId}
                />
              ))}
            </ul>

            {totalPages > 1 && (
              <nav aria-label={t("pages")} className="mt-6 flex items-center gap-4">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => goTo(currentPage - 1)}
                  className="min-h-11 rounded-sm border border-input px-4 font-semibold hover:bg-secondary disabled:opacity-40"
                >
                  {t("previous")}
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => goTo(currentPage + 1)}
                  className="min-h-11 rounded-sm border border-input px-4 font-semibold hover:bg-secondary disabled:opacity-40"
                >
                  {t("next")}
                </button>
                <p className="text-muted-foreground">
                  {t("showing_range", {
                    from: (currentPage - 1) * PAGE_SIZE + 1,
                    to: Math.min(currentPage * PAGE_SIZE, total),
                    total,
                  })}
                </p>
              </nav>
            )}
          </>
        )}
      </div>

      <NightPanel
        query={cityQuery}
        onlyIds={favoriteKey}
        district={filters.arrondissement}
        onDistrict={(arrondissement) => setFilters({ arrondissement, page: "1" })}
        activeId={activeId}
        onActive={setActiveId}
      />

      {compareIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-40 border-t-2 border-primary bg-background md:bottom-0">
          <div className="mx-auto flex max-w-[84rem] items-center justify-between gap-4 px-4 py-2 md:px-8">
            <p>{t("compare_count", { count: compareIds.length })}</p>
            <div className="flex items-center gap-4">
              <button type="button" onClick={clearCompare} className="min-h-10 underline underline-offset-4">
                {t("compare_clear")}
              </button>
              <Link
                href={`/comparer?ids=${compareIds.join(",")}`}
                className="flex min-h-10 items-center rounded-sm bg-primary px-4 font-semibold text-primary-foreground"
              >
                {tNav("compare")}
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
