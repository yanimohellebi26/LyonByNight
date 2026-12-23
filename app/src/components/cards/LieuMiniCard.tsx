"use client";

import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cityOf, drinkPrice, rating, streetOf } from "@/lib/utils/lieu-line";
import type { Lieu } from "@/types";

interface LieuMiniCardProps {
  readonly lieu: Lieu & { readonly _distance?: number | null };
  readonly isActive?: boolean;
  readonly onHover?: (id: string | null) => void;
}

/** A venue in the map's list and in its popup. */
export function LieuMiniCard({ lieu, isActive, onHover }: LieuMiniCardProps) {
  const locale = useLocale();
  const distance = lieu._distance;

  return (
    <Link
      href={`/lieu/${lieu.slug}`}
      className={`block border-b border-l-4 border-b-border px-3 py-2.5 ${isActive ? "border-l-signal bg-secondary" : "border-l-transparent hover:bg-secondary"}`}
      onMouseEnter={() => onHover?.(lieu.id)}
      onMouseLeave={() => onHover?.(null)}
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-display text-2xl font-extrabold leading-none">{lieu.nom}</span>
        <span className="shrink-0 text-sm font-semibold">{lieu.prix.fourchette}</span>
      </span>
      <span className="mt-1 block text-sm text-muted-foreground">
        {[streetOf(lieu.adresse), cityOf(lieu.arrondissement)].filter(Boolean).join(", ") || "Lyon"}
      </span>
      <span className="block text-sm">
        {[
          lieu.note !== null && `${rating(lieu.note, locale)}/5`,
          drinkPrice(lieu.prix, locale),
          lieu.musique.slice(0, 2).join(", "),
          distance != null && (distance < 1 ? `${Math.round(distance * 1000)} m` : `${rating(distance, locale)} km`),
        ]
          .filter(Boolean)
          .join(", ")}
      </span>
    </Link>
  );
}
