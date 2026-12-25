"use client";

import dynamic from "next/dynamic";
import { useEffect, useEffectEvent, useRef, useState, type ComponentProps } from "react";
import type { CityPlan } from "@/components/plan/CityPlan";

export type StreetPlanProps = Pick<
  ComponentProps<typeof CityPlan>,
  | "venues"
  | "others"
  | "stops"
  | "route"
  | "box"
  | "activeId"
  | "onActive"
  | "onPick"
  | "label"
  | "className"
  | "testId"
> & {
  /** Zoom from which `others` are drawn; always when left out. */
  readonly othersFrom?: number;
  /** Called once, when the map is about to be seen: time to load what only it needs. */
  readonly onNear?: () => void;
};

/** The map library is heavy: it comes after the page, and only once the map is about to be seen. */
const Canvas = dynamic(() => import("./StreetCanvas"), { ssr: false });
const NEAR = "300px";

/** Same use as `CityPlan`, on the real streets; the drawn plan takes over when they cannot be shown. */
export function StreetPlan(props: StreetPlanProps) {
  const place = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const onNear = useEffectEvent(() => {
    setNear(true);
    props.onNear?.();
  });
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => entry.isIntersecting && onNear(), { rootMargin: NEAR });
    if (place.current) seen.observe(place.current);
    return () => seen.disconnect();
  }, []);

  if (near) return <Canvas {...props} />;
  return (
    <div
      ref={place}
      role="group"
      aria-label={props.label}
      data-testid={props.testId ?? "city-plan"}
      className={`bg-secondary ${props.className ?? ""}`}
    />
  );
}
