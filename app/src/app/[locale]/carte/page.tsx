"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations, useLocale } from "next-intl";
import {
  Search,
  Loader2,
  ChevronRight,
  ChevronLeft,
  SlidersHorizontal,
  X,
  Navigation,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { MapView } from "@/components/map/MapView";
import { LieuMiniCard } from "@/components/cards/LieuMiniCard";
import { AddressSearch } from "@/components/shared/AddressSearch";
import { QuickFilters, type QuickFiltersValue } from "@/components/filters/QuickFilters";
import { translateLieu } from "@/lib/utils/translations";
import type { Lieu } from "@/types";

const EMPTY_FILTERS: QuickFiltersValue = {
  type: null,
  musique: null,
  fourchette: null,
  arrondissement: null,
};

export default function CartePage() {
  const t = useTranslations("nav");
  const tCommon = useTranslations("common");
  const tFilters = useTranslations("filters");
  const tMap = useTranslations("map");
  const locale = useLocale();
  const focusSlug = useSearchParams().get("lieu");

  const [lieux, setLieux] = useState<Lieu[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(focusSlug === null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<QuickFiltersValue>(EMPTY_FILTERS);

  /* Geo search state */
  const [geoCenter, setGeoCenter] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);
  const [radiusKm, setRadiusKm] = useState(2);

  const activeFilterCount =
    (filters.type ? 1 : 0) +
    (filters.musique?.split(",").length ?? 0) +
    (filters.fourchette ? 1 : 0) +
    (filters.arrondissement ? 1 : 0);

  /* Build query params from filters */
  const buildParams = useCallback(() => {
    const params = new URLSearchParams({ limit: "1000" });
    if (search) params.set("q", search);
    if (filters.type) params.set("type", filters.type);
    if (filters.musique) params.set("musique", filters.musique);
    if (filters.fourchette) params.set("fourchette", filters.fourchette);
    if (filters.arrondissement)
      params.set("arrondissement", filters.arrondissement);
    if (geoCenter) {
      params.set("lat", geoCenter.lat.toString());
      params.set("lng", geoCenter.lng.toString());
      params.set("rayon_km", radiusKm.toString());
      params.set("sort", "distance");
    }
    return params;
  }, [search, filters, geoCenter, radiusKm]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/lieux?${buildParams().toString()}`);
        const json = await res.json();
        if (json.success) setLieux(json.data.map((l: Lieu) => translateLieu(l, locale)));
      } catch {
        /* noop */
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [buildParams, locale]);

  const geoLieux = lieux.filter((l) => l.coordonnees != null);

  return (
    <div className="relative h-[calc(100dvh-8rem)] overflow-hidden md:h-[calc(100dvh-4rem)]">
      <h1 className="sr-only">{t("map")}</h1>

      {/* ── Filter bar (top overlay) ──
          Spans the full width but lets clicks through its empty space,
          so the side panel's fold button underneath stays clickable. */}
      <div className="pointer-events-none absolute left-0 right-0 top-0 z-20 flex items-center gap-2 px-3 py-2 [&>*]:pointer-events-auto">
        <Button
          variant={filtersOpen ? "default" : "outline"}
          size="sm"
          className={`h-10 gap-1.5 px-3 text-base ${filtersOpen ? "" : "bg-background"}`}
          onClick={() => setFiltersOpen((v) => !v)}
        >
          <SlidersHorizontal className="h-4 w-4" />
          {tFilters("title")}
          {activeFilterCount > 0 && (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-foreground text-[10px] font-bold text-primary">
              {activeFilterCount}
            </span>
          )}
        </Button>

        {activeFilterCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="h-10 gap-1 bg-background text-base"
            onClick={() => setFilters(EMPTY_FILTERS)}
          >
            <X className="h-3.5 w-3.5" />
            {tFilters("clear")}
          </Button>
        )}

        <Button
          variant="outline"
          size="sm"
          className="ml-auto h-10 gap-1.5 bg-background px-3 text-base"
          onClick={() => {
            if (navigator.geolocation) {
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  setGeoCenter({
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    label: tMap("my_location"),
                  });
                  setRadiusKm(2);
                },
                () => { /* permission denied or error */ }
              );
            }
          }}
        >
          <Navigation className="h-4 w-4" />
          <span className="hidden sm:inline">{tMap("my_location")}</span>
        </Button>
      </div>

      {/* ── Filter panel dropdown ── */}
      {filtersOpen && (
        <div className="absolute left-3 top-12 z-20 w-80 max-h-[calc(100%-4rem)] max-w-[calc(100%-1.5rem)] space-y-4 overflow-y-auto rounded-sm border-2 border-primary bg-background p-4">
          <QuickFilters stacked filters={filters} onFilterChange={(updates) => setFilters((prev) => ({ ...prev, ...updates }))} />

          <p className="text-sm text-muted-foreground">
            {tMap("results_count", { count: geoLieux.length })}
          </p>

          {/* Geo search */}
          <div className="border-t pt-3">
            <p className="mb-1.5 text-sm font-medium text-muted-foreground">
              {tMap("search_proximity")}
            </p>
            <AddressSearch
              onSelect={(lat, lng, label) =>
                setGeoCenter({ lat, lng, label })
              }
              onClear={() => setGeoCenter(null)}
              placeholder={tFilters("address_placeholder")}
              className="mb-2"
            />
            {geoCenter && (
              <div>
                <p className="mb-1 text-sm text-muted-foreground">
                  {tMap("radius")} : <span className="text-foreground font-medium">{radiusKm} km</span>
                </p>
                <Slider
                  min={0.5}
                  max={10}
                  step={0.5}
                  value={[radiusKm]}
                  onValueChange={(v) =>
                    setRadiusKm(Array.isArray(v) ? (v[0] ?? 2) : 2)
                  }
                  className="py-2"
                />
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>0.5 km</span>
                  <span>10 km</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Side panel: sidebar on desktop, bottom sheet on mobile ── */}
      {/* Desktop sidebar */}
      <div
        className={`absolute left-0 top-0 z-10 hidden h-full transition-transform duration-300 md:flex ${
          // Slide by the panel's width (w-80) only, so the fold button stays on screen.
          panelOpen ? "translate-x-0" : "-translate-x-80"
        }`}
      >
        <div className="flex h-full w-80 flex-col border-r-2 border-r-primary bg-background">
          <div className="border-b p-3 pt-16">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={tFilters("search_placeholder")}
                aria-label={tFilters("search_label")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {tMap("venues_on_map", { count: geoLieux.length })}
            </p>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : geoLieux.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {tCommon("no_results")}
              </p>
            ) : (
              geoLieux.map((lieu) => (
                <LieuMiniCard
                  key={lieu.id}
                  lieu={lieu}
                  isActive={hoveredId === lieu.id}
                  onHover={setHoveredId}
                />
              ))
            )}
          </div>
        </div>

        {/* Toggle button */}
        <button
          onClick={() => setPanelOpen((v) => !v)}
          aria-label={panelOpen ? tMap("hide_list") : tMap("show_list")}
          aria-expanded={panelOpen}
          className="mt-16 flex h-10 w-6 items-center justify-center border-2 border-l-0 border-primary bg-background text-muted-foreground hover:text-foreground"
        >
          {panelOpen ? (
            <ChevronLeft className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Mobile bottom sheet */}
      <div
        className={`absolute bottom-0 left-0 right-0 z-10 flex flex-col md:hidden transition-transform duration-300 ${
          panelOpen ? "translate-y-0" : "translate-y-[calc(100%-2.5rem)]"
        }`}
      >
        {/* Drag handle */}
        <button
          onClick={() => setPanelOpen((v) => !v)}
          aria-label={panelOpen ? tMap("hide_list") : tMap("show_list")}
          aria-expanded={panelOpen}
          className="flex h-10 items-center justify-center gap-2 border-t-2 border-primary bg-background font-semibold"
        >
          <ChevronRight className={`size-4 transition-transform ${panelOpen ? "rotate-90" : "-rotate-90"}`} aria-hidden="true" />
          {panelOpen ? tMap("hide_list") : tMap("show_list")}
        </button>
        <div className="flex h-[38dvh] flex-col border-t bg-background">
          <div className="border-b px-3 py-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={tFilters("search_placeholder")}
                aria-label={tFilters("search_label")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {tMap("venues_on_map", { count: geoLieux.length })}
            </p>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : geoLieux.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {tCommon("no_results")}
              </p>
            ) : (
              geoLieux.map((lieu) => (
                <LieuMiniCard
                  key={lieu.id}
                  lieu={lieu}
                  isActive={hoveredId === lieu.id}
                  onHover={setHoveredId}
                />
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── Map ── */}
      <MapView
        lieux={lieux}
        hoveredId={hoveredId}
        onHover={setHoveredId}
        className="h-full w-full"
        focusSlug={focusSlug}
        controlsOffsetTop={56} // below the filter bar, which covered the zoom-in button
        radiusCircle={
          geoCenter
            ? { lat: geoCenter.lat, lng: geoCenter.lng, radiusKm }
            : null
        }
      />
    </div>
  );
}
