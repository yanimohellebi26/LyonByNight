import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { NeighbourName } from "@/components/plan/CityPlan";
import { getGuide } from "@/lib/data/guide";
import {
  DISTRICTS,
  LABEL_SHIFT,
  NEIGHBOUR,
  PLAN_HEIGHT,
  PLAN_WIDTH,
  RIVERS,
  isOnPlan,
  project,
} from "@/lib/geo/lyon-plan";
import { zoneName, zoneOf } from "@/lib/guide/line";
import type { Lieu } from "@/types/guide";

/** One path for all the dots: zero-length strokes with round caps. */
const dots = (lieux: readonly Lieu[]) =>
  lieux
    .filter((l) => isOnPlan(l.coordonnees))
    .map((l) => {
      const { x, y } = project(l.coordonnees);
      return `M${Math.round(x)} ${Math.round(y)}h0`;
    })
    .join("");

/**
 * The city as navigation: each district opens its list. Rivers are flat ink;
 * every place is a dot, violet for the evening and orange for the day.
 */
export async function LyonPlan() {
  const t = await getTranslations("home");
  const guide = getGuide();
  const counts = new Map<string, number>();
  for (const lieu of guide) {
    const zone = zoneOf(lieu);
    if (zone) counts.set(zone, (counts.get(zone) ?? 0) + 1);
  }
  const target = (id: string) => ({
    href: `/explorer?arrondissement=${id}`,
    "aria-label": t("plan_district", { district: zoneName(id), count: counts.get(id) ?? 0 }),
  });

  return (
    <nav aria-label={t("plan_label")} data-testid="lyon-plan">
      <svg viewBox={`40 20 ${PLAN_WIDTH - 60} ${PLAN_HEIGHT - 60}`} className="block h-auto w-full">
        <g>
          {DISTRICTS.map((d) => (
            <path key={d.id} d={d.d} className="fill-plan-land stroke-plan-line" strokeWidth={2} />
          ))}
        </g>
        <path d={RIVERS} className="pointer-events-none fill-plan-water" />
        <g className="pointer-events-none fill-none" strokeLinecap="round">
          <path
            d={dots(guide.filter((l) => l.univers !== "sortir"))}
            className="stroke-[var(--univers-manger)]"
            strokeWidth={4.5}
            opacity={0.6}
          />
          <path
            d={dots(guide.filter((l) => l.univers === "sortir"))}
            className="stroke-[var(--univers-sortir)]"
            strokeWidth={6}
          />
        </g>
        {DISTRICTS.map((d) => {
          const [dx, dy] = LABEL_SHIFT[d.id] ?? [0, 0];
          return (
            <Link key={d.id} {...target(d.id)} className="group outline-none">
              <path
                d={d.d}
                className="fill-transparent stroke-transparent transition-colors group-hover:fill-primary/15 group-hover:stroke-primary group-focus-visible:fill-primary/15 group-focus-visible:stroke-primary"
                strokeWidth={5}
              />
              <text
                x={d.cx + dx}
                y={d.cy + dy}
                textAnchor="middle"
                className="fill-foreground stroke-plan-land font-display font-extrabold"
                strokeWidth={9}
                strokeLinejoin="round"
                paintOrder="stroke"
                fontSize={50}
              >
                {d.id}
                <tspan x={d.cx + dx} dy={30} fontSize={30} className="font-sans font-semibold">
                  {counts.get(d.id) ?? 0}
                </tspan>
              </text>
            </Link>
          );
        })}
        <Link {...target(NEIGHBOUR.id)} className="group outline-none">
          <NeighbourName count={counts.get(NEIGHBOUR.id)} />
        </Link>
      </svg>
    </nav>
  );
}
