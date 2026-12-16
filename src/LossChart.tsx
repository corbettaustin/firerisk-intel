import { scaleLinear } from "d3-scale";
import { useState } from "react";
import type { Year, ZipRow } from "../shared/types";
import { usd, usdShort } from "./format";
import { useWidth } from "./useWidth";

const YEARS: Year[] = ["2018", "2019", "2020", "2021", "2022", "2023"];
const H = 200, TOP = 14, BOTTOM = 24, LEFT = 58;

/** A bar from the zero line to y. Its far end is rounded. A negative value hangs below the line. */
function column(x: number, y: number, w: number, zero: number): string {
  const h = zero - y;
  if (h === 0) return "";
  const r = Math.min(4, w / 2, Math.abs(h));
  if (h < 0) return `M${x},${zero}V${y - r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y - r}V${zero}Z`;
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function LossChart({ row }: { row: ZipRow }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const maxPremium = Math.max(...YEARS.map((y) => row.premium[y]));
  const maxLoss = Math.max(...YEARS.map((y) => row.catLoss[y]));
  const lowest = Math.min(0, ...YEARS.flatMap((y) => [row.premium[y], row.catLoss[y]]));
  const top = scaleLinear().domain([0, Math.max(maxPremium, maxLoss, 1)]).nice(4).domain()[1]!;
  const y = scaleLinear().domain([lowest, top]).range([H - BOTTOM, TOP]);
  const slot = (width - LEFT) / YEARS.length;
  const bar = Math.min(24, (slot - 14) / 2);
  const zero = y(0);
  const year = active === null ? null : YEARS[active]!;

  return (
    <div>
      <ul className="legend">
        <li><i style={{ background: "var(--loss)" }} />Catastrophe fire and smoke loss</li>
        <li><i style={{ background: "var(--premium)" }} />Premium, every peril</li>
      </ul>
      <div className="chart" ref={ref}>
        <svg width={width} height={H} role="group" aria-label="Loss and premium by year. The table that follows has every value.">
          {y.ticks(4).map((t) => (
            <g key={t}>
              <line x1={LEFT} x2={width} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} />
              <text x={LEFT - 8} y={y(t)} dy="0.32em" textAnchor="end">{usdShort(t)}</text>
            </g>
          ))}
          {YEARS.map((k, i) => {
            const x = LEFT + slot * i;
            const left = x + slot / 2 - bar - 1;
            return (
              <g key={k} opacity={active === null || active === i ? 1 : 0.45}>
                <path d={column(left, y(row.catLoss[k]), bar, zero)} fill="var(--loss)" />
                <path d={column(left + bar + 2, y(row.premium[k]), bar, zero)} fill="var(--premium)" />
                <text x={x + slot / 2} y={H - 6} textAnchor="middle">{k}</text>
                <rect x={x} y={0} width={slot} height={H} fill="transparent" tabIndex={0} role="img"
                  aria-label={`${k}: loss ${usd(row.catLoss[k])}, premium ${usd(row.premium[k])}`}
                  onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} />
              </g>
            );
          })}
        </svg>
        {year && (
          <div className="tip" style={{ left: Math.min(Math.max(LEFT + slot * (active! + 0.5), 90), width - 90) }}>
            <span>{year}</span>
            <p><i style={{ background: "var(--loss)" }} /><strong>{usd(row.catLoss[year])}</strong> loss</p>
            <p><i style={{ background: "var(--premium)" }} /><strong>{usd(row.premium[year])}</strong> premium</p>
          </div>
        )}
      </div>
      {maxPremium > 0 && maxLoss / maxPremium > 50 && <p className="quiet">The premium bars are too short to see beside the largest loss. The table has the values.</p>}
      <div className="scroll" tabIndex={0} role="region" aria-label="Loss and premium table">
        <table className="data">
          <thead><tr><th scope="col">Year</th><th scope="col">Cat. loss</th><th scope="col">Premium</th><th scope="col">Insured value</th><th scope="col">Policies</th></tr></thead>
          <tbody>
            {YEARS.map((k) => (
              <tr key={k}>
                <th scope="row">{k}</th><td>{usd(row.catLoss[k])}</td><td>{usd(row.premium[k])}</td>
                <td>{usdShort(row.insuredValue[k])}</td><td>{row.policies[k].toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
