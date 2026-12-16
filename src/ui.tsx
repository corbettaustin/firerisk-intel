import { rankPercent } from "../shared/portfolio";
import type { Action, Band } from "../shared/types";

const DARK_TEXT: Band[] = [1, 2];

/** The band number always appears beside its color. */
export function BandTag({ band, large }: { band: Band | null; large?: boolean }) {
  if (band === null) return <span className={large ? "band none large" : "band none"}>No band</span>;
  return (
    <span className={large ? "band large" : "band"} style={{ background: `var(--band-${band})`, color: DARK_TEXT.includes(band) ? "var(--ink)" : "#fff" }}>
      {large ? `Band ${band} of 5` : <><span className="sr">Band </span>{band}</>}
    </span>
  );
}

const ACTION_CLASS: Record<Action, string> = {
  Refer: "refer", Check: "check", Standard: "standard", "Can't score, refer": "cant",
};

export function ActionTag({ action }: { action: Action }) {
  return <span className={`action ${ACTION_CLASS[action]}`}>{action}</span>;
}

const SHARES = [25, 25, 25, 15, 10];

/** Shows where a ZIP ranks among all scored ZIPs, and the range of bands inside it. */
export function BandRuler({ percentile, low, high, band }: { percentile: number; low: Band; high: Band; band: Band }) {
  const start = SHARES.slice(0, low - 1).reduce((a, b) => a + b, 0);
  const end = SHARES.slice(0, high).reduce((a, b) => a + b, 0);
  const at = percentile * 100;
  const pct = rankPercent(percentile);
  return (
    <div className="ruler" role="img" aria-label={`${percentile > 0 ? `Ranks higher than ${pct}% of scored ZIP codes` : "Tied for the lowest rank among scored ZIP codes"}, in band ${band}. Most of its building value sits in ${low === high ? `band ${low}` : `bands ${low} to ${high}`}.`}>
      <div className="ruler-mark" style={{ left: `${at}%` }}><span>{percentile > 0 ? `${pct}%` : "Lowest"}</span></div>
      <div className="ruler-bar">
        {SHARES.map((s, i) => (
          <div key={i} style={{ flexGrow: s, background: `var(--band-${i + 1})`, color: i < 2 ? "var(--ink)" : "#fff" }}>{i + 1}</div>
        ))}
      </div>
      <div className="ruler-span" style={{ left: `${start}%`, width: `${end - start}%` }} />
    </div>
  );
}
