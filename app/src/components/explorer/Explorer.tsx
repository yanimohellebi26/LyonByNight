"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Heart, Map as MapIcon, Search } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { NightPanel } from "@/components/explorer/NightPanel";
import { GuideFilters } from "@/components/guide/GuideFilters";
import { PlaceTile, PlaceTileSkeletons } from "@/components/guide/PlaceTile";
import { EmptyResults, UnknownNote } from "@/components/guide/ResultNotes";
import { useCompare } from "@/hooks/useCompare";
import { useDebounce } from "@/hooks/useDebounce";
import { useFavorites } from "@/hooks/useFavorites";
import { useGuideFilters } from "@/hooks/useGuideFilters";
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

export function Explorer({ first, children }: ExplorerProps) {
  const t = useTranslations("guide");
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");

  const state = useGuideFilters();
  const { params, filters, set, clear, query, active: hasFilter } = state;
  const { compareIds, addToCompare, removeFromCompare, isInCompare, clearCompare } = useCompare();
  const { toggleFavorite, isFavorite, favoriteIds, isHydrated } = useFavorites();

  const [answer, setAnswer] = useState<GuideAnswer | null>(first);
  const [loading, setLoading] = useState(first === null);
  const [error, setError] = useState(false);
  const [retries, setRetries] = useState(0);
  const [searchInput, setSearchInput] = useState(params.q ?? "");
  const [activeId, setActiveId] = useState<string | null>(null);
  const debouncedSearch = useDebounce(searchInput, 300);

  // Favourites live in the browser; only a list limited to them has to change when one is added.
  const onlyFavorites = params.favoris === "1";
  const ids = onlyFavorites && isHydrated ? favoriteIds.join(",") : null;
  const listQuery = query();
  const cityQuery = query(["arrondissement", "tri", "page"]);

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
  const sorts: readonly Sort[] = [
    ...(meta?.guides ? (["guides"] as const) : []),
    ...(filters.univers === "sortir" || params.tri === "soir" ? (["soir"] as const) : []),
    ...(filters.pres ? (["distance"] as const) : []),
    "nom",
  ];

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,36vw)]">
      <div className="min-w-0 px-4 pb-24 pt-8 md:px-8 md:pt-10 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))]">
        <h1 className="mb-6 text-5xl md:text-6xl">{t("title")}</h1>

        <div className="mb-4 flex flex-wrap gap-2">
          <div className="relative w-full sm:w-auto sm:min-w-64 sm:flex-1">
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
            aria-pressed={onlyFavorites}
            onClick={() => set({ favoris: onlyFavorites ? null : "1" })}
            className={`flex h-11 items-center gap-2 whitespace-nowrap rounded-full border px-3 text-base ${
              onlyFavorites
                ? "border-signal bg-signal font-semibold text-signal-foreground"
                : "border-input hover:bg-secondary"
            }`}
          >
            <Heart className="size-4" aria-hidden="true" />
            {t("favorites")}
          </button>
          <Link
            href={`/carte?${query(["page", "tri"])}`}
            className="flex h-11 items-center gap-2 whitespace-nowrap rounded-full border border-input px-3 text-base hover:bg-secondary"
          >
            <MapIcon className="size-4" aria-hidden="true" />
            {t("on_map")}
          </Link>
        </div>

        <GuideFilters state={state} facettes={meta?.facettes ?? null} />

        <div className="mb-3 mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p aria-live="polite">
            <span data-testid="result-count" className="font-semibold">
              {!meta ? tCommon("loading") : t("results", { count: total })}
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
          <select
            aria-label={t("sort")}
            value={params.tri ?? ""}
            onChange={(e) => set({ tri: e.target.value || null })}
            className={`${FIELD} h-10 pr-1`}
          >
            {!meta?.guides && <option value="">{t("sort_default")}</option>}
            {sorts.map((key) => (
              <option key={key} value={key === "guides" ? "" : key}>
                {t(`sort_${key}`)}
              </option>
            ))}
          </select>
        </div>
        {(meta?.ferie || meta?.veille) && (
          <p className="mb-3 border-l-4 border-signal pl-3">{t(meta.ferie ? "holiday" : "eve")}</p>
        )}
        {meta?.corrige && total > 0 && (
          <p className="mb-3" data-testid="corrected">
            {t("corrected", { typed: params.q ?? "", used: meta.corrige })}
          </p>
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
            <ul
              className={`grid gap-5 sm:grid-cols-2 2xl:grid-cols-3 transition-opacity ${loading ? "opacity-50" : ""}`}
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
        query={cityQuery}
        ids={onlyFavorites ? (ids ?? "") : null}
        district={filters.arrondissement}
        onDistrict={(arrondissement) => set({ arrondissement })}
        activeId={activeId}
        onActive={setActiveId}
      />

      {compareIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-40 border-t border-border bg-background md:bottom-0">
          <div className="mx-auto flex max-w-[84rem] items-center justify-between gap-4 px-4 py-2 md:px-8">
            <p>{t("compare_count", { count: compareIds.length })}</p>
            <div className="flex items-center gap-4">
              <button type="button" onClick={clearCompare} className="min-h-10 underline underline-offset-4">
                {t("compare_clear")}
              </button>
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
