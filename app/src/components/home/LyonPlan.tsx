import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { DISTRICTS, PLAN_HEIGHT, PLAN_WIDTH, RIVERS, isOnPlan, project } from "@/lib/geo/lyon-plan";
import type { Lieu } from "@/types";

/** Where each district's label sits when its centre falls on a river or on dense dots. */
const LABEL_SHIFT: Record<string, readonly [number, number]> = {
  "2e": [-4, 40],
  "5e": [-60, 0],
};

/**
 * The city as navigation: each district opens its list. Rivers are flat ink,
 * every located venue is one red dot.
 */
export async function LyonPlan({ lieux }: { readonly lieux: readonly Lieu[] }) {
  const t = await getTranslations("home");
  const counts = new Map<string, number>();
  for (const { arrondissement } of lieux) {
    if (arrondissement) counts.set(arrondissement, (counts.get(arrondissement) ?? 0) + 1);
  }
  // One path for all the dots: zero-length strokes with round caps.
  const dots = lieux
    .filter((l) => isOnPlan(l.coordonnees))
    .map((l) => {
      const { x, y } = project(l.coordonnees!);
      return `M${Math.round(x)} ${Math.round(y)}h0`;
    })
    .join("");

  return (
    <nav aria-label={t("plan_label")} data-testid="lyon-plan">
      <svg viewBox={`40 20 ${PLAN_WIDTH - 60} ${PLAN_HEIGHT - 60}`} className="block h-auto w-full">
        <g>
          {DISTRICTS.map((d) => (
            <path key={d.id} d={d.d} className="fill-plan-land stroke-plan-line" strokeWidth={2} />
          ))}
        </g>
        <path d={RIVERS} className="pointer-events-none fill-plan-water" />
        <path d={dots} className="pointer-events-none fill-none stroke-signal" strokeWidth={6.5} strokeLinecap="round" />
        {DISTRICTS.map((d) => {
          const [dx, dy] = LABEL_SHIFT[d.id] ?? [0, 0];
          const count = counts.get(d.id) ?? 0;
          return (
            <Link
              key={d.id}
              href={`/explorer?arrondissement=${d.id}`}
              aria-label={t("plan_district", { district: d.id, count })}
              className="group outline-none"
            >
              <path
                d={d.d}
                className="fill-transparent stroke-transparent transition-colors group-hover:fill-signal/20 group-hover:stroke-primary group-focus-visible:fill-signal/20 group-focus-visible:stroke-primary"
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
                  {count}
                </tspan>
              </text>
            </Link>
          );
        })}
      </svg>
    </nav>
  );
}
