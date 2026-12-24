import { DISTRICTS, isOnPlan, project } from "@/lib/geo/lyon-plan";
import type { Coordonnees } from "@/types";

interface DistrictStampProps {
  readonly arrondissement: string | null;
  readonly coordonnees: Coordonnees | null;
  readonly className?: string;
}

/**
 * The city at night in a square: rivers, the venue's district lit, the venue in
 * red when its address is known. Always the same frame, so that two venues can be told apart at a glance.
 */
export function DistrictStamp({ arrondissement, coordonnees, className = "size-20" }: DistrictStampProps) {
  const district = DISTRICTS.find((d) => d.id === arrondissement);
  const dot = isOnPlan(coordonnees) ? project(coordonnees) : null;

  return (
    <svg
      viewBox="70 110 780 780"
      aria-hidden="true"
      className={`night block shrink-0 ${className}`}
      data-testid="district-stamp"
    >
      {district && <path d={district.d} className="fill-input" />}
      <use href="/images/plan-lyon.svg#districts" className="fill-none stroke-plan-line" strokeWidth={8} />
      <use href="/images/plan-lyon.svg#rivers" className="fill-primary stroke-primary" strokeWidth={5} />
      {dot && <circle cx={dot.x} cy={dot.y} r={42} className="fill-signal stroke-background" strokeWidth={14} />}
    </svg>
  );
}
