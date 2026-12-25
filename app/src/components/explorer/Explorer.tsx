"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Heart, Map as MapIcon, Search, SlidersHorizontal } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { FilterSheet } from "@/components/explorer/FilterSheet";
import { FreeSessions } from "@/components/explorer/FreeSessions";
import { NightPanel } from "@/components/explorer/NightPanel";
import { GuideFilters, QuickFilters } from "@/components/guide/GuideFilters";
import { PlaceTile, PlaceTileSkeletons } from "@/components/guide/PlaceTile";
import { EmptyResults, UnknownNote } from "@/components/guide/ResultNotes";
import { useCompare } from "@/hooks/useCompare";
import { useDebounce } from "@/hooks/useDebounce";
import { useFavorites } from "@/hooks/useFavorites";
import { useGuideFilters } from "@/hooks/useGuideFilters";
import { formatDistance } from "@/lib/geo/route";
import { STATION_RADIUS } from "@/lib/guide/stations";
import { LIMITS } from "@/lib/sorties/types";
import type { GuideAnswer } from "@/lib/guide/answer";
import type { Sort } from "@/lib/guide/filters";
import { PAGE_SIZE } from "@/lib/guide/page-size";

interface ExplorerProps {
  /** The list for the address as it was asked for; null when only the browser knows it (the favourites). */
  readonly first: GuideAnswer | null;
  /** Below the list */
  readonly children?: React.ReactNode;
}

const PAGE_LINK = "flex min-h-11 items-center rounded-full border border-input px-4 font-semibold";
const FIELD = "h-11 rounded-full border border-input bg-card px-4 text-base";
const PILL = "flex h-11 items-center gap-2 whitespace-nowrap rounded-full border px-3 text-base";
const ON = "border-signal bg-signal text-signal-foreground";
const OFF = "border-input hover:bg-secondary";

