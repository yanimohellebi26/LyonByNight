"use client";

import { GitCompareArrows, Heart } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { NightBar } from "@/components/night/NightBar";
import { DistrictStamp } from "@/components/plan/DistrictStamp";
import { OpenStatusBadge } from "@/components/shared/OpenStatusBadge";
import { cityOf, drinkPrice, rating, streetOf } from "@/lib/utils/lieu-line";
import type { Lieu } from "@/types";

interface GuideRowProps {
  readonly lieu: Lieu;
  /** Large, in place of the small plan: the distance from another venue. */
  readonly lead?: string;
  readonly onCompare?: (id: string) => void;
  readonly isCompared?: boolean;
  readonly onToggleFavorite?: (id: string) => void;
  readonly isFavorite?: boolean;
  readonly active?: boolean;
  readonly onActive?: (id: string | null) => void;
}

/** A venue of the guide: where it is in the city, what it is, what it costs, until when. */
export function GuideRow({
  lieu,
  lead,
  onCompare,
  isCompared,
  onToggleFavorite,
  isFavorite,
  active,
  onActive,
}: GuideRowProps) {
  const t = useTranslations("lieu");
  const locale = useLocale();
  const place = [streetOf(lieu.adresse), cityOf(lieu.arrondissement)].filter(Boolean).join(", ") || "Lyon";
  const music = lieu.musique.slice(0, 3).join(", ");
  const drink = drinkPrice(lieu.prix, locale);

  return (
    <li
      data-testid="lieu-row"
      onMouseEnter={onActive && (() => onActive(lieu.id))}
      onMouseLeave={onActive && (() => onActive(null))}
      onFocus={onActive && (() => onActive(lieu.id))}
      onBlur={onActive && (() => onActive(null))}
      className={`group relative grid grid-cols-[4.5rem_minmax(0,1fr)_auto] gap-x-3 border-b py-3 transition-colors sm:grid-cols-[6rem_minmax(0,1fr)_12.5rem] grid-rows-[auto_1fr] sm:gap-x-5 ${
        active ? "bg-card" : "hover:bg-card"
      }`}
    >
      {lead ? (
        <span className="night row-span-2 grid size-[4.5rem] place-items-center font-display text-2xl font-extrabold sm:size-24 sm:text-3xl">
          {lead}
        </span>
      ) : (
        <DistrictStamp
          arrondissement={lieu.arrondissement}
          coordonnees={lieu.coordonnees}
          className="row-span-2 size-[4.5rem] sm:size-24"
        />
      )}

      <div className="col-start-2 row-span-2 min-w-0">
        <h3 className="font-display text-[1.75rem] font-extrabold leading-none sm:text-[2.1rem]">
          {/* The whole row opens the venue; the buttons sit above this link. */}
          <Link
            href={`/lieu/${lieu.slug}`}
            className={`decoration-signal decoration-[3px] underline-offset-4 after:absolute after:inset-0 group-hover:underline ${active ? "underline" : ""}`}
          >
            {lieu.nom}
          </Link>
        </h3>
        <p className="mt-1 text-[0.95rem] text-muted-foreground">{place}</p>
        <p className="text-[0.95rem]">
          {lieu.type === "club" ? t("type_club") : t("type_bar")}
          {music && <>, {music}</>}
          <OpenStatusBadge horaires={lieu.horaires} />
        </p>
      </div>

      <div className="col-start-3 row-start-1 grid grid-cols-[1fr_auto] items-baseline gap-x-3 self-start text-right sm:text-left">
        <p className="contents whitespace-nowrap sm:block">
          <span className="font-semibold">{lieu.prix.fourchette}</span>
          {drink && <span className="col-span-2 row-start-2 text-sm text-muted-foreground sm:ml-2">{drink}</span>}
        </p>
        {lieu.note !== null && (
          <p className="whitespace-nowrap text-[0.95rem] tabular-nums" title={t("rating_out_of_5")}>
            <span className="font-display text-2xl font-extrabold leading-none">{rating(lieu.note, locale)}</span>
            <span className="text-muted-foreground">/5</span>
          </p>
        )}
      </div>

      {/* On a phone the hours take the full width, under the text. */}
      <div className="contents sm:col-start-3 sm:row-start-2 sm:flex sm:items-end sm:justify-between sm:gap-3">
        <NightBar
          horaires={lieu.horaires}
          className="col-span-2 col-start-2 row-start-3 mt-2 min-w-0 flex-1 sm:mt-0 sm:pb-1"
        />
        {(onToggleFavorite || onCompare) && (
          <span className="relative z-10 col-start-3 row-start-2 -mr-2 ml-auto flex self-end">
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
    </li>
  );
}

export function GuideRowSkeletons({ count = 8 }: { readonly count?: number }) {
  return (
    <ul className="border-t-2 border-primary" aria-hidden="true">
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
