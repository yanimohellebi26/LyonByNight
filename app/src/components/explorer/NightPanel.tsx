"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useGuidePoints } from "@/hooks/useGuidePoints";
import { useRouter } from "@/i18n/navigation";
import { zoneName } from "@/lib/guide/line";
import type { Around } from "@/lib/map/clusters";
import { QUARTIERS } from "@/lib/quartiers";
import type { LieuPoint } from "@/types/guide";

interface NightPanelProps {
  /** Filters of the list, as /api/guide takes them. */
  readonly query: string;
  /** Limits the map to these ids (comma separated), for the favourites. */
  readonly ids: string | null;
  readonly around: Around | null;
  readonly district: string | null;
  readonly onDistrict: (district: string | null) => void;
  readonly activeId: string | null;
}

/** Same width as Tailwind's `lg`: below it the panel is not shown, so nothing is fetched. */
const WIDE = "(min-width: 64rem)";

/* The map library is heavy: only a wide screen loads it. */
const MapView = dynamic(() => import("@/components/map/MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="min-h-0 flex-1 animate-pulse bg-secondary" aria-hidden="true" />,
});

const NONE: readonly LieuPoint[] = [];

/** The street map beside the list, with the same places; the one pointed at in the list stands out. */
export function NightPanel({ query, ids, around, district, onDistrict, activeId }: NightPanelProps) {
  const t = useTranslations("explorer");
  const lang = useLocale() === "en" ? "en" : "fr";
  const router = useRouter();
  const [wide, setWide] = useState(false);
  const { points } = useGuidePoints(wide ? [query, ids !== null && `ids=${ids}`].filter(Boolean).join("&") : null);

  useEffect(() => {
    const media = window.matchMedia(WIDE);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const open = useCallback((place: LieuPoint | null) => place && router.push(`/lieu/${place.slug}`), [router]);
  const photos = useMemo(() => QUARTIERS.filter((q) => q.arrondissement === district), [district]);

  return (
    <aside
      aria-label={t("map_label")}
      data-testid="explorer-map"
      className="sticky top-16 hidden h-[calc(100dvh-4rem)] flex-col border-l border-border lg:flex"
    >
      {wide && (
        <MapView
          places={points}
          chosen={NONE}
          selected={null}
          onSelect={open}
          activeId={activeId}
          around={around}
          district={district}
          className="min-h-0 w-full flex-1"
        />
      )}
      {district !== null && (
        <div className="flex min-h-20 items-center gap-5 border-t border-border px-6 py-4">
          {photos.slice(0, 1).map((q) => (
            <span key={q.id} className="relative block aspect-[3/2] w-40 shrink-0">
              <Image src={`/images/quartiers/${q.id}.webp`} alt={q.alt[lang]} fill unoptimized className="object-cover" />
            </span>
          ))}
          <div>
            <p className="font-display text-3xl font-extrabold leading-none">
              {photos.length > 0 ? photos.map((q) => q.name[lang]).join(", ") : zoneName(district)}
            </p>
            {photos[0] && <p className="mt-1 text-[0.95rem] text-muted-foreground">{photos[0].description[lang]}</p>}
            <button
              type="button"
              onClick={() => onDistrict(null)}
              className="mt-1 min-h-9 font-semibold underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary"
            >
              {t("whole_city")}
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
