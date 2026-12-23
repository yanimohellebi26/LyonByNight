/**
 * Builds app/src/lib/geo/lyon-plan.data.ts, the drawn map of Lyon used across the site.
 *
 *   node scripts/build-lyon-plan.mjs <districts.geojson> <rivers.json>
 *
 * districts.geojson: the nine municipal districts (Admin Express, Licence Ouverte)
 *   https://geo.api.gouv.fr/communes?codeDepartement=69&type=arrondissement-municipal&fields=nom,code,contour&format=geojson&geometry=contour
 * rivers.json: river areas from OpenStreetMap (ODbL), Overpass `out geom` for
 *   way|rel["natural"="water"]["water"="river"](45.70,4.76,45.81,4.91)
 */
import { readFileSync, writeFileSync } from "node:fs";

const [districtsFile, riversFile] = process.argv.slice(2);
if (!districtsFile || !riversFile) {
  console.error("usage: node scripts/build-lyon-plan.mjs <districts.geojson> <rivers.json>");
  process.exit(2);
}

// Keep in step with project() in app/src/lib/geo/lyon-plan.ts.
const WEST = 4.765;
const NORTH = 45.812;
const COS = Math.cos((45.757 * Math.PI) / 180);
const SCALE = 9884; // units per degree of latitude: 1 unit is about 11 m
const project = ([lng, lat]) => [(lng - WEST) * COS * SCALE, (NORTH - lat) * SCALE];

const HEIGHT = 1060;
const WIDTH = 960;

function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [ax, ay] = points[0];
  const [bx, by] = points[points.length - 1];
  const length = Math.hypot(bx - ax, by - ay);
  let max = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const d = length === 0
      ? Math.hypot(px - ax, py - ay)
      : Math.abs((by - ay) * px - (bx - ax) * py + bx * ay - by * ax) / length;
    if (d > max) { max = d; index = i; }
  }
  if (max <= tolerance) return [points[0], points[points.length - 1]];
  return [
    ...simplify(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplify(points.slice(index), tolerance),
  ];
}

const area = (r) => r.reduce((s, [x, y], i) => {
  const [nx, ny] = r[(i + 1) % r.length];
  return s + x * ny - nx * y;
}, 0) / 2;

function toPath(rings, tolerance) {
  return rings
    .map((r) => simplify(r, tolerance))
    .filter((r) => r.length > 3 && Math.abs(area(r)) > 12)
    .map((r) => "M" + r.slice(0, -1).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") + "Z")
    .join("");
}

function centroid(ring) {
  let x = 0, y = 0;
  const a = area(ring);
  ring.forEach(([px, py], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length];
    const f = px * ny - nx * py;
    x += (px + nx) * f;
    y += (py + ny) * f;
  });
  return [Math.round(x / (6 * a)), Math.round(y / (6 * a))];
}

const NAMES = ["1er", "2e", "3e", "4e", "5e", "6e", "7e", "8e", "9e"];
const districts = JSON.parse(readFileSync(districtsFile, "utf-8")).features
  .map((f) => {
    const polygons = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    const rings = polygons.flat().map((r) => r.map(project));
    const main = [...rings].sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];
    const [cx, cy] = centroid(main);
    return { id: NAMES[Number(f.properties.code) - 69381], d: toPath(rings, 0.9), cx, cy };
  })
  .filter((d) => d.id)
  .sort((a, b) => NAMES.indexOf(a.id) - NAMES.indexOf(b.id));

/** Joins the member ways of a relation into closed rings. */
function joinWays(ways) {
  const rest = ways.map((w) => [...w]);
  const rings = [];
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (rest.length) {
    let ring = rest.shift();
    for (let grew = true; grew && !same(ring[0], ring[ring.length - 1]); ) {
      grew = false;
      for (let i = 0; i < rest.length; i++) {
        const w = rest[i];
        const end = ring[ring.length - 1];
        const next = same(w[0], end) ? w : same(w[w.length - 1], end) ? [...w].reverse() : null;
        if (!next) continue;
        ring = ring.concat(next.slice(1));
        rest.splice(i, 1);
        grew = true;
        break;
      }
    }
    rings.push(ring);
  }
  return rings;
}

/** Keeps the part of a ring that lies inside the drawing (Sutherland-Hodgman). */
function clip(ring) {
  const margin = 20;
  const edges = [
    [0, -margin, 1], [0, WIDTH + margin, -1], [1, -margin, 1], [1, HEIGHT + margin, -1],
  ];
  return edges.reduce((points, [axis, limit, sign]) => {
    const inside = (p) => (p[axis] - limit) * sign >= 0;
    const out = [];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      if (inside(p)) out.push(p);
      if (inside(p) !== inside(q)) {
        const t = (limit - p[axis]) / (q[axis] - p[axis]);
        out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    });
    return out;
  }, ring);
}

const lngLat = (g) => g.map((p) => [p.lon, p.lat]);
const KEEP = /Rhône|Saône/;
const rings = JSON.parse(readFileSync(riversFile, "utf-8")).elements
  .filter((e) => KEEP.test(e.tags?.name ?? ""))
  .flatMap((e) => (e.type === "way"
    ? [lngLat(e.geometry)]
    : joinWays(e.members.filter((m) => m.geometry).map((m) => lngLat(m.geometry)))))
  .map((r) => clip(r.map(project)))
  .filter((r) => r.length > 3)
  .map((r) => [...r, r[0]]);
const rivers = toPath(rings, 0.8);

const out = `// Generated by scripts/build-lyon-plan.mjs. Do not edit.
// Districts: IGN Admin Express through geo.api.gouv.fr (Licence Ouverte 2.0).
// Rivers: © OpenStreetMap contributors (ODbL).

export const PLAN_WIDTH = ${WIDTH};
export const PLAN_HEIGHT = ${HEIGHT};

export interface PlanDistrict {
  readonly id: string;
  readonly d: string;
  readonly cx: number;
  readonly cy: number;
}

export const DISTRICTS: readonly PlanDistrict[] = ${JSON.stringify(districts, null, 2)};

export const RIVERS = ${JSON.stringify(rivers)};
`;
const target = new URL("../app/src/lib/geo/lyon-plan.data.ts", import.meta.url);
writeFileSync(target, out);

// The same paths as symbols, for the small plans that stand in for a missing photo.
writeFileSync(
  new URL("../app/public/images/plan-lyon.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}"><desc>Districts: IGN Admin Express (Licence Ouverte 2.0). Rivers: OpenStreetMap contributors (ODbL).</desc><g id="districts">${districts.map((d) => `<path d="${d.d}"/>`).join("")}</g><path id="rivers" fill-rule="evenodd" d="${rivers}"/></svg>\n`
);
console.log(`${districts.length} districts, rivers ${rivers.length} chars, file ${out.length} chars`);
