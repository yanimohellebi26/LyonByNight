"use client";

import { LocateFixed, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useChosenInView } from "@/hooks/useChosenInView";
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
  const ref = useChosenInView();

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
  label,
  children,
}: {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly count?: number;
  /** Read aloud in place of the text */
  readonly label?: string;
  readonly children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={`flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[0.95rem] transition-colors ${
        active
          ? "border-signal bg-signal font-semibold text-signal-foreground"
          : "border-border bg-card hover:border-foreground"
      }`}
    >
      {children}
      {count !== undefined && (
        <span className={`text-sm tabular-nums ${active ? "" : "text-muted-foreground"}`}>{count}</span>
      )}
    </button>
  );
}

/** The nine parts of the guide, one at a time. */
function Sections({ state: { filters, set }, stacked = false }: Pick<GuideFiltersProps, "state" | "stacked">) {
  const t = useTranslations("guide");
  const tUnivers = useTranslations("univers");
  return (
    <Line label={t("univers")} stacked={stacked} className="gap-2">
      {[null, ...UNIVERS].map((id) => {
        const active = filters.univers === id;
        return (
          <button
            key={id ?? "all"}
            type="button"
            aria-pressed={active}
            onClick={() => set({ univers: id, genre: null })}
            className={`flex h-11 shrink-0 items-center gap-2 rounded-full border pr-4 font-semibold transition-colors ${id ? "pl-1.5" : "pl-4"} ${
              active
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-card hover:border-foreground"
            }`}
          >
            {id && <PlaceSymbol univers={id} className="size-8" />}
            {id ? tUnivers(id) : t("all")}
          </button>
        );
      })}
    </Line>
  );
}

/**
 * What stays on the page of a phone: the parts of the guide, the two choices
 * made in the street, and the filters in use, each one tap away from going.
 */
export function QuickFilters({ state }: Pick<GuideFiltersProps, "state">) {
  const t = useTranslations("guide");
  const labels = useLabels();
  const locale = useLocale();
  const { params, filters, set } = state;
  const near = useNearMe((pres) => set({ pres, tri: "distance" }));
  const noPlace = { pres: null, rayon: null, tri: null };

  const used: readonly (readonly [string, () => void])[] = [
    ...(filters.ouvert === "tard" ? [[t("open_tard"), () => set({ ouvert: null })] as const] : []),
    ...(filters.rayon
      ? [[t("within", { distance: formatDistance(filters.rayon, locale) }), () => set({ rayon: null })] as const]
      : []),
    ...filters.genre.map(
      (g) => [labels.genre(g), () => set({ genre: filters.genre.filter((x) => x !== g).join(",") || null })] as const,
    ),
    ...TOGGLES.filter((key) => filters[key]).map((key) => [t(`filter_${key}`), () => set({ [key]: null })] as const),
    ...(filters.arrondissement
      ? [[zoneName(filters.arrondissement), () => set({ arrondissement: null })] as const]
      : []),
    ...(params.favoris ? [[t("favorites"), () => set({ favoris: null })] as const] : []),
  ];

  return (
    <div className="space-y-2" data-testid="quick-filters">
      <Sections state={state} />
      <Line label={t("filters")} stacked={false}>
        <Chip
          active={filters.ouvert === "maintenant"}
          onClick={() => set({ ouvert: filters.ouvert === "maintenant" ? null : "maintenant" })}
        >
          {t("open_maintenant")}
        </Chip>
        <Chip active={filters.pres !== null} onClick={() => (filters.pres ? set(noPlace) : near.locate())}>
          <LocateFixed className="size-4" aria-hidden="true" />
          {near.state === "asking" ? t("near_asking") : t("near")}
        </Chip>
        {used.map(([name, remove]) => (
          <Chip key={name} active onClick={remove} label={t("without_filter", { filter: name })}>
            {name}
            <X className="size-4" aria-hidden="true" />
          </Chip>
        ))}
      </Line>
      {(near.state === "refused" || near.state === "far") && (
        <p role="status" className="text-[0.95rem]">
          {t(`near_${near.state}`)}
        </p>
      )}
    </div>
  );
}

/** The parts of the guide first, then the kinds of the one chosen, then what a visitor needs. */
export function GuideFilters({ state, facettes, stacked = false, districts = "always" }: GuideFiltersProps) {
  const t = useTranslations("guide");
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
      <Sections state={state} stacked={stacked} />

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
