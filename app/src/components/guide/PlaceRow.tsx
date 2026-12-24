"use client";

import { GitCompareArrows, Heart } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatDistance } from "@/lib/geo/route";
import { duration, placeLine } from "@/lib/guide/line";
import type { LieuListe } from "@/types/guide";
import { DrinkFacts } from "./DrinkFacts";
import { HoursBar, OpenState } from "./Hours";
import { PlacePicture } from "./PlacePicture";
import { useLabels } from "./useLabels";

interface PlaceRowProps {
  readonly lieu: LieuListe;
  readonly onCompare?: (id: string) => void;
  readonly isCompared?: boolean;
  readonly onToggleFavorite?: (id: string) => void;
  readonly isFavorite?: boolean;
  readonly active?: boolean;
  /** The picture beside the name */
  readonly plan?: boolean;
  readonly onActive?: (id: string | null) => void;
}

/** A place in a list: where it is in the city, what it is, until when it is open. */
export function PlaceRow({
  lieu,
  onCompare,
  isCompared,
  onToggleFavorite,
  isFavorite,
  active,
  onActive,
  plan = true,
}: PlaceRowProps) {
  const t = useTranslations("guide");
  const locale = useLocale();
  const labels = useLabels();
  const why = lieu.visite?.pourquoi[locale === "en" ? "en" : "fr"];
  const details = [
    lieu.visite?.duree_min && duration(lieu.visite.duree_min),
    !lieu.tarif && labels.price(lieu),
    lieu.guides > 0 && t("cited", { count: lieu.guides }),
    lieu.distance !== undefined && t("away", { distance: formatDistance(lieu.distance, locale) }),
  ].filter(Boolean);

  return (
    <li
      data-testid="lieu-row"
      onMouseEnter={onActive && (() => onActive(lieu.id))}
      onMouseLeave={onActive && (() => onActive(null))}
      onFocus={onActive && (() => onActive(lieu.id))}
      onBlur={onActive && (() => onActive(null))}
      className={`group relative grid gap-x-3 border-b py-3 transition-colors sm:gap-x-5 ${
        plan
          ? "grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:grid-cols-[6rem_minmax(0,1fr)_13rem]"
          : "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_13rem]"
      } ${active ? "bg-card" : "hover:bg-card"}`}
    >
      {plan && (
        <PlacePicture
          photo={lieu.photo}
          univers={lieu.univers}
          sizes="6rem"
          className="size-[4.5rem] rounded-lg sm:size-24"
        />
      )}

      <div className="min-w-0">
        <h3 className="font-display text-[1.75rem] font-extrabold leading-none sm:text-[2.1rem]">
          {/* The whole row opens the place; the buttons sit above this link. */}
          <Link
            href={`/lieu/${lieu.slug}`}
            className={`decoration-signal decoration-[3px] underline-offset-4 after:absolute after:inset-0 group-hover:underline ${active ? "underline" : ""}`}
          >
            {lieu.nom}
          </Link>
        </h3>
        <p className="mt-1 text-[0.95rem]">{labels.kind(lieu)}</p>
        <p className="text-[0.95rem] text-muted-foreground">{placeLine(lieu)}</p>
        {why && <p className="my-1 max-w-[52ch]">{why}</p>}
        {details.length > 0 && <p className="text-[0.95rem] font-semibold">{details.join(", ")}</p>}
        {lieu.tarif && (
          <div className="text-[0.95rem]">
            <DrinkFacts tarif={lieu.tarif} />
          </div>
        )}
        <p className="text-[0.95rem] sm:hidden">
          <OpenState lieu={lieu} />
        </p>
      </div>

      <div className="flex flex-col justify-between">
        <p className="hidden text-[0.95rem] sm:block">
          <OpenState lieu={lieu} />
        </p>
        <div className="flex items-end justify-between gap-3">
          <HoursBar lieu={lieu} className="hidden min-w-0 flex-1 pb-1 sm:block" />
          {(onToggleFavorite || onCompare) && (
            <span className="relative z-10 -mr-2 ml-auto flex flex-col self-end sm:flex-row">
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(lieu.id)}
                  aria-pressed={isFavorite}
                  aria-label={isFavorite ? t("remove_favorite") : t("add_favorite")}
                  className="grid size-10 place-items-center rounded-sm hover:bg-secondary"
                >
                  <Heart className={`size-5 ${isFavorite ? "fill-signal text-signal" : "text-muted-foreground"}`} />
                </button>
              )}
              {onCompare && (
                <button
                  type="button"
                  onClick={() => onCompare(lieu.id)}
                  aria-pressed={isCompared}
                  aria-label={isCompared ? t("remove_compare") : t("add_compare")}
                  className={`grid size-10 place-items-center rounded-sm ${
                    isCompared ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"
                  }`}
                >
                  <GitCompareArrows className="size-5" />
                </button>
              )}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

export function PlaceRowSkeletons({ count = 8 }: { readonly count?: number }) {
  return (
    <ul className="border-t border-border" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="flex animate-pulse gap-5 border-b py-3">
          <div className="size-[4.5rem] bg-muted sm:size-24" />
          <div className="flex-1">
            <div className="h-7 w-48 bg-muted" />
            <div className="mt-2 h-4 w-64 max-w-full bg-muted" />
          </div>
        </li>
      ))}
    </ul>
  );
}
