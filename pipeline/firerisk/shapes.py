"""Simplify Census ZIP areas so the app can draw them without a map service."""
import math

import shapefile
import shapely
from shapely.geometry import mapping, shape

TOLERANCE = 0.0025  # degrees, about 250 m
SQUEEZE = math.cos(math.radians(37.5))  # makes a degree of longitude as long as a degree of latitude


def _round(coords):
    """Round to three decimals (about 100 m) and drop points that land on the one before."""
    if not isinstance(coords[0][0], (int, float)):
        return [c for c in map(_round, coords) if c]
    ring = []
    for x, y in coords:
        point = [round(x / SQUEEZE, 3), round(y, 3)]
        if not ring or ring[-1] != point:
            ring.append(point)
    return ring if len(ring) >= 4 else None


def simplified(zip_path, zips):
    reader = shapefile.Reader(str(zip_path))
    found = {}
    for rec in reader.iterShapeRecords():
        z = rec.record["ZCTA5CE20"]
        if z in zips:
            found[z] = shapely.transform(shape(rec.shape.__geo_interface__), lambda a: a * [SQUEEZE, 1])
    keys = sorted(found)
    # Coverage simplify keeps shared borders shared, so neighbors don't separate or overlap.
    geoms = shapely.coverage_simplify([found[k] for k in keys], TOLERANCE)
    features = []
    for k, g in zip(keys, geoms):
        g = g if not g.is_empty else found[k]
        geo = mapping(g)
        coords = _round(geo["coordinates"])
        if not coords or not coords[0]:  # smaller than the rounding step, so keep a small square
            x, y = g.centroid.x / SQUEEZE, g.centroid.y
            geo = {"type": "Polygon"}
            coords = [[[round(x + dx, 3), round(y + dy, 3)] for dx, dy in
                       [(-.001, -.001), (.001, -.001), (.001, .001), (-.001, .001), (-.001, -.001)]]]
        features.append({"type": "Feature", "properties": {"zip": k},
                         "geometry": {"type": geo["type"], "coordinates": coords}})
    return {"type": "FeatureCollection", "features": features}
