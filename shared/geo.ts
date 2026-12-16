import type { Position } from "geojson";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import states from "us-atlas/states-10m.json";
import type { Area, ShapesFile } from "./types";

type Point = [number, number];
const KM_PER_DEGREE = 111.195;

const polygons = (a: Area): Position[][][] => (a.type === "Polygon" ? [a.coordinates] : a.coordinates);
const rings = (a: Area): Position[][] => polygons(a).flat();

const topology = states as unknown as Topology<{ states: GeometryCollection<{ name: string }> }>;
/** State outline from the Census Bureau, through the us-atlas package. */
export const california = feature(topology, topology.objects.states)
  .features.find((f) => f.properties.name === "California")!.geometry as Area;

function inRing([x, y]: Point, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as Point;
    const [xj, yj] = ring[j] as Point;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function contains(area: Area, p: Point): boolean {
  return polygons(area).some((poly) => inRing(p, poly[0]!) && !poly.slice(1).some((hole) => inRing(p, hole)));
}

export const inCalifornia = (p: Point) => contains(california, p);

export interface Box { west: number; south: number; east: number; north: number }

export function bounds(area: Area): Box {
  const b = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
  for (const ring of rings(area)) {
    for (const [x, y] of ring as Point[]) {
      b.west = Math.min(b.west, x);
      b.east = Math.max(b.east, x);
      b.south = Math.min(b.south, y);
      b.north = Math.max(b.north, y);
    }
  }
  return b;
}

/** Center of the largest part, by area. */
export function centroid(area: Area): Point {
  let best = -1;
  let out: Point = [0, 0];
  for (const poly of polygons(area)) {
    const ring = poly[0] as Point[];
    const [ox, oy] = ring[0]!;
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const x0 = ring[i]![0] - ox, y0 = ring[i]![1] - oy, x1 = ring[i + 1]![0] - ox, y1 = ring[i + 1]![1] - oy;
      const k = x0 * y1 - x1 * y0;
      a += k;
      cx += (x0 + x1) * k;
      cy += (y0 + y1) * k;
    }
    if (Math.abs(a) > best) {
      best = Math.abs(a);
      out = a === 0 ? [ox, oy] : [ox + cx / (3 * a), oy + cy / (3 * a)];
    }
  }
  return out;
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function pointToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** Shortest distance between two areas in km, edge to edge. Zero if they touch or overlap. */
export function distanceKm(a: Area, b: Area): number {
  const first = (x: Area) => rings(x).map((r) => r[0] as Point);
  if (first(a).some((p) => contains(b, p)) || first(b).some((p) => contains(a, p))) return 0;
  const boxA = bounds(a), boxB = bounds(b);
  const squeeze = Math.cos((((boxA.south + boxA.north + boxB.south + boxB.north) / 4) * Math.PI) / 180);
  const flat = (x: Area) => rings(x).map((r) => (r as Point[]).map(([lon, lat]): Point => [lon * squeeze * KM_PER_DEGREE, lat * KM_PER_DEGREE]));
  let best = Infinity;
  const ringsB = flat(b);
  for (const ra of flat(a)) {
    for (const rb of ringsB) {
      for (let i = 1; i < ra.length; i++) {
        for (let j = 1; j < rb.length; j++) {
          const a0 = ra[i - 1]!, a1 = ra[i]!, b0 = rb[j - 1]!, b1 = rb[j]!;
          if (segmentsCross(a0, a1, b0, b1)) return 0;
          best = Math.min(best, pointToSegment(a0, b0, b1), pointToSegment(b0, a0, a1));
        }
      }
    }
  }
  return best;
}

/** Smallest possible distance between two boxes in km. Cheap, so it screens pairs before distanceKm. */
export function boxGapKm(a: Box, b: Box): number {
  const lat = Math.max(0, a.south - b.north, b.south - a.north);
  const lon = Math.max(0, a.west - b.east, b.west - a.east) * Math.cos((Math.max(a.north, b.north) * Math.PI) / 180);
  return Math.hypot(lat, lon) * KM_PER_DEGREE;
}

export function nearestZip(area: Area, zips: ShapesFile["features"]): { zip: string; km: number } | null {
  const box = bounds(area);
  const ranked = zips.map((z) => ({ z, gap: boxGapKm(box, bounds(z.geometry)) })).sort((x, y) => x.gap - y.gap);
  let best: { zip: string; km: number } | null = null;
  for (const { z, gap } of ranked) {
    if (best && gap >= best.km) break;
    const km = distanceKm(area, z.geometry);
    if (!best || km < best.km) best = { zip: z.properties.zip, km };
    if (km === 0) break;
  }
  return best;
}