export function Explorer({ first, children }: ExplorerProps) {
  const t = useTranslations("guide");
  const tNav = useTranslations("nav");
  const locale = useLocale();

  const state = useGuideFilters();
  const { params, filters, set, clear, query, active: hasFilter, count } = state;
  const { compareIds, addToCompare, removeFromCompare, isInCompare, clearCompare } = useCompare();
  const { toggleFavorite, isFavorite, favoriteIds, isHydrated } = useFavorites();

  const [answer, setAnswer] = useState<GuideAnswer | null>(first);
  const [loading, setLoading] = useState(first === null);
  const [error, setError] = useState(false);
  const [retries, setRetries] = useState(0);
  const [searchInput, setSearchInput] = useState(params.q ?? "");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debouncedSearch = useDebounce(searchInput, 300);

  // Favourites live in the browser; only a list limited to them has to change when one is added.
  const onlyFavorites = params.favoris === "1";
  const ids = onlyFavorites && isHydrated ? favoriteIds.join(",") : null;
  const listQuery = query();
  const mapQuery = query(["tri", "page"]);

  // The search of the header can change the address while this page is open.
  const [seenQuery, setSeenQuery] = useState(params.q);
  if (params.q !== seenQuery) {
    setSeenQuery(params.q);
    if ((params.q ?? "") !== debouncedSearch) setSearchInput(params.q ?? "");
  }

  useEffect(() => {
    if (debouncedSearch !== (params.q ?? "")) set({ q: debouncedSearch || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const drawn = useRef(first ? listQuery : null);
  useEffect(() => {
    // The first list came with the page.
    const known = drawn.current === listQuery && !onlyFavorites;
    drawn.current = null;
    if (known) return;
    if (onlyFavorites && ids === null) return;
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(false);
      const search = new URLSearchParams(listQuery);
      search.set("limit", String(PAGE_SIZE));
      if (ids !== null) search.set("ids", ids);
      try {
        const json = await (await fetch(`/api/guide?${search}`, { signal: controller.signal })).json();
        if (!json.success) throw new Error("api");
        setAnswer(json as GuideAnswer);
        setLoading(false);
      } catch {
        if (controller.signal.aborted) return;
        setError(true);
        setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [listQuery, onlyFavorites, ids, retries]);

  const handleCompare = useCallback(
    (id: string) => (isInCompare(id) ? removeFromCompare(id) : addToCompare(id)),
    [isInCompare, removeFromCompare, addToCompare],
  );

  const around = useMemo(
    () => (filters.pres ? { ...filters.pres, radius: filters.rayon } : null),
    [filters.pres, filters.rayon],
  );
  const page = Math.max(1, Number(params.page) || 1);
  const goTo = (next: number) => {
    set({ page: next > 1 ? String(next) : null });
    window.scrollTo({ top: 0 });
  };
  const pageHref = (target: number) => {
    const search = new URLSearchParams(query(["page"]));
    if (onlyFavorites) search.set("favoris", "1");
    if (target > 1) search.set("page", String(target));
    return `/explorer${search.size > 0 ? `?${search}` : ""}`;
  };
  const reset = () => {
    clear();
    setSearchInput("");
  };

  const meta = answer?.meta;
  const total = meta?.total ?? 0;
  // With `inconnus`, the places that do not say come after the others.
  const known = meta && filters.inconnus ? total - meta.inconnus.total : total;
  // Around a station the nearest come first, unless another order is asked for.
  const usual: Sort | null = meta?.station ? "distance" : meta?.guides ? "guides" : null;
  const sorts: readonly Sort[] = [
    ...(usual ? [usual] : []),
    ...(filters.univers === "sortir" || params.tri === "soir" ? (["soir"] as const) : []),
    ...(filters.pres && usual !== "distance" ? (["distance"] as const) : []),
    "nom",
  ];

  const favorites = (
    <button
      type="button"
      aria-pressed={onlyFavorites}
      onClick={() => set({ favoris: onlyFavorites ? null : "1" })}
      className={`${PILL} ${onlyFavorites ? `${ON} font-semibold` : OFF}`}
    >
      <Heart className="size-4" aria-hidden="true" />
      {t("favorites")}
    </button>
  );
  const onMap = (
    <Link href={`/carte?${query(["page", "tri"])}`} className={`${PILL} ${OFF}`}>
      <MapIcon className="size-4" aria-hidden="true" />
      {t("on_map")}
    </Link>
  );
  const clearing = hasFilter && (
    <button type="button" onClick={reset} className="min-h-9 underline underline-offset-4 hover:no-underline">
      {t("clear")}
    </button>
  );
  const sorting = (
    <select
      aria-label={t("sort")}
      value={params.tri ?? ""}
      onChange={(e) => set({ tri: e.target.value || null })}
      className={`${FIELD} pr-1 md:h-10`}
    >
      {!usual && <option value="">{t("sort_default")}</option>}
      {sorts.map((key) => (
        <option key={key} value={key === usual ? "" : key}>
          {t(`sort_${key}`)}
        </option>
      ))}
    </select>
  );

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,36vw)]">
      <div className="min-w-0 px-4 pb-24 pt-4 md:px-8 md:pt-10 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))]">
        <h1 className="mb-3 text-4xl md:mb-6 md:text-6xl">{t("title")}</h1>

        <div className="mb-3 flex gap-2 md:mb-4 md:flex-wrap">
          <div className="relative min-w-0 flex-1 sm:min-w-64">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              aria-label={t("search_label")}
              placeholder={t("search_placeholder")}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className={`${FIELD} w-full pl-10 placeholder:text-muted-foreground`}
            />
          </div>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(true)}
            className={`${PILL} font-semibold md:hidden ${count > 0 ? ON : OFF}`}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            {t("filters")}
            {count > 0 && <span className="tabular-nums">{count}</span>}
          </button>
          <span className="hidden gap-2 md:flex">
            {favorites}
            {onMap}
          </span>
        </div>

        <div className="md:hidden">
          <QuickFilters state={state} />
        </div>
        <div className="hidden md:block">
          <GuideFilters state={state} facettes={meta?.facettes ?? null} />
        </div>
        {filtersOpen && (
          <FilterSheet count={loading ? null : total} onClose={() => setFiltersOpen(false)}>
            <GuideFilters state={state} facettes={meta?.facettes ?? null} stacked />
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              {favorites}
              {sorting}
            </div>
            {clearing}
          </FilterSheet>
        )}

        <div className="mb-2 mt-2 flex items-center justify-between gap-x-4 gap-y-2 md:mb-3 md:mt-5 md:flex-wrap">
          <p aria-live="polite">
            <span data-testid="result-count" className="font-semibold">
              {/* A number is only said of the list on screen. */}
              {error ? null : loading || !meta ? t("searching") : t("results", { count: total })}
            </span>
            {clearing && <span className="ml-3">{clearing}</span>}
          </p>
          <span className="hidden md:block">{sorting}</span>
          <Link
            href={`/carte?${query(["page", "tri"])}`}
            className="flex min-h-10 items-center gap-1.5 whitespace-nowrap underline underline-offset-4 md:hidden"
          >
            <MapIcon className="size-4" aria-hidden="true" />
            {t("on_map")}
          </Link>
        </div>
        {filters.univers === "sport" && filters.gratuit && <FreeSessions />}
        {(meta?.ferie || meta?.veille) && (
          <p className="mb-3 border-l-4 border-signal pl-3">{t(meta.ferie ? "holiday" : "eve")}</p>
        )}
        {meta?.corrige && total > 0 && (
          <p className="mb-3" data-testid="corrected">
            {t("corrected", { typed: params.q ?? "", used: meta.corrige })}
          </p>
        )}
        {meta?.station && total > 0 && (
          <h2 className="mb-3 text-2xl" data-testid="around-station">
            {t("around_station", { station: meta.station, distance: formatDistance(STATION_RADIUS, locale) })}
          </h2>
        )}
        {meta && !error && <UnknownNote state={state} results={meta} />}

        {error ? (
          <div role="alert" className="border-t border-border py-8">
            <p className="mb-3">{t("error_loading")}</p>
            <button
              type="button"
              onClick={() => setRetries((n) => n + 1)}
              className="min-h-11 rounded-full bg-primary px-4 font-semibold text-primary-foreground"
            >
              {t("retry")}
            </button>
          </div>
        ) : !answer || !meta ? (
          <PlaceTileSkeletons />
        ) : onlyFavorites && favoriteIds.length === 0 ? (
          <p className="border-t border-border py-8">{t("no_favorites")}</p>
        ) : answer.data.length === 0 ? (
          <EmptyResults state={state} results={meta} />
        ) : (
          <>
            {onlyFavorites && favoriteIds.length > 1 && (
              <p className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                <Link
                  href={`/sortie?lieux=${favoriteIds.slice(0, LIMITS.lieux).join(",")}`}
                  className="flex min-h-11 items-center rounded-full bg-primary px-5 font-semibold text-primary-foreground"
                >
                  {t("vote")}
                </Link>
                {favoriteIds.length > LIMITS.lieux && (
                  <span className="text-muted-foreground">{t("vote_first", { count: LIMITS.lieux })}</span>
                )}
              </p>
            )}
            <ul
              className={`grid grid-flow-dense gap-5 sm:grid-cols-2 2xl:grid-cols-3 transition-opacity ${loading ? "opacity-50" : ""}`}
            >
              {answer.data.map((lieu, i) => (
                <Fragment key={lieu.id}>
                  {filters.inconnus && (page - 1) * PAGE_SIZE + i === known && (
                    <li className="col-span-full pt-4 text-lg font-semibold">{t("unknown_title")}</li>
                  )}
                  <PlaceTile
                    lieu={lieu}
                    onCompare={handleCompare}
                    isCompared={isInCompare(lieu.id)}
                    onToggleFavorite={toggleFavorite}
                    isFavorite={isHydrated && isFavorite(lieu.id)}
                    active={activeId === lieu.id}
                    onActive={setActiveId}
                    priority={i === 0}
                  />
                </Fragment>
              ))}
            </ul>

            {meta.pages > 1 && (
              <nav aria-label={t("pages")} className="mt-6 flex flex-wrap items-center gap-4">
                {(
                  [
                    ["previous", page - 1, page <= 1],
                    ["next", page + 1, page >= meta.pages],
                  ] as const
                ).map(([key, target, disabled]) =>
                  disabled ? (
                    <button key={key} type="button" disabled className={`${PAGE_LINK} opacity-40`}>
                      {t(key)}
                    </button>
                  ) : (
                    <Link
                      key={key}
                      href={pageHref(target)}
                      prefetch={false}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                        e.preventDefault();
                        goTo(target);
                      }}
                      className={`${PAGE_LINK} hover:bg-secondary`}
                    >
                      {t(key)}
                    </Link>
                  ),
                )}
                <p className="text-muted-foreground">
                  {t("showing_range", {
                    from: (page - 1) * PAGE_SIZE + 1,
                    to: Math.min(page * PAGE_SIZE, total),
                    total,
                  })}
                </p>
              </nav>
            )}
          </>
        )}
        {children}
      </div>

      <NightPanel
        query={mapQuery}
        ids={onlyFavorites ? (ids ?? "") : null}
        around={around}
        district={filters.arrondissement}
        onDistrict={(arrondissement) => set({ arrondissement })}
        activeId={activeId}
      />

      {compareIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-40 border-t border-border bg-background md:bottom-0">
          <div className="mx-auto flex max-w-[84rem] items-center justify-between gap-4 px-4 py-2 md:px-8">
            <p>{t("compare_count", { count: compareIds.length })}</p>
            <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
              <button type="button" onClick={clearCompare} className="min-h-10 underline underline-offset-4">
                {t("compare_clear")}
              </button>
              {compareIds.length > 1 && (
                <Link href={`/sortie?lieux=${compareIds.join(",")}`} className="flex min-h-10 items-center font-semibold underline underline-offset-4">
                  {t("vote")}
                </Link>
              )}
              <Link
                href={`/comparer?ids=${compareIds.join(",")}`}
                className="flex min-h-10 items-center rounded-full bg-primary px-4 font-semibold text-primary-foreground"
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
