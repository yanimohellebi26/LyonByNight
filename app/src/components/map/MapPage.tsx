"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, ChevronUp, Plus, Search, SlidersHorizontal } from "lucide-react";
import dynamic from "next/dynamic";
import { parseAsArrayOf, parseAsString, useQueryState } from "nuqs";
import { useLocale, useTranslations } from "next-intl";
import { GuideFilters } from "@/components/guide/GuideFilters";
import { OpenState } from "@/components/guide/Hours";
import { PlaceSymbol } from "@/components/guide/PlaceSymbol";
import { EmptyResults, UnknownNote } from "@/components/guide/ResultNotes";
import { useLabels } from "@/components/guide/useLabels";
import { PlaceCard } from "@/components/map/PlaceCard";
import { AddressSearch } from "@/components/shared/AddressSearch";
import { useDebounce } from "@/hooks/useDebounce";
import { useGuideFilters } from "@/hooks/useGuideFilters";
import { useGuidePoints } from "@/hooks/useGuidePoints";
import { Link } from "@/i18n/navigation";
import { formatDistance } from "@/lib/geo/route";
import type { GuideAnswer } from "@/lib/guide/answer";
import { TOGGLES } from "@/lib/guide/filters";
import { placeLine } from "@/lib/guide/line";
import { MAP_ROWS } from "@/lib/guide/page-size";
import type { QuarterCounts } from "@/lib/map/quarters";
import { UNIVERS, type LieuListe, type LieuPoint } from "@/types/guide";

/** The map library is heavy: the list and its filters answer before it is there. */
const MapView = dynamic(() => import("./MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-secondary" aria-hidden="true" />,
});

/** A day out rarely holds more. */
const MAX_CHOSEN = 8;

interface Answer {
  readonly query: string;
  readonly data: readonly LieuListe[];
  readonly page: number;
  readonly meta: GuideAnswer["meta"];
}

interface MapPageProps {
  /** The first rows, and the places of each quarter, for the address as it was asked for. */
  readonly first: GuideAnswer;
  readonly quarters: QuarterCounts;
}

const ICON_BUTTON = "grid size-11 shrink-0 place-items-center rounded-sm";

