"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { PlaceSymbol } from "@/components/guide/PlaceSymbol";
import { CityPlan } from "@/components/plan/CityPlan";
import { isOnPlan, project } from "@/lib/geo/lyon-plan";
import { CITY_BOX, boxAround, boxOfDistrict, type PlanBox } from "@/lib/geo/plan-view";
import { clusterIndex, zoomOfBox, type Around } from "@/lib/map/clusters";
import type { LieuPoint } from "@/types/guide";

interface DrawnMapProps {
  readonly places: readonly LieuPoint[];
  /** Picked for a route, in order. */
  readonly chosen: readonly LieuPoint[];
  readonly selected: LieuPoint | null;
  readonly onSelect: (place: LieuPoint | null) => void;
  readonly activeId: string | null;
  readonly around: Around | null;
  readonly district: string | null;
  readonly className?: string;
}

/** One kilometre, in units of the plan. */
const KM = project({ lat: 45.75, lng: 4.8 }).y - project({ lat: 45.75 + 1 / 111.32, lng: 4.8 }).y;

/** The drawn plan in place of the street map, when that one cannot be shown. */
export function DrawnMap({
  places,
  chosen,
  selected,
  onSelect,
  activeId,
  around,
  district,
  className = "",
}: DrawnMapProps) {
  const t = useTranslations("map");
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 800 });
  const [opened, setOpened] = useState<PlanBox | null>(null);
  const onPlan = useMemo(() => places.filter((p) => isOnPlan(p.coordonnees)), [places]);
  const index = useMemo(() => clusterIndex(onPlan, 64), [onPlan]);

  /* Where the filters lead; a click on a group goes further, until they change. */
  const asked = useMemo(() => {
    if (around && isOnPlan(around))
      return boxAround([project(around)], {
        min: (around.radius ?? 1) * KM * 2.4,
      });
    return boxOfDistrict(district);
  }, [around, district]);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOpened(null));
    return () => cancelAnimationFrame(id);
  }, [asked]);

  useEffect(() => {
    if (!frame.current) return;
    const watch = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width > 0) setSize({ w: contentRect.width, h: contentRect.height });
    });
    watch.observe(frame.current);
    return () => watch.disconnect();
  }, []);
  /** Plan units under one pixel. */
  const unit = (b: PlanBox) => Math.max(b.w / size.w, b.h / size.h);

  const box = useMemo(() => {
    const wide = opened ?? asked;
    if (!selected || !isOnPlan(selected.coordonnees)) return wide;
    const near = boxAround([project(selected.coordonnees)], {
      min: Math.min(260, wide.w),
    });
    // On a phone the card covers the lower half: the place goes above it.
    return size.w < 700 ? { ...near, y: near.y + size.h * 0.24 * (near.w / size.w) } : near;
  }, [opened, selected, asked, size]);
  const zoom = Math.floor(zoomOfBox(box, box.w / Math.max(box.w / size.w, box.h / size.h)));
  const marks = useMemo(() => index.marks(zoom), [index, zoom]);
  const lit = selected ?? onPlan.find((p) => p.id === activeId) ?? null;
  const me = around && isOnPlan(around) ? project(around) : null;

  return (
    <div ref={frame} className={`night relative ${className}`} data-testid="drawn-map">
      <CityPlan
        venues={lit ? [lit] : []}
        activeId={lit?.id}
        box={box}
        label={t("plan_label", { count: places.length })}
        className="absolute inset-0 h-full w-full"
        overlay={(shown) => {
          const px = unit(shown);
          return (
            <>
              {me && (
                <g className="pointer-events-none">
                  {around?.radius && (
                    <circle
                      cx={me.x}
                      cy={me.y}
                      r={around.radius * KM}
                      className="fill-signal/10 stroke-signal"
                      strokeWidth={2 * px}
                      strokeDasharray={`${6 * px} ${4 * px}`}
                    />
                  )}
                  <circle
                    cx={me.x}
                    cy={me.y}
                    r={7 * px}
                    className="fill-foreground stroke-signal"
                    strokeWidth={4 * px}
                  />
                </g>
              )}
              {chosen.length > 1 && (
                <path
                  d={`M${chosen
                    .map((p) => project(p.coordonnees))
                    .map((p) => `${p.x} ${p.y}`)
                    .join("L")}`}
                  className="pointer-events-none fill-none stroke-signal"
                  strokeWidth={3 * px}
                  strokeLinejoin="round"
                />
              )}
              {marks.map((mark) => {
                const { x, y } = project(mark.at);
                if (mark.kind === "place") {
                  const side = 34 * px;
                  return (
                    <g
                      key={mark.place.id}
                      onClick={() => onSelect(mark.place)}
                      className="cursor-pointer"
                      data-testid="map-place"
                    >
                      <title>{mark.place.nom}</title>
                      <PlaceSymbol
                        univers={mark.place.univers}
                        active={mark.place.id === lit?.id}
                        x={x - side / 2}
                        y={y - side / 2}
                        size={side}
                      />
                    </g>
                  );
                }
                const r = (mark.count < 10 ? 14 : mark.count < 100 ? 17 : 21) * px;
                return (
                  <g
                    key={`group-${mark.id}`}
                    className="cursor-pointer"
                    data-testid="map-group"
                    onClick={() => {
                      onSelect(null);
                      const corners = index.members(mark.id).map((p) => project(p.coordonnees));
                      setOpened(boxAround(corners, { margin: 30, min: 40 }));
                    }}
                  >
                    <circle cx={x} cy={y} r={r} className="fill-primary stroke-background" strokeWidth={3 * px} />
                    <text
                      x={x}
                      y={y + 5.5 * px}
                      textAnchor="middle"
                      fontSize={15 * px}
                      className="fill-primary-foreground font-bold"
                    >
                      {mark.count}
                    </text>
                  </g>
                );
              })}
              {chosen.map((p, i) => {
                const { x, y } = project(p.coordonnees);
                return (
                  <g key={p.id} className="cursor-pointer" onClick={() => onSelect(p)}>
                    <circle cx={x} cy={y} r={14 * px} className="fill-signal stroke-background" strokeWidth={3 * px} />
                    <text
                      x={x}
                      y={y + 6 * px}
                      textAnchor="middle"
                      fontSize={17 * px}
                      className="fill-signal-foreground font-bold"
                    >
                      {i + 1}
                    </text>
                  </g>
                );
              })}
            </>
          );
        }}
      />
      {(opened || box.w < CITY_BOX.w * 0.8) && (
        <button
          type="button"
          onClick={() => {
            onSelect(null);
            setOpened(CITY_BOX);
          }}
          className="absolute right-3 top-3 z-10 min-h-10 rounded-sm border border-input bg-background px-3 font-semibold hover:bg-secondary"
        >
          {t("whole_city")}
        </button>
      )}
    </div>
  );
}
