import { scaleLinear } from "d3-scale";
import { useState } from "react";
import { type Evidence, num, type RankRow } from "./evidence-types";
import { useWidth } from "./useWidth";

/** Ranking quality with its 90% range, one row per score. */
export function RankingChart({ rows, period }: { rows: RankRow[]; period: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const narrow = width < 520;
  const left = narrow ? 8 : 280, rowH = narrow ? 46 : 34, top = 8;
  const height = top + rows.length * rowH + 26;
  const x = scaleLinear().domain([-0.7, 1]).range([left, width - 12]);
  const [on, setOn] = useState<number | null>(null);
  return (
    <div className="chart" ref={ref}>
      <svg width={width} height={height} role="group" aria-label={`Ranking quality on losses from ${period}. The table that follows has every value.`}>
        {[-0.5, 0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={top} y2={height - 24} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} />
            <text x={x(t)} y={height - 8} textAnchor={t === 1 ? "end" : "middle"}>{t === 0 ? "0, random" : t === 1 ? "1, perfect" : t}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const y = top + i * rowH + (narrow ? 32 : rowH / 2);
          const color = r.name.includes("used in v2") ? "var(--accent)" : "var(--muted)";
          return (
            <g key={r.name} tabIndex={0} role="img" aria-label={`${r.name}: ${r.gini.v}, range ${r.low.v} to ${r.high.v}`}
              onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}>
              <rect x={0} y={top + i * rowH} width={width} height={rowH} fill={on === i ? "var(--wash)" : "transparent"} />
              <text x={narrow ? left : 0} y={narrow ? y - 14 : y} dy={narrow ? 0 : "0.32em"} className="ink">{r.name}</text>
              <line x1={x(num(r.low))} x2={x(num(r.high))} y1={y} y2={y} stroke={color} strokeWidth={2} strokeLinecap="round" />
              <circle cx={x(num(r.gini))} cy={y} r={5} fill={color} stroke="#fff" strokeWidth={2} />
              {on === i && <text x={x(num(r.gini))} y={y - 9} textAnchor="middle" className="ink strong">{r.gini.v}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** v1's yearly counts. The second color is the part that v1 counted again. */
export function DoubleCountChart({ rows }: { rows: Evidence["v1"]["rows"] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [on, setOn] = useState<number | null>(null);
  const H = 220, left = 44, top = 12, base = H - 24;
  const y = scaleLinear().domain([0, 100_000]).range([base, top]);
  const slot = (width - left) / rows.length;
  const bar = Math.min(24, slot - 6);
  const active = on === null ? null : rows[on]!;
  return (
    <div>
      <ul className="legend">
        <li><i style={{ background: "var(--premium)" }} />In the raw files</li>
        <li><i style={{ background: "var(--loss)" }} />Counted a second time in v1</li>
      </ul>
      <div className="chart" ref={ref}>
        <svg width={width} height={H} role="group" aria-label="Satellite detections by year, raw files against v1. The table that follows has every value.">
          {[0, 25_000, 50_000, 75_000, 100_000].map((t) => (
            <g key={t}>
              <line x1={left} x2={width} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} />
              <text x={left - 6} y={y(t)} dy="0.32em" textAnchor="end">{t === 0 ? "0" : `${t / 1000}K`}</text>
            </g>
          ))}
          {rows.map((r, i) => {
            const x = left + slot * i + (slot - bar) / 2;
            const raw = num(r.raw), extra = num(r.shown) - raw;
            return (
              <g key={r.year} opacity={on === null || on === i ? 1 : 0.45}>
                <rect x={x} width={bar} y={y(raw)} height={base - y(raw)} fill="var(--premium)" rx={extra ? 0 : 3} />
                {extra > 0 && <rect x={x} width={bar} y={y(raw + extra)} height={Math.max(0, y(raw) - y(raw + extra) - 2)} fill="var(--loss)" rx={3} />}
                <text x={left + slot * (i + 0.5)} y={H - 6} textAnchor="middle">{slot < 34 ? `’${r.year.slice(2)}` : r.year}</text>
                <rect x={left + slot * i} y={0} width={slot} height={H} fill="transparent" tabIndex={0} role="img" aria-label={`${r.year}: raw files ${r.raw.v}, v1 ${r.shown.v}`}
                  onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} />
              </g>
            );
          })}
        </svg>
        {active && (
          <div className="tip" style={{ left: Math.min(Math.max(left + slot * (on! + 0.5), 90), width - 90) }}>
            <span>{active.year}</span>
            <p><i style={{ background: "var(--premium)" }} /><strong>{active.raw.v}</strong> in raw files</p>
            <p><i style={{ background: "var(--loss)" }} /><strong>{active.shown.v}</strong> shown in v1</p>
          </div>
        )}
      </div>
    </div>
  );
}