export function MapPage({ first, quarters }: MapPageProps) {
  const t = useTranslations("map");
  const tNav = useTranslations("nav");
  const tGuide = useTranslations("guide");
  const tUnivers = useTranslations("univers");
  const locale = useLocale();
  const labels = useLabels();

  const state = useGuideFilters();
  const { params, filters, set, query, active: hasFilter } = state;
  const [focusSlug, setFocusSlug] = useQueryState("lieu", parseAsString);
  const [chosen, setChosen] = useQueryState("choix", parseAsArrayOf(parseAsString).withDefault([]));

  const mapQuery = query(["page", "tri"]);
  const listQuery = query(["page"]);
  const [answer, setAnswer] = useState<Answer | null>({ ...first, query: listQuery, page: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(params.q ?? "");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debounced = useDebounce(search, 300);

  // The quarters are enough for the whole city: the places come once the map is drawn, or as soon as one matters.
  const [mapDrawn, setMapDrawn] = useState(false);
  const [firstQuery] = useState(mapQuery);
  const needed = mapDrawn || mapQuery !== firstQuery || focusSlug || chosen.length > 0 || filters.arrondissement;
  const { points, loaded } = useGuidePoints(needed ? mapQuery : null);

  useEffect(() => {
    if (debounced !== (params.q ?? "")) set({ q: debounced || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const wanted = answer?.query === listQuery ? page : 1;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(false);
      try {
        const res = await fetch(`/api/guide?${listQuery}&limit=${MAP_ROWS}&page=${wanted}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (!json.success) throw new Error("api");
        setAnswer((before) => ({
          query: listQuery,
          page: wanted,
          meta: json.meta,
          data: wanted > 1 && before?.query === listQuery ? [...before.data, ...json.data] : json.data,
        }));
        if (wanted === 1) setPage(1);
        setLoading(false);
      } catch {
        if (controller.signal.aborted) return;
        setError(true);
        setLoading(false);
      }
    }
    if (!(answer?.query === listQuery && answer.page >= wanted)) void load();
    return () => controller.abort();
    // `answer` only says what is already here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listQuery, wanted]);

  /* The place in the address is the one shown: a link to it can be shared. */
  const selected = useMemo(() => points.find((p) => p.slug === focusSlug) ?? null, [points, focusSlug]);
  const select = useCallback(
    (place: Pick<LieuPoint, "slug"> | null) => {
      void setFocusSlug(place?.slug ?? null);
      if (place) setSheetOpen(false);
    },
    [setFocusSlug],
  );
  const [seen, setSeen] = useState<ReadonlyMap<string, LieuPoint>>(new Map());
  const fresh = points.filter((p) => chosen.includes(p.slug) && !seen.has(p.slug));
  // A filter can hide a chosen place: it stays in the route all the same.
  if (fresh.length > 0) setSeen(new Map([...seen, ...fresh.map((p) => [p.slug, p] as const)]));
  const picked = useMemo(() => chosen.flatMap((slug) => seen.get(slug) ?? []), [chosen, seen]);
  const toggleChosen = (slug: string) =>
    void setChosen(
      chosen.includes(slug)
        ? chosen.length > 1
          ? chosen.filter((s) => s !== slug)
          : null
        : chosen.length < MAX_CHOSEN
          ? [...chosen, slug]
          : chosen,
    );

  const around = useMemo(
    () => (filters.pres ? { ...filters.pres, radius: filters.rayon } : null),
    [filters.pres, filters.rayon],
  );
  const filterCount =
    TOGGLES.filter((k) => filters[k]).length +
    [filters.univers, filters.genre.length, filters.ouvert, filters.arrondissement, filters.pres].filter(Boolean)
      .length;
  const total = answer?.meta.total;
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [listQuery]);

  const filterPanel = (
    <div className="space-y-4">
      <GuideFilters state={state} facettes={answer?.meta.facettes ?? null} stacked />
      <AddressSearch
        onSelect={(lat, lng) =>
          set({
            pres: `${lat.toFixed(4)},${lng.toFixed(4)}`,
            rayon: "1",
            tri: "distance",
          })
        }
        onClear={() => set({ pres: null, rayon: null, tri: null })}
        placeholder={t("address")}
      />
      {hasFilter && (
        <button
          type="button"
          onClick={() => {
            state.clear();
            setSearch("");
          }}
          className="min-h-9 underline underline-offset-4 hover:no-underline"
        >
          {tGuide("clear")}
        </button>
      )}
    </div>
  );

  const list = (
    <>
      {answer && !error && answer.meta.inconnus.total > 0 && (
        <div className="px-4 pt-3">
          <UnknownNote state={state} results={answer.meta} />
        </div>
      )}
      {error ? (
        <p role="alert" className="px-4 py-6">
          {tGuide("error_loading")}
        </p>
      ) : answer && answer.data.length === 0 ? (
        <div className="px-4">
          <EmptyResults state={state} results={answer.meta} />
        </div>
      ) : (
        <ul className={`transition-opacity ${loading && wanted === 1 ? "opacity-50" : ""}`}>
          {answer?.data.map((lieu) => {
            const isChosen = chosen.includes(lieu.slug);
            return (
              <li
                key={lieu.id}
                data-testid="map-row"
                onMouseEnter={() => setActiveId(lieu.id)}
                onMouseLeave={() => setActiveId(null)}
                className={`flex items-start gap-1 border-b py-1 pl-4 pr-2 ${
                  lieu.slug === focusSlug ? "bg-secondary" : "hover:bg-secondary"
                }`}
              >
                <button
                  type="button"
                  onClick={() => select(lieu)}
                  onFocus={() => setActiveId(lieu.id)}
                  onBlur={() => setActiveId(null)}
                  className="flex min-w-0 flex-1 gap-3 py-1.5 text-left"
                >
                  <PlaceSymbol univers={lieu.univers} className="mt-0.5 size-7" />
                  <span className="min-w-0">
                    <span className="block font-display text-2xl font-extrabold leading-none">{lieu.nom}</span>
                    <span className="mt-1 block text-[0.95rem]">
                      {[labels.kind(lieu), labels.price(lieu)].filter(Boolean).join(", ")}
                    </span>
                    <span className="block text-[0.95rem] text-muted-foreground">
                      {[
                        lieu.distance !== undefined &&
                          tGuide("away", {
                            distance: formatDistance(lieu.distance, locale),
                          }),
                        placeLine(lieu),
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                    <span className="block text-[0.95rem]">
                      <OpenState lieu={lieu} />
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={isChosen}
                  aria-label={t(isChosen ? "unchoose_named" : "choose_named", {
                    name: lieu.nom,
                  })}
                  disabled={!isChosen && chosen.length >= MAX_CHOSEN}
                  onClick={() => toggleChosen(lieu.slug)}
                  className={`${ICON_BUTTON} disabled:opacity-40 ${
                    isChosen ? "bg-signal text-signal-foreground" : "text-muted-foreground hover:bg-background"
                  }`}
                >
                  {isChosen ? <Check className="size-5" /> : <Plus className="size-5" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {answer && answer.page < answer.meta.pages && !error && (
        <div className="p-4">
          <button
            type="button"
            disabled={loading}
            onClick={() => setPage(answer.page + 1)}
            className="min-h-11 w-full rounded-sm border border-input font-semibold hover:bg-secondary"
          >
            {t("more", {
              count: Math.min(MAP_ROWS, answer.meta.total - answer.data.length),
            })}
          </button>
        </div>
      )}
    </>
  );

  const searchField = (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        aria-label={tGuide("search_label")}
        placeholder={tGuide("search_placeholder")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="h-11 w-full rounded-sm border border-input bg-card pl-9 pr-3 text-base placeholder:text-muted-foreground"
      />
    </div>
  );
  const filterButton = (
    <button
      type="button"
      aria-expanded={filtersOpen}
      onClick={() => setFiltersOpen((v) => !v)}
      className={`flex h-11 shrink-0 items-center gap-2 rounded-sm border px-3 font-semibold ${
        filterCount > 0 ? "border-signal bg-signal text-signal-foreground" : "border-input bg-card hover:bg-secondary"
      }`}
    >
      <SlidersHorizontal className="size-4" aria-hidden="true" />
      {tGuide("filters")}
      {filterCount > 0 && <span className="tabular-nums">{filterCount}</span>}
    </button>
  );
  const sections = (
    <div
      role="group"
      aria-label={tGuide("univers")}
      className="scrollbar-hide flex gap-2 overflow-x-auto p-2 md:p-3 md:pl-12 lg:gap-1.5 lg:text-[0.95rem]"
    >
      {UNIVERS.map((id) => {
        const active = filters.univers === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => set({ univers: active ? null : id, genre: null })}
            className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full pl-1.5 pr-3 font-semibold shadow-[0_1px_4px_rgb(0_0_0/0.35)] ${
              active ? "bg-foreground text-background" : "bg-card text-foreground hover:bg-secondary"
            }`}
          >
            <PlaceSymbol univers={id} className="size-7 lg:size-6" />
            {tUnivers(id)}
          </button>
        );
      })}
    </div>
  );
  const count = total === undefined ? t("loading") : tGuide("results", { count: total });

  return (
    <div className="carte-page relative flex h-[calc(100dvh-8rem)] overflow-hidden md:h-[calc(100dvh-4rem)]">
      <h1 className="sr-only">{tNav("map")}</h1>

      {/* Beside the map from a tablet up */}
      <aside
        aria-label={t("list")}
        className={`hidden w-[21rem] shrink-0 flex-col border-r border-border bg-background lg:w-[25rem] ${panelOpen ? "md:flex" : ""}`}
      >
        <div className="flex gap-2 border-b p-3">
          {searchField}
          {filterButton}
        </div>
        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto">
          {filtersOpen && <div className="border-b border-border p-4">{filterPanel}</div>}
          <p aria-live="polite" className="border-b px-4 py-2 font-semibold" data-testid="map-count">
            {count}
          </p>
          {list}
        </div>
      </aside>

      <div className="relative min-w-0 flex-1">
        <MapView
          places={points}
          quarters={loaded ? undefined : quarters}
          chosen={picked}
          selected={selected}
          onSelect={select}
          onDrawn={() => setMapDrawn(true)}
          activeId={activeId}
          around={around}
          district={filters.arrondissement}
          className="h-full w-full"
        />

        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          aria-label={t(panelOpen ? "hide_list" : "show_list")}
          aria-expanded={panelOpen}
          className="absolute left-0 top-3 z-20 hidden h-10 w-8 place-items-center border-2 border-l-0 border-primary bg-background hover:bg-secondary md:grid"
        >
          {panelOpen ? <ChevronLeft className="size-5" /> : <ChevronRight className="size-5" />}
        </button>

        <div className="absolute inset-x-0 top-[3.75rem] z-10 md:top-0">{sections}</div>

        {/* Over the map on a phone */}
        <div className="absolute inset-x-0 top-0 z-20 flex gap-2 bg-background p-2 md:hidden">
          {searchField}
          {filterButton}
        </div>
        {filtersOpen && (
          <div className="absolute inset-0 top-[3.75rem] z-20 flex flex-col bg-background md:hidden">
            <div className="min-h-0 flex-1 overflow-y-auto border-t p-4">{filterPanel}</div>
            <div className="border-t p-3">
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="min-h-12 w-full rounded-sm bg-primary font-semibold text-primary-foreground"
              >
                {t("see", { count: total ?? 0 })}
              </button>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 [&>*]:pointer-events-auto">
          {selected && !sheetOpen && (
            <div className="mx-3 md:mb-1 md:ml-auto md:mr-6 md:w-80">
              <PlaceCard
                key={selected.id}
                place={selected}
                chosen={chosen.includes(selected.slug)}
                onChoose={() => toggleChosen(selected.slug)}
                onClose={() => select(null)}
              />
            </div>
          )}
          {chosen.length > 0 && !sheetOpen && (
            <div
              className="mx-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-2 border-primary bg-background py-1.5 pl-3 pr-1.5 md:mb-6 md:ml-auto md:mr-6 md:w-80"
              data-testid="map-choice"
            >
              <p>
                {t("chosen", { count: chosen.length })}{" "}
                <button
                  type="button"
                  onClick={() => void setChosen(null)}
                  className="min-h-9 underline underline-offset-4 hover:no-underline"
                >
                  {tGuide("compare_clear")}
                </button>
              </p>
              <Link
                href={`/visiter?lieux=${chosen.join(",")}`}
                className="flex min-h-10 items-center rounded-sm bg-primary px-3 font-semibold text-primary-foreground"
              >
                {t("make_route")}
              </Link>
            </div>
          )}
          {/* The list, on a phone */}
          <div className="flex flex-col border-t border-border bg-background md:hidden">
            <button
              type="button"
              onClick={() => setSheetOpen((v) => !v)}
              aria-expanded={sheetOpen}
              className="flex min-h-12 items-center justify-between px-4 font-semibold"
            >
              {count}
              <span className="flex items-center gap-1 font-normal">
                {t(sheetOpen ? "hide_list" : "show_list")}
                <ChevronUp className={`size-5 transition-transform ${sheetOpen ? "rotate-180" : ""}`} />
              </span>
            </button>
            {sheetOpen && <div className="h-[52dvh] overflow-y-auto border-t">{list}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
