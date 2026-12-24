import Supercluster from "supercluster";
import { project } from "@/lib/geo/lyon-plan";
import type { PlanBox } from "@/lib/geo/plan-view";
import type { Coordonnees } from "@/types";
import type { LieuPoint } from "@/types/guide";

export type MapMark =
  | { readonly kind: "place"; readonly place: LieuPoint; readonly at: Coordonnees }
  | { readonly kind: "group"; readonly id: number; readonly count: number; readonly at: Coordonnees };

export type Bounds = [west: number, south: number, east: number, north: number];

const ALL: Bounds = [-180, -85, 180, 85];

/** Groups the places that would overlap on screen. */
export function clusterIndex(places: readonly LieuPoint[], radius = 58) {
  const index = new Supercluster<{ rank: number }>({ radius, maxZoom: 16 });
  index.load(
    places.map(({ coordonnees: { lat, lng } }, rank) => ({
      type: "Feature",
      properties: { rank },
      geometry: { type: "Point", coordinates: [lng, lat] },
    })),
  );
  return {
    marks: (zoom: number, bounds: Bounds = ALL): MapMark[] =>
      index.getClusters(bounds, Math.floor(zoom)).map(({ geometry, properties }) => {
        const at = { lat: geometry.coordinates[1], lng: geometry.coordinates[0] };
        return "cluster" in properties
          ? { kind: "group", id: properties.cluster_id, count: properties.point_count, at }
          : { kind: "place", place: places[properties.rank], at };
      }),
    /** Every place of a group. */
    members: (id: number): LieuPoint[] => index.getLeaves(id, Infinity).map((leaf) => places[leaf.properties.rank]),
    /** The zoom at which a group comes apart. */
    opensAt: (id: number): number => index.getClusterExpansionZoom(id),
  };
}

const PLAN_UNITS_PER_DEGREE = project({ lat: 45.76, lng: 4.9 }).x - project({ lat: 45.76, lng: 4.8 }).x;

/** The street map's zoom that shows the same stretch of city as a box of the plan, `width` pixels wide. */
export function zoomOfBox(box: PlanBox, width = 900): number {
  const degrees = (box.w / PLAN_UNITS_PER_DEGREE) * 0.1;
  return Math.log2(((360 / degrees) * width) / 512);
}

export interface Around extends Coordonnees {
  /** Km; no limit when null. */
  readonly radius: number | null;
}

const KM_PER_DEGREE = 111.32;

/** A circle of `radius` km, as GeoJSON wants it. */
export function circle({ lat, lng }: Coordonnees, radius: number): GeoJSON.Feature<GeoJSON.Polygon> {
  const ring = Array.from({ length: 65 }, (_, i) => {
    const angle = (i / 64) * 2 * Math.PI;
    return [
      lng + (radius / (KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180))) * Math.cos(angle),
      lat + (radius / KM_PER_DEGREE) * Math.sin(angle),
    ];
  });
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } };
}
