import { describe, expect, it } from "vitest";
import { centroid, distanceKm, inCalifornia, nearestZip } from "../shared/geo";
import type { Area } from "../shared/types";
import { shapes } from "./helpers";

const square = (lon: number, lat: number, size = 0.1): Area => ({
  type: "Polygon",
  coordinates: [[[lon, lat], [lon + size, lat], [lon + size, lat + size], [lon, lat + size], [lon, lat]]],
});

describe("distance between areas", () => {
  it("is zero when areas overlap, touch, or sit inside each other", () => {
    expect(distanceKm(square(-120, 38), square(-119.95, 38.05))).toBe(0);
    expect(distanceKm(square(-120, 38, 1), square(-119.5, 38.5, 0.01))).toBe(0);
    expect(distanceKm(square(-119.5, 38.5, 0.01), square(-120, 38, 1))).toBe(0);
  });

  it("is zero when two thin areas cross without containing each other's corners", () => {
    const tall: Area = { type: "Polygon", coordinates: [[[-120, 37], [-119.99, 37], [-119.99, 39], [-120, 39], [-120, 37]]] };
    const wide: Area = { type: "Polygon", coordinates: [[[-121, 38], [-119, 38], [-119, 38.01], [-121, 38.01], [-121, 38]]] };
    expect(distanceKm(tall, wide)).toBe(0);
  });

  it("measures the gap edge to edge", () => {
    // One degree of latitude is about 111.2 km, so a 0.1 degree gap is about 11.1 km.
    expect(distanceKm(square(-120, 38), square(-120, 38.2))).toBeCloseTo(11.12, 1);
    // At 38 degrees north, a degree of longitude is about 87.6 km.
    expect(distanceKm(square(-120, 38), square(-119.8, 38))).toBeCloseTo(8.76, 1);
  });

  it("handles several parts", () => {
    const two: Area = { type: "MultiPolygon", coordinates: [square(-124, 41).coordinates as never, square(-120, 38).coordinates as never] };
    expect(distanceKm(two, square(-120, 38.2))).toBeCloseTo(11.12, 1);
  });
});

describe("places", () => {
  it("knows which points are in California", () => {
    expect(inCalifornia([-121.6, 39.76])).toBe(true); // Paradise
    expect(inCalifornia([-119.81, 39.53])).toBe(false); // Reno
    expect(inCalifornia([-112.07, 33.45])).toBe(false); // Phoenix
    expect(inCalifornia([-116.6, 31.87])).toBe(false); // Ensenada
  });

  it("finds the nearest ZIP code", () => {
    expect(nearestZip(square(-121.61, 39.75, 0.01), shapes.features)).toEqual({ zip: "95969", km: 0 });
  });

  it("finds a center", () => {
    const [lon, lat] = centroid(square(-120, 38));
    expect(lon).toBeCloseTo(-119.95, 3);
    expect(lat).toBeCloseTo(38.05, 3);
  });
});
