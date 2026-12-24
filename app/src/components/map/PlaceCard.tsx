"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { OpenState } from "@/components/guide/Hours";
import { useLabels } from "@/components/guide/useLabels";
import { Link } from "@/i18n/navigation";
import { placeLine } from "@/lib/guide/line";
import { directionsTo } from "@/lib/guide/links";
import type { Lieu, LieuPoint } from "@/types/guide";

interface PlaceCardProps {
  readonly place: LieuPoint;
  readonly chosen: boolean;
  readonly onChoose: () => void;
  readonly onClose: () => void;
}

/** The place picked on the map: its name at once, the rest as soon as it is here. */
export function PlaceCard({ place, chosen, onChoose, onClose }: PlaceCardProps) {
  const t = useTranslations("map");
  const tLieu = useTranslations("lieu");
  const tCommon = useTranslations("common");
  const labels = useLabels();
  const [lieu, setLieu] = useState<Lieu | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/guide/${encodeURIComponent(place.id)}`, {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((json) => json.success && setLieu(json.data as Lieu))
      .catch(() => {}); // the name and the link to the page are enough
    return () => controller.abort();
  }, [place.id]);

  const known = lieu?.id === place.id ? lieu : null;

  return (
    <div className="relative border-2 border-primary bg-card p-3 text-base text-foreground" data-testid="map-popup">
      <button
        type="button"
        onClick={onClose}
        aria-label={tCommon("close")}
        className="absolute right-1 top-1 grid size-10 place-items-center rounded-sm hover:bg-secondary"
      >
        <X className="size-4" />
      </button>
      <Link
        href={`/lieu/${place.slug}`}
        className="block pr-9 font-display text-3xl font-extrabold leading-none decoration-signal decoration-[3px] underline-offset-4 hover:underline"
      >
        {place.nom}
      </Link>
      <p className="mt-1.5 text-[0.95rem]">{known ? labels.kind(known) : labels.genre(place.genre)}</p>
      {known && (
        <>
          <p className="text-[0.95rem] text-muted-foreground">{placeLine(known)}</p>
          <p className="text-[0.95rem]">{[labels.price(known)].filter(Boolean).join(", ")}</p>
          <p className="text-[0.95rem]">
            <OpenState lieu={known} />
          </p>
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <button
          type="button"
          aria-pressed={chosen}
          onClick={onChoose}
          className={`min-h-10 rounded-sm px-3 font-semibold ${
            chosen ? "border border-primary" : "bg-primary text-primary-foreground"
          }`}
        >
          {t(chosen ? "unchoose" : "choose")}
        </button>
        {known && (
          <a
            href={directionsTo(known)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-10 items-center underline underline-offset-4 hover:no-underline"
          >
            {tLieu("directions")}
          </a>
        )}
      </div>
    </div>
  );
}
