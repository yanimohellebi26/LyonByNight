"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CityPlan } from "@/components/plan/CityPlan";
import { useRouter } from "@/i18n/navigation";
import { boxOfDistrict } from "@/lib/geo/plan-view";
import { QUARTIERS } from "@/lib/quartiers";
import type { Lieu } from "@/types";

interface NightPanelProps {
  /** Filters of the list, district left out, as /api/lieux takes them. */
  readonly query: string;
  /** Limits the plan to these ids (comma separated), for the favourites. */
  readonly onlyIds: string | null;
  readonly district: string | null;
  readonly onDistrict: (district: string | null) => void;
  readonly activeId: string | null;
  readonly onActive: (id: string | null) => void;
}

/** Same width as Tailwind's `lg`: below it the panel is not shown, so nothing is fetched. */
const WIDE = "(min-width: 64rem)";

/** The city beside the list: every match lit, a click on a district filters and zooms. */
export function NightPanel({ query, onlyIds, district, onDistrict, activeId, onActive }: NightPanelProps) {
  const t = useTranslations("explorer");
  const tHome = useTranslations("home");
  const lang = useLocale() === "en" ? "en" : "fr";
  const router = useRouter();
  const [wide, setWide] = useState(false);
  const [matches, setMatches] = useState<Lieu[]>([]);

  useEffect(() => {
    const media = window.matchMedia(WIDE);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!wide) return;
    const controller = new AbortController();
    fetch(`/api/lieux?${query}${query ? "&" : ""}limit=1000`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => json.success && setMatches(json.data as Lieu[]))
      .catch(() => {}); // The list says when it cannot be loaded.
    return () => controller.abort();
  }, [query, wide]);

  const shown = useMemo(
    () => (onlyIds === null ? matches : matches.filter((l) => onlyIds.split(",").includes(l.id))),
    [matches, onlyIds]
  );
  const counts = useMemo(() => {
    const byDistrict = new Map<string, number>();
    for (const { arrondissement } of shown) {
      if (arrondissement) byDistrict.set(arrondissement, (byDistrict.get(arrondissement) ?? 0) + 1);
    }
    return byDistrict;
  }, [shown]);

  const box = useMemo(() => boxOfDistrict(district), [district]);
  const photos = QUARTIERS.filter((q) => q.arrondissement === district);

  return (
    <aside
      aria-label={tHome("plan_label")}
      className="night sticky top-16 hidden h-[calc(100dvh-4rem)] flex-col lg:flex"
    >
      {wide && (
        <CityPlan
          venues={shown}
          box={box}
          activeId={activeId}
          onActive={onActive}
          onPick={(id) => {
            const lieu = shown.find((l) => l.id === id);
            if (lieu) router.push(`/lieu/${lieu.slug}`);
          }}
          districts={{
            selected: district,
            counts,
            label: (id) => tHome("plan_district", { district: id, count: counts.get(id) ?? 0 }),
            onToggle: (id) => onDistrict(id === district ? null : id),
          }}
          label={tHome("plan_label")}
          className="min-h-0 w-full flex-1"
        />
      )}
      <div className="flex min-h-20 items-center gap-5 border-t px-6 py-4">
        {district === null ? (
          <p>{t("pick_district")}</p>
        ) : (
          <>
            {photos.slice(0, 1).map((q) => (
              <span key={q.id} className="relative block aspect-[3/2] w-40 shrink-0">
                <Image
                  src={`/images/quartiers/${q.id}-nuit.webp`}
                  alt={q.alt[lang]}
                  fill
                  unoptimized
                  className="object-cover"
                />
              </span>
            ))}
            <div>
              <p className="font-display text-3xl font-extrabold leading-none">
                {photos.length > 0 ? photos.map((q) => q.name[lang]).join(", ") : `Lyon ${district}`}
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
          </>
        )}
      </div>
    </aside>
  );
}
