"use client";

import { GitCompareArrows, Heart } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatDistance } from "@/lib/geo/route";
import { duration, placeLine } from "@/lib/guide/line";
import type { LieuListe } from "@/types/guide";
import { DrinkFacts } from "./DrinkFacts";
import { OpenState } from "./Hours";
import { PlacePicture } from "./PlacePicture";
import { useLabels } from "./useLabels";

interface PlaceTileProps {
  readonly lieu: LieuListe;
  readonly onCompare?: (id: string) => void;
  readonly isCompared?: boolean;
  readonly onToggleFavorite?: (id: string) => void;
  readonly isFavorite?: boolean;
  readonly active?: boolean;
  readonly onActive?: (id: string | null) => void;
  readonly sizes?: string;
  /** The first picture of the page: asked for at once. */
  readonly priority?: boolean;
  /** Said in place of the opening state, on nights when ordinary hours may not hold. */
  readonly state?: React.ReactNode;
}

const ROUND = "grid size-10 place-items-center rounded-full transition-colors";
/** Over a picture only: on the card itself they need none. */
const LIFT = "shadow-[0_1px_4px_rgb(0_0_0/0.3)]";

/** A place as a picture first: what makes someone want to go, then what they need to know. */
export function PlaceTile({
  lieu,
  onCompare,
  isCompared,
  onToggleFavorite,
  isFavorite,
  active,
  onActive,
  sizes = "(min-width: 1280px) 22rem, (min-width: 640px) 45vw, 92vw",
  priority,
  state,
}: PlaceTileProps) {
  const t = useTranslations("guide");
  const locale = useLocale();
  const labels = useLabels();
  const why = lieu.visite?.pourquoi[locale === "en" ? "en" : "fr"];
  const facts = [
    lieu.visite?.duree_min && duration(lieu.visite.duree_min),
    !lieu.tarif && labels.price(lieu),
    lieu.guides > 0 && t("cited", { count: lieu.guides }),
    lieu.distance !== undefined && t("away", { distance: formatDistance(lieu.distance, locale) }),
  ].filter(Boolean);

  const buttons = Number(Boolean(onCompare)) + Number(Boolean(onToggleFavorite));
  const lift = lieu.photo ? LIFT : "";

  return (
    <li
      data-testid="lieu-row"
      onMouseEnter={onActive && (() => onActive(lieu.id))}
      onMouseLeave={onActive && (() => onActive(null))}
      onFocus={onActive && (() => onActive(lieu.id))}
      onBlur={onActive && (() => onActive(null))}
      className={`group relative flex overflow-hidden rounded-xl bg-card ring-1 transition-shadow hover:shadow-[0_6px_20px_rgb(40_10_30/0.14)] ${
        lieu.photo ? "flex-col sm:row-span-2" : "items-start self-start"
      } ${active ? "ring-2 ring-primary" : "ring-border"}`}
    >
      {/* Without a photograph, a line of the list: the drawing of a section is not worth the room of a picture. */}
      <PlacePicture
        photo={lieu.photo}
        univers={lieu.univers}
        sizes={sizes}
        priority={priority}
        className={lieu.photo ? "aspect-[3/2] w-full" : "my-4 ml-4 size-16 shrink-0 rounded-lg"}
      />
      {buttons > 0 && (
        <span className="absolute right-2.5 top-2.5 z-10 flex gap-2">
          {onCompare && (
            <button
              type="button"
              onClick={() => onCompare(lieu.id)}
              aria-pressed={isCompared}
              aria-label={isCompared ? t("remove_compare") : t("add_compare")}
              className={`${ROUND} ${lift} ${isCompared ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary"}`}
            >
              <GitCompareArrows className="size-5" />
            </button>
          )}
          {onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(lieu.id)}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? t("remove_favorite") : t("add_favorite")}
              className={`${ROUND} ${lift} bg-card text-foreground hover:bg-secondary`}
            >
              <Heart className={`size-5 ${isFavorite ? "fill-primary text-primary" : ""}`} />
            </button>
          )}
        </span>
      )}
      <div className={`flex min-w-0 flex-1 flex-col ${lieu.photo ? "p-4" : "py-3.5 pl-3.5 pr-4"}`}>
        <h3
          className={`font-display text-2xl font-extrabold leading-tight ${
            lieu.photo || !buttons ? "" : buttons === 2 ? "min-h-9 pr-20" : "min-h-9 pr-10"
          }`}
        >
          {/* The whole tile opens the place; the buttons sit above this link. */}
          <Link href={`/lieu/${lieu.slug}`} className="after:absolute after:inset-0 group-hover:text-primary">
            {lieu.nom}
          </Link>
        </h3>
        <p className="mt-0.5 text-[0.95rem]">{labels.kind(lieu)}</p>
        <p className="text-[0.95rem] text-muted-foreground">{placeLine(lieu)}</p>
        {why && <p className="mt-2 text-[0.95rem] leading-snug">{why}</p>}
        <div className="mt-auto pt-2 text-[0.95rem]">
          {state ?? <OpenState lieu={lieu} />}
          {lieu.tarif && <DrinkFacts tarif={lieu.tarif} />}
          {facts.length > 0 && <p className="font-semibold">{facts.join(", ")}</p>}
        </div>
      </div>
    </li>
  );
}

export function PlaceTileSkeletons({ count = 6 }: { readonly count?: number }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="animate-pulse overflow-hidden rounded-xl bg-card ring-1 ring-border">
          <div className="aspect-[3/2] bg-muted" />
          <div className="p-4">
            <div className="h-6 w-40 rounded bg-muted" />
            <div className="mt-2 h-4 w-56 max-w-full rounded bg-muted" />
          </div>
        </li>
      ))}
    </ul>
  );
}
