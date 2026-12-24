"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DISTRICTS, LABEL_SHIFT, NEIGHBOUR, RIVERS, isOnPlan, project } from "@/lib/geo/lyon-plan";
import { CITY_BOX, nearest, type PlanBox } from "@/lib/geo/plan-view";
import type { Coordonnees } from "@/types";

export interface PlanVenue {
  readonly id: string;
  readonly nom: string;
  readonly coordonnees: Coordonnees | null;
}

interface CityPlanProps {
  /** Every one is a red dot. */
  readonly venues?: readonly PlanVenue[];
  /** Venues shown as quiet dots behind the red ones. */
  readonly others?: readonly PlanVenue[];
  /** Venues named on the plan, by a number when `route` links them in order. */
  readonly stops?: readonly PlanVenue[];
  readonly route?: boolean;
  readonly box?: PlanBox;
  readonly activeId?: string | null;
  readonly onActive?: (id: string | null) => void;
  /** A click on a dot. */
  readonly onPick?: (id: string) => void;
  /** Makes the districts buttons. */
  readonly districts?: {
    readonly selected: string | null;
    readonly label: (id: string) => string;
    readonly onToggle: (id: string) => void;
    readonly counts?: ReadonlyMap<string, number>;
  };
  readonly label: string;
  readonly className?: string;
  /** For a plan only a few centimetres tall: dots and numbers drawn larger. */
  readonly small?: boolean;
  readonly testId?: string;
  /** Drawn over the dots, for the stretch of plan shown at this instant. */
  readonly overlay?: (box: PlanBox) => React.ReactNode;
}

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Follows the asked box, sliding to it when it changes. */
function useSlidingBox(target: PlanBox): PlanBox {
  const [box, setBox] = useState(target);
  const current = useRef(target);
  const { x, y, w, h } = target;

  useEffect(() => {
    const from = current.current;
    const start = performance.now();
    const duration = still() ? 0 : 420;
    let frame = requestAnimationFrame(function step(now) {
      const t = duration === 0 ? 1 : Math.min(1, Math.max(0, (now - start) / duration));
      const e = 1 - (1 - t) ** 3;
      const mix = (a: number, b: number) => a + (b - a) * e;
      current.current = { x: mix(from.x, x), y: mix(from.y, y), w: mix(from.w, w), h: mix(from.h, h) };
      setBox(current.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [x, y, w, h]);

  return box;
}

/** Venues with a position of their own; `rank` is their place in the list given. */
const place = (venues: readonly PlanVenue[]) =>
  venues.flatMap((v, i) =>
    isOnPlan(v.coordonnees) ? [{ id: v.id, nom: v.nom, rank: i + 1, ...project(v.coordonnees) }] : []
  );

/** One path for all the dots: zero-length strokes with round caps. */
const dotsPath = (points: readonly { x: number; y: number }[]) => points.map((p) => `M${p.x} ${p.y}h0`).join("");

/**
 * The plan of the home page, as a working surface: it zooms, names its dots,
 * and can filter by district or draw an evening as a route.
 */
export function CityPlan({
  venues = [],
  others = [],
  stops = [],
  route = false,
  box: target = CITY_BOX,
  activeId = null,
  onActive,
  onPick,
  districts,
  label,
  className = "",
  small = false,
  testId = "city-plan",
  overlay,
}: CityPlanProps) {
  const box = useSlidingBox(target);
  const svgRef = useRef<SVGSVGElement>(null);
  const points = useMemo(() => place(venues), [venues]);
  const quiet = useMemo(() => place(others), [others]);
  const marks = useMemo(() => place(stops), [stops]);
  const all = useMemo(() => [...points, ...quiet, ...marks], [points, quiet, marks]);
  const dots = useMemo(() => dotsPath(points), [points]);
  const quietDots = useMemo(() => dotsPath(quiet), [quiet]);

  // Everything drawn keeps about the same size on screen, whatever the zoom.
  const zoom = Math.max(box.w, box.h * 0.9) / 900;
  const close = zoom < 0.62;
  const k = small ? zoom * 2.6 : zoom;
  const active = activeId ? all.find((p) => p.id === activeId) : undefined;
  const interactive = Boolean(onActive || onPick);

  /** The dot under the pointer. On the whole city a click means the district. */
  function dotAt(e: React.PointerEvent | React.MouseEvent) {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix || !interactive || (districts && !close)) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    return nearest(all, p.x, p.y, 22 * k);
  }

  // A few places must be seen as well as a crowd.
  const dot = (close ? 11 * k : 6.5 * Math.max(k, 0.7)) * (points.length < 60 ? 1.8 : 1);

  return (
    <svg
      ref={svgRef}
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      role={districts ? "group" : "img"}
      aria-label={label}
      data-testid={testId}
      className={`block select-none ${onPick && active ? "cursor-pointer" : ""} ${className}`}
      onPointerMove={interactive ? (e) => e.pointerType === "mouse" && onActive?.(dotAt(e)?.id ?? null) : undefined}
      onPointerLeave={interactive ? () => onActive?.(null) : undefined}
      onClickCapture={
        onPick
          ? (e) => {
              const hit = dotAt(e);
              if (!hit) return;
              e.stopPropagation();
              onPick(hit.id);
            }
          : undefined
      }
    >
      {DISTRICTS.map((d) => (
        <path
          key={d.id}
          d={d.d}
          className={`stroke-plan-line ${districts?.selected === d.id ? "fill-secondary" : "fill-plan-land"}`}
          strokeWidth={2 * k}
        />
      ))}
      <path d={RIVERS} className="pointer-events-none fill-plan-water" />
      {quietDots && (
        <path
          d={quietDots}
          className="pointer-events-none fill-none stroke-muted-foreground"
          strokeWidth={dot * 0.8}
          strokeLinecap="round"
          opacity={0.7}
        />
      )}
      <path d={dots} className="pointer-events-none fill-none stroke-signal" strokeWidth={dot} strokeLinecap="round" />

      {districts &&
        DISTRICTS.map((d) => {
          const [dx, dy] = LABEL_SHIFT[d.id] ?? [0, 0];
          const selected = districts.selected === d.id;
          const count = districts.counts?.get(d.id);
          return (
            <g
              key={d.id}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={districts.label(d.id)}
              onClick={() => districts.onToggle(d.id)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                districts.onToggle(d.id);
              }}
              className="group cursor-pointer outline-none"
            >
              <path
                d={d.d}
                className={`fill-transparent transition-colors group-focus-visible:stroke-primary ${
                  selected
                    ? "stroke-primary"
                    : "stroke-transparent group-hover:fill-signal/20 group-hover:stroke-primary"
                }`}
                strokeWidth={5 * k}
              />
              {!selected && (
                <text
                  x={d.cx + dx}
                  y={d.cy + dy}
                  textAnchor="middle"
                  className="fill-foreground stroke-plan-land font-display font-extrabold"
                  strokeWidth={9 * k}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  fontSize={50 * k}
                >
                  {d.id}
                  {count !== undefined && (
                    <tspan x={d.cx + dx} dy={30 * k} fontSize={30 * k} className="font-sans font-semibold">
                      {count}
                    </tspan>
                  )}
                </text>
              )}
            </g>
          );
        })}

      {districts && (districts.counts?.get(NEIGHBOUR.id) ?? 0) > 0 && (
        <g
          role="button"
          tabIndex={0}
          aria-pressed={districts.selected === NEIGHBOUR.id}
          aria-label={districts.label(NEIGHBOUR.id)}
          onClick={() => districts.onToggle(NEIGHBOUR.id)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            districts.onToggle(NEIGHBOUR.id);
          }}
          className={`group cursor-pointer outline-none ${districts.selected === NEIGHBOUR.id ? "hidden" : ""}`}
        >
          <NeighbourName k={k} count={districts.counts?.get(NEIGHBOUR.id)} />
        </g>
      )}

      {overlay?.(box)}

      <g className="pointer-events-none">
        {route && marks.length > 1 && (
          <path
            d={`M${marks.map((p) => `${p.x} ${p.y}`).join("L")}`}
            className="fill-none stroke-signal"
            strokeWidth={5 * k}
            strokeLinejoin="round"
          />
        )}
        {marks.map((p) => (
          <g key={p.id}>
            <circle cx={p.x} cy={p.y} r={19 * k} className="fill-signal stroke-background" strokeWidth={4 * k} />
            <text
              x={p.x}
              y={p.y + 9.5 * k}
              textAnchor="middle"
              fontSize={27 * k}
              className="fill-signal-foreground font-bold"
            >
              {p.rank}
            </text>
          </g>
        ))}
        {active && <ActiveName point={active} box={box} k={k} numbered={marks.some((m) => m.id === active.id)} />}
      </g>
    </svg>
  );
}

/** Villeurbanne, east of Lyon: a name to click, for want of a drawn limit. */
export function NeighbourName({ k = 1, count }: { readonly k?: number; readonly count?: number }) {
  const { cx, cy, w, h, name } = NEIGHBOUR;
  return (
    <>
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        className="fill-transparent stroke-transparent group-hover:stroke-primary group-focus-visible:stroke-primary"
        strokeWidth={5 * k}
      />
      <text
        x={cx}
        y={cy}
        textAnchor="middle"
        className="fill-foreground stroke-background font-display font-extrabold"
        strokeWidth={9 * k}
        strokeLinejoin="round"
        paintOrder="stroke"
        fontSize={42 * k}
      >
        {name}
        {count !== undefined && (
          <tspan x={cx} dy={30 * k} fontSize={30 * k} className="font-sans font-semibold">
            {count}
          </tspan>
        )}
      </text>
    </>
  );
}

/** The dot looked at, and its name beside it. */
function ActiveName({
  point,
  box,
  k,
  numbered,
}: {
  readonly point: { readonly nom: string; readonly x: number; readonly y: number };
  readonly box: PlanBox;
  readonly k: number;
  readonly numbered: boolean;
}) {
  const right = point.x < box.x + box.w * 0.55;
  return (
    <>
      <circle
        cx={point.x}
        cy={point.y}
        r={(numbered ? 25 : 15) * k}
        className={`stroke-primary ${numbered ? "fill-none" : "fill-signal"}`}
        strokeWidth={5 * k}
      />
      <text
        x={point.x + (right ? 1 : -1) * 32 * k}
        y={point.y + 13 * k}
        textAnchor={right ? "start" : "end"}
        fontSize={44 * k}
        strokeWidth={12 * k}
        strokeLinejoin="round"
        paintOrder="stroke"
        className="fill-foreground stroke-background font-display font-extrabold"
      >
        {point.nom}
      </text>
    </>
  );
}
