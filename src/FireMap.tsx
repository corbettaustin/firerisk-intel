import type { Position } from "geojson";
import { useMemo } from "react";
import { bounds, california, centroid, type Box } from "../shared/geo";
import type { Area, Band, Fire, ShapesFile } from "../shared/types";

const W = 560, H = 640, PAD = 12;
type Project = (p: Position) => [number, number];

const mercator = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;

function fit(box: Box): Project {
  const top = mercator(box.north), bottom = mercator(box.south);
  const k = Math.min((W - 2 * PAD) / (box.east - box.west), (H - 2 * PAD) / (top - bottom));
  const dx = (W - k * (box.east - box.west)) / 2, dy = (H - k * (top - bottom)) / 2;
  return ([lon, lat]) => [dx + k * (lon! - box.west), dy + k * (top - mercator(lat!))];
}

function path(area: Area, project: Project): string {
  const polys = area.type === "Polygon" ? [area.coordinates] : area.coordinates;
  return polys.flat().map((ring) => "M" + ring.map((p) => project(p).map((n) => n.toFixed(1)).join(",")).join("L") + "Z").join("");
}

/** A box around one fire, wide enough to show the ZIP codes near it. */
function around(area: Area): Box {
  const b = bounds(area);
  const lat = (b.north + b.south) / 2, lon = (b.east + b.west) / 2;
  const half = Math.max(0.28, (b.north - b.south) * 0.9, (b.east - b.west) * 0.75);
  return { south: lat - half, north: lat + half, west: lon - half * 1.1, east: lon + half * 1.1 };
}

const overlaps = (a: Box, b: Box) => a.west <= b.east && b.west <= a.east && a.south <= b.north && b.south <= a.north;

interface Props {
  shapes: ShapesFile["features"];
  /** False when there is no feed, so the map never says "0 fires" by mistake. */
  known: boolean;
  fires: Fire[];
  portfolio: Map<string, Band | null>;
  near: Set<string>;
  selected: Fire | null;
  onSelect: (id: string | null) => void;
}

export function FireMap({ shapes, known, fires, portfolio, near, selected, onSelect }: Props) {
  const view = useMemo(() => (selected ? around(selected.geometry) : bounds(california)), [selected]);
  const project = useMemo(() => fit(view), [view]);
  const visible = useMemo(() => shapes.filter((f) => overlaps(bounds(f.geometry), view)), [shapes, view]);
  const base = useMemo(() => visible.filter((f) => !portfolio.has(f.properties.zip)).map((f) => path(f.geometry, project)).join(""), [visible, portfolio, project]);
  const mine = visible.filter((f) => portfolio.has(f.properties.zip));

  return (
    <svg className="map" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={selected ? `Map around fire ${selected.id}` : known ? `Map of California with ${fires.length} tracked fires. The list beside it has the same information.` : "Map of California without fires, because the feed is unavailable."}>
      <path d={path(california, project)} fill="var(--land)" stroke="var(--axis)" />
      <path d={base} fill="var(--zip)" stroke="#fff" strokeWidth={selected ? 1 : 0.3} />
      {mine.map((f) => {
        const { zip } = f.properties;
        const band = portfolio.get(zip);
        return (
          <path key={zip} d={path(f.geometry, project)} fill={band ? `var(--band-${band})` : "var(--axis)"}
            stroke={near.has(zip) ? "var(--ink)" : "#fff"} strokeWidth={near.has(zip) ? 2 : 0.5}>
            <title>{`${zip}, ${band ? `band ${band}` : "no band"}${near.has(zip) ? ", within 10 km of a fire" : ""}`}</title>
          </path>
        );
      })}
      {selected && mine.map((f) => {
        const [x, y] = project(centroid(f.geometry));
        return <text key={f.properties.zip} x={x} y={y} className="map-label" textAnchor="middle">{f.properties.zip}</text>;
      })}
      {fires.map((f) => {
        const [x, y] = project(centroid(f.geometry));
        return (
          <g key={f.id} className="map-fire" onClick={() => onSelect(f.id === selected?.id ? null : f.id)}>
            <path d={path(f.geometry, project)} fill="var(--accent)" fillOpacity={0.35} stroke="var(--accent)" strokeWidth={1.5} />
            {!selected && <>
              <circle cx={x} cy={y} r={14} fill="transparent" />
              <circle cx={x} cy={y} r={5.5} fill="var(--accent)" stroke="#fff" strokeWidth={2} />
            </>}
            <title>{`Fire ${f.id}`}</title>
          </g>
        );
      })}
    </svg>
  );
}
