"use client";

import { GitCompareArrows, Heart } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { OpenStatusBadge } from "@/components/shared/OpenStatusBadge";
import { cityOf, drinkPrice, rating, streetOf } from "@/lib/utils/lieu-line";
import type { Lieu } from "@/types";

interface LieuRowProps {
  readonly lieu: Lieu;
  readonly onCompare?: (id: string) => void;
  readonly isCompared?: boolean;
  readonly onToggleFavorite?: (id: string) => void;
  readonly isFavorite?: boolean;
}

/** One line of the programme: name, street, music, price, rating. */
export function LieuRow({ lieu, onCompare, isCompared, onToggleFavorite, isFavorite }: LieuRowProps) {
  const t = useTranslations("lieu");
  const locale = useLocale();
  const place = [streetOf(lieu.adresse), cityOf(lieu.arrondissement)].filter(Boolean).join(", ") || "Lyon";
  const music = lieu.musique.slice(0, 3).join(", ");
  const drink = drinkPrice(lieu.prix, locale);

  return (
    <li
      data-testid="lieu-row"
      className="group relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-b py-3 transition-colors hover:bg-card md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_9.5rem_5.5rem] md:items-baseline md:gap-x-6"
    >
      <div className="min-w-0">
        <h3 className="font-display text-[1.75rem] font-extrabold leading-[1.05]">
          {/* The whole line opens the venue; the buttons sit above this link. */}
          <Link
            href={`/lieu/${lieu.slug}`}
            className="decoration-signal decoration-[3px] underline-offset-4 after:absolute after:inset-0 group-hover:underline"
          >
            {lieu.nom}
          </Link>
        </h3>
        <p className="mt-0.5 text-[0.95rem] text-muted-foreground">{place}</p>
      </div>

      <p className="col-start-1 text-[0.95rem] md:col-start-2">
        {lieu.type === "club" ? t("type_club") : t("type_bar")}
        {music && <>, {music}</>}
        <OpenStatusBadge horaires={lieu.horaires} />
      </p>

      <p className="col-start-2 row-start-1 whitespace-nowrap text-right md:col-start-3 md:text-left">
        <span className="font-semibold">{lieu.prix.fourchette}</span>
        {drink && <span className="block text-sm text-muted-foreground md:ml-2 md:inline">{drink}</span>}
      </p>

      <div className="relative z-10 col-start-2 row-start-2 flex items-center justify-end gap-0.5 md:col-start-4 md:row-start-1">
        {lieu.note !== null && (
          <span className="mr-1 whitespace-nowrap text-[0.95rem] tabular-nums" title={t("rating_out_of_5")}>
            {rating(lieu.note, locale)}
            <span className="text-muted-foreground">/5</span>
          </span>
        )}
        {onToggleFavorite && (
          <button
            type="button"
            onClick={() => onToggleFavorite(lieu.id)}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? t("remove_favorite") : t("add_favorite")}
            className="grid size-8 place-items-center rounded-sm hover:bg-secondary"
          >
            <Heart className={`size-[1.1rem] ${isFavorite ? "fill-signal text-signal" : "text-muted-foreground"}`} />
          </button>
        )}
        {onCompare && (
          <button
            type="button"
            onClick={() => onCompare(lieu.id)}
            aria-pressed={isCompared}
            aria-label={isCompared ? t("remove_compare") : t("add_compare")}
            className={`grid size-8 place-items-center rounded-sm ${
              isCompared ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"
            }`}
          >
            <GitCompareArrows className="size-[1.1rem]" />
          </button>
        )}
      </div>
    </li>
  );
}

export function LieuRowSkeletons({ count = 10 }: { readonly count?: number }) {
  return (
    <ul className="border-t-2 border-primary" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="animate-pulse border-b py-3">
          <div className="h-7 w-48 bg-muted" />
          <div className="mt-2 h-4 w-64 max-w-full bg-muted" />
        </li>
      ))}
    </ul>
  );
}
