"use client";

import { useEffect, useRef } from "react";
import { LocateFixed } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { GuideFiltersState } from "@/hooks/useGuideFilters";
import { useNearMe } from "@/hooks/useNearMe";
import { OPENINGS, TOGGLES, type GuideResults } from "@/lib/guide/filters";
import { formatDistance } from "@/lib/geo/route";
import { GENRES } from "@/lib/guide/genres";
import { VILLEURBANNE, ZONES, zoneName } from "@/lib/guide/line";
import { UNIVERS } from "@/types/guide";
import { PlaceSymbol } from "./PlaceSymbol";
import { useLabels } from "./useLabels";

interface GuideFiltersProps {
  readonly state: GuideFiltersState;
  /** Null until the first answer: no figure is shown then. */
  readonly facettes: GuideResults["facettes"] | null;
  /** In a narrow panel: the parts of the guide wrap instead of running on one line. */
  readonly stacked?: boolean;
  /** Leaves the districts to the plan on screens wide enough to show it. */
  readonly districts?: "always" | "phone";
  /** Shows the mark of each part of the guide: beside the map, the filter is also its key. */
  readonly symbols?: boolean;
}

const RADII = [0.5, 1, 2, 5] as const;

/** One group of choices. On a phone it runs on one line, opened on the choice already made. */
function Line({
  label,
  stacked,
  className = "gap-1.5 py-0.5",
  children,
}: {
  readonly label: string;
  readonly stacked: boolean;
  readonly className?: string;
  readonly children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const line = ref.current;
    const chosen = line?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (line && chosen) line.scrollLeft = chosen.offsetLeft - line.offsetLeft - 16;
  }, []);

  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className={`flex ${className} ${
        stacked ? "flex-wrap" : "scrollbar-hide -mx-4 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
      }`}
    >
      {children}
    </div>
  );
}

function Chip({
  active,
  onClick,
  count,
  children,
}: {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly count?: number;
  readonly children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2.5 text-[0.95rem] transition-colors ${
        active
          ? "border-signal bg-signal font-semibold text-signal-foreground"
          : "border-input hover:border-primary hover:bg-secondary"
      }`}
    >
      {children}
      {count !== undefined && (
        <span className={`text-sm tabular-nums ${active ? "" : "text-muted-foreground"}`}>{count}</span>
      )}
    </button>
  );
}

/** The parts of the guide first, then the kinds of the one chosen, then what a visitor needs. */
export function GuideFilters({
  state,
  facettes,
  stacked = false,
  districts = "always",
  symbols = false,
}: GuideFiltersProps) {
  const t = useTranslations("guide");
  const tUnivers = useTranslations("univers");
  const labels = useLabels();
  const locale = useLocale();
  const { params, filters, set } = state;
  const near = useNearMe((pres) => set({ pres, tri: "distance" }));

  const toggleGenre = (genre: string) => {
    const next = filters.genre.includes(genre) ? filters.genre.filter((g) => g !== genre) : [...filters.genre, genre];
    set({ genre: next.join(",") || null });
  };
  // A must-see can be of a kind from another part: a park among the sports, a view among the leisure.
  const usual = filters.univers ? GENRES[filters.univers] : [];
  const others = filters.univers && facettes ? Object.keys(facettes.genres).filter((g) => !usual.includes(g)) : [];
  const kinds = [...usual, ...others].filter((g) => filters.genre.includes(g) || !facettes || facettes.genres[g]);
  // A filter that would leave nothing is not offered.
  const toggles = TOGGLES.filter((key) => filters[key] || (facettes?.filtres[key] ?? 0) > 0);

  return (
    <div className="space-y-3" data-testid="guide-filters">
      <Line label={t("univers")} stacked={stacked} className="gap-x-5 gap-y-1">
        {[null, ...UNIVERS].map((id) => {
          const active = filters.univers === id;
          return (
            <button
              key={id ?? "all"}
              type="button"
              aria-pressed={active}
              onClick={() => set({ univers: id, genre: null })}
              className={`flex shrink-0 items-center gap-1.5 border-b-4 pb-0.5 pt-1 font-display font-extrabold leading-tight ${stacked ? "text-2xl" : "text-[1.75rem]"} ${
                active
                  ? "border-signal"
                  : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
              }`}
            >
              {symbols && id && <PlaceSymbol univers={id} className="size-6" />}
              {id ? tUnivers(id) : t("all")}
            </button>
          );
        })}
      </Line>

      {kinds.length > 0 && (
        <Line label={t("genres")} stacked={stacked}>
          {kinds.map((g) => (
            <Chip key={g} active={filters.genre.includes(g)} onClick={() => toggleGenre(g)} count={facettes?.genres[g]}>
              {labels.genre(g)}
            </Chip>
          ))}
        </Line>
      )}

      <Line label={t("filters")} stacked={stacked}>
        {OPENINGS.map((id) => (
          <Chip
            key={id}
            active={filters.ouvert === id}
            onClick={() => set({ ouvert: filters.ouvert === id ? null : id })}
          >
            {t(`open_${id}`)}
          </Chip>
        ))}
        <Chip
          active={filters.pres !== null}
          onClick={() => (filters.pres ? set({ pres: null, rayon: null, tri: null }) : near.locate())}
        >
          <LocateFixed className="size-4" aria-hidden="true" />
          {near.state === "asking" ? t("near_asking") : t("near")}
        </Chip>
        {toggles.map((key) => (
          <Chip key={key} active={filters[key]} onClick={() => set({ [key]: params[key] ? null : "1" })}>
            {t(`filter_${key}`)}
          </Chip>
        ))}
      </Line>
      {(near.state === "refused" || near.state === "far") && (
        <p role="status" className="text-[0.95rem]">
          {t(`near_${near.state}`)}
        </p>
      )}

      {filters.pres && (
        <Line label={t("radius")} stacked={stacked}>
          {RADII.map((km) => (
            <Chip
              key={km}
              active={filters.rayon === km}
              onClick={() => set({ rayon: filters.rayon === km ? null : String(km) })}
            >
              {t("within", { distance: formatDistance(km, locale) })}
            </Chip>
          ))}
        </Line>
      )}

      <Line
        label={t("district")}
        stacked={stacked}
        className={`gap-1.5 py-0.5 ${districts === "phone" ? "lg:hidden" : ""}`}
      >
        {ZONES.map((id) => (
          <Chip
            key={id}
            active={filters.arrondissement === id}
            onClick={() => set({ arrondissement: filters.arrondissement === id ? null : id })}
          >
            {id === VILLEURBANNE ? zoneName(id) : id}
          </Chip>
        ))}
      </Line>
    </div>
  );
}
