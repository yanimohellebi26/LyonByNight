"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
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
>;

/** The map library is heavy: it comes after the page, and only where there is a map. */
const Canvas = dynamic(() => import("./StreetCanvas"), { ssr: false });

/** Same use as `CityPlan`, on the real streets; the drawn plan takes over when they cannot be shown. */
export function StreetPlan(props: StreetPlanProps) {
  return <Canvas {...props} />;
}
