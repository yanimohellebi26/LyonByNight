"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { StreetPlan } from "@/components/map/StreetPlan";
import type { PlanVenue } from "@/components/plan/CityPlan";
import { Link, useRouter } from "@/i18n/navigation";
import { isOnPlan } from "@/lib/geo/lyon-plan";
import { REACH_KM } from "@/lib/guide/reach";
import { boxOfDistrict, boxOfVenues } from "@/lib/geo/plan-view";

interface VenuePlanProps {
  readonly venue: PlanVenue;
  readonly around: readonly (PlanVenue & { readonly slug: string })[];
  readonly district: string | null;
  readonly className?: string;
}

/** The streets around a venue: itself in red, the others named under the pointer. */
export function VenuePlan({ venue, around, district, className = "" }: VenuePlanProps) {
  const t = useTranslations("lieu");
  const router = useRouter();
  const [activeId, setActiveId] = useState<string | null>(null);
  const venues = useMemo(() => [venue], [venue]);
  const placed = isOnPlan(venue.coordonnees);
  const box = useMemo(
    () => (placed ? boxOfVenues([venue], { min: 230 }) : boxOfDistrict(district)),
    [placed, venue, district]
  );

  return (
    <div className={`relative ${className}`}>
      <StreetPlan
        venues={venues}
        others={around}
        box={box}
        activeId={activeId ?? venue.id}
        onActive={setActiveId}
        onPick={(id) => {
          const lieu = around.find((l) => l.id === id);
          if (lieu) router.push(`/lieu/${lieu.slug}`);
        }}
        label={placed ? t("plan_around", { name: venue.nom, count: around.length }) : t("plan_unknown")}
        testId="lieu-plan"
        className="absolute inset-0 h-full w-full"
      />
      {placed && around.length > 0 && (
        <Link
          href={`/explorer?pres=${venue.coordonnees!.lat},${venue.coordonnees!.lng}&rayon=${REACH_KM}&tri=distance`}
          className="absolute left-3 top-3 z-10 flex min-h-10 items-center rounded-md bg-card px-3 font-semibold text-foreground shadow-[0_1px_4px_rgb(0_0_0/0.35)] hover:bg-secondary"
        >
          {t("around_list", { count: around.length })}
        </Link>
      )}
      {!placed && (
        <p className="absolute inset-x-0 bottom-0 border-t bg-background px-4 py-3 md:px-6">{t("position_unknown")}</p>
      )}
    </div>
  );
}
