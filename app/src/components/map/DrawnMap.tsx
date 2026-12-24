"use client";

import { useMemo } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { LieuMiniCard } from "@/components/cards/LieuMiniCard";
import { CityPlan } from "@/components/plan/CityPlan";
import { boxOfVenues } from "@/lib/geo/plan-view";
import type { Lieu } from "@/types";

interface DrawnMapProps {
  readonly lieux: readonly Lieu[];
  readonly selected: Lieu | null;
  readonly onSelect: (lieu: Lieu | null) => void;
  readonly hoveredId: string | null;
  readonly onHover?: (id: string | null) => void;
  /** Padding that keeps the plan clear of the list laid over the map */
  readonly inset?: string;
  readonly className?: string;
}

/** The drawn plan in place of the street map, when that one cannot be shown. */
export function DrawnMap({ lieux, selected, onSelect, hoveredId, onHover, inset = "", className = "" }: DrawnMapProps) {
  const t = useTranslations("map");
  const tCommon = useTranslations("common");
  const box = useMemo(() => (selected ? boxOfVenues([selected], { min: 260 }) : undefined), [selected]);

  return (
    <div className={`night relative ${className}`} data-testid="drawn-map">
      <CityPlan
        venues={lieux}
        box={box}
        activeId={hoveredId ?? selected?.id}
        onActive={onHover}
        onPick={(id) => onSelect(lieux.find((l) => l.id === id) ?? null)}
        label={t("plan_label", { count: lieux.length })}
        className={`absolute inset-0 h-full w-full pt-14 md:pt-0 ${inset}`}
      />
      {selected && (
        <div
          className="absolute inset-x-3 top-14 z-10 border-2 border-primary bg-card md:inset-x-auto md:right-6 md:top-16 md:w-72"
          data-testid="map-popup"
        >
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-label={tCommon("close")}
            className="absolute right-1 top-1 z-10 grid size-9 place-items-center rounded-sm bg-card hover:bg-secondary"
          >
            <X className="size-4" />
          </button>
          <div className="pr-9">
            <LieuMiniCard lieu={selected} />
          </div>
        </div>
      )}
    </div>
  );
}
