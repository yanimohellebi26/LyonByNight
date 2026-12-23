"use client";

import { SafeImage } from "@/components/shared/SafeImage";
import { isOnPlan, PLAN_HEIGHT, PLAN_WIDTH, project } from "@/lib/geo/lyon-plan";
import type { Lieu } from "@/types";

type PhotoLieu = Pick<Lieu, "nom" | "photo_cover" | "coordonnees">;

/**
 * Where the venue is, on the drawn plan of Lyon: the picture of a venue we
 * have no photo of. Without coordinates, the whole city is shown, no marker.
 */
export function LieuPlan({ lieu, wide = false }: { readonly lieu: PhotoLieu; readonly wide?: boolean }) {
  const located = isOnPlan(lieu.coordonnees);
  const { x, y } = located ? project(lieu.coordonnees!) : { x: PLAN_WIDTH / 2, y: PLAN_HEIGHT / 2 };
  const half = located ? (wide ? 230 : 130) : PLAN_HEIGHT / 2;

  return (
    <svg
      viewBox={`${x - half} ${y - half} ${half * 2} ${half * 2}`}
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 h-full w-full bg-plan-land"
      aria-hidden="true"
      data-testid="lieu-plan"
    >
      <use href="/images/plan-lyon.svg#districts" className="fill-none stroke-plan-line" strokeWidth={half / 90} />
      <use href="/images/plan-lyon.svg#rivers" className="fill-plan-water" />
      {located && <circle cx={x} cy={y} r={half / 14} className="fill-plan-dot" />}
    </svg>
  );
}

interface LieuPhotoProps {
  readonly lieu: PhotoLieu;
  readonly sizes: string;
  readonly className?: string;
  readonly priority?: boolean;
  readonly wide?: boolean;
}

/** The venue's own photo, or its position on the plan when there is none. */
export function LieuPhoto({ lieu, sizes, className = "object-cover", priority, wide }: LieuPhotoProps) {
  return (
    <SafeImage
      src={lieu.photo_cover}
      alt={lieu.nom}
      sizes={sizes}
      className={className}
      priority={priority}
      fallback={<LieuPlan lieu={lieu} wide={wide} />}
    />
  );
}
