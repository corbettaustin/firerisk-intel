import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { MAX_BYTES, parsePortfolio, type ParsedPortfolio, TOO_LARGE } from "../shared/csv";
import { type AssessedRow, summarize } from "../shared/portfolio";
import type { Action } from "../shared/types";
import { useData } from "./data";
import { countyName, percent, usd } from "./format";
import { ActionTag, BandTag } from "./ui";

const URGENCY: Record<Action, number> = { Refer: 3, "Can't score, refer": 2, Check: 1, Standard: 0 };
const FILTERS: { action: Action; label: string; meaning: string }[] = [
  { action: "Refer", label: "Refer", meaning: "Band 4 or 5" },
  { action: "Check", label: "Check", meaning: "Band 3, or parts in band 4 or 5" },
  { action: "Can't score, refer", label: "Can't score", meaning: "No data, so a person decides" },
  { action: "Standard", label: "Standard", meaning: "Normal review" },
];

type SortKey = "zip" | "county" | "insuredValue" | "band" | "action";
const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "zip", label: "ZIP code" }, { key: "county", label: "County" }, { key: "insuredValue", label: "Insured value" },
  { key: "band", label: "Band" }, { key: "action", label: "Action" },
];

const compare: Record<SortKey, (a: AssessedRow, b: AssessedRow) => number> = {
  zip: (a, b) => a.zip.localeCompare(b.zip),
  county: (a, b) => (a.county ?? "~").localeCompare(b.county ?? "~"),
  insuredValue: (a, b) => a.insuredValue - b.insuredValue,
  band: (a, b) => (a.band ?? 0) - (b.band ?? 0),
  action: (a, b) => URGENCY[a.action] - URGENCY[b.action] || (a.band ?? 0) - (b.band ?? 0),
};

const SHOWN = 8;

function Messages({ result }: { result: ParsedPortfolio }) {
  const list = (items: string[]) => (
    <>
      <ul>{items.slice(0, SHOWN).map((m) => <li key={m}>{m}</li>)}</ul>
      {items.length > SHOWN && (
        <details>
          <summary>Show {(items.length - SHOWN).toLocaleString("en-US")} more</summary>
          <ul>{items.slice(SHOWN).map((m) => <li key={m}>{m}</li>)}</ul>
        </details>
      )}
    </>
  );
  const { rows, errors, notes } = result;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.scrollIntoView({ block: "nearest" }), [result]);
  return (
    <div className="messages" role="alert" ref={box}>
      {errors.length > 0 && (
        <div className="problem">
          <p><strong>{rows.length === 0 ? "Nothing was loaded, so the table didn't change." : `${errors.length === 1 ? "1 row was" : `${errors.length.toLocaleString("en-US")} rows were`} left out. The other ${(rows.length + notes.length).toLocaleString("en-US")} loaded.`}</strong></p>
          {list(errors)}
        </div>
      )}
      {notes.length > 0 && <div><p><strong>Some rows were combined.</strong></p>{list(notes)}</div>}
    </div>
  );
}

function OwnPortfolio({ onDone }: { onDone: (clean: boolean) => void }) {
  const { portfolio } = useData();
  const [text, setText] = useState("");
  const [result, setResult] = useState<ParsedPortfolio | null>(null);
  const textId = useId();
  const fileId = useId();

  const check = (csv: string) => {
    const r = parsePortfolio(csv);
    setResult(r);
    if (r.rows.length > 0) {
      portfolio.setOwn(r.rows);
      onDone(r.errors.length + r.notes.length === 0);
    }
  };

  return (
    <section className="own" aria-label="Check your own ZIP codes">
      <p>Use a CSV file with the headings <code>zip</code> and <code>insured_value</code>. Your file and its amounts stay in this browser. The server sees a ZIP code only when you draft its memo, or when it is in a page address that you open or reload.</p>
      <div className="own-grid">
        <div>
          <label htmlFor={textId}>Paste rows</label>
          <textarea id={textId} rows={5} spellCheck={false} value={text} placeholder={"zip,insured_value\n95969,1200000\n90265,2500000"} onChange={(e) => setText(e.target.value)} />
          <button type="button" className="primary" onClick={() => check(text)}>Check these ZIP codes</button>
        </div>
        <div>
          <label htmlFor={fileId}>Or choose a CSV file</label>
          <input id={fileId} type="file" accept=".csv,text/csv,text/plain" onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            if (file.size > MAX_BYTES) return setResult({ rows: [], notes: [], errors: [TOO_LARGE] });
            check(await file.text());
          }} />
        </div>
      </div>
      {result && (result.errors.length > 0 || result.notes.length > 0) && <Messages result={result} />}
    </section>
  );
}

export function PortfolioPage() {
  const { portfolio } = useData();
  const { rows, isSample, sampleLabel, setOwn } = portfolio;
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Action | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; down: boolean }>({ key: "action", down: true });
  const heading = useRef<HTMLHeadingElement>(null);
  const s = useMemo(() => summarize(rows), [rows]);

  const shown = useMemo(() => {
    const list = filter ? rows.filter((r) => r.action === filter) : rows;
    return [...list].sort((a, b) => (sort.down ? -1 : 1) * compare[sort.key](a, b) || b.insuredValue - a.insuredValue);
  }, [rows, filter, sort]);
  const counts: Record<Action, number> = { Refer: s.refer, Check: s.check, "Can't score, refer": s.cantScore, Standard: s.total - s.look };
  const setKey = (key: SortKey) => setSort((o) => ({ key, down: o.key === key ? !o.down : key !== "zip" && key !== "county" }));

  return (
    <div className="page">
      <h1 ref={heading} tabIndex={-1}>{s.look} of {s.total.toLocaleString("en-US")} ZIP {s.total === 1 ? "code needs" : "codes need"} a closer look</h1>
      <p className="lede">
        They hold {percent(s.lookShare)} of the insured value. FireRisk Intel ranks California ZIP codes by expected wildfire loss,
        so an underwriter knows what to review first. It doesn't set prices. <Link href="/evidence">See how it was tested, and what failed</Link>.
      </p>

      <div className="filters" role="group" aria-label="Show ZIP codes by action">
        {FILTERS.map((f) => (
          <button key={f.action} type="button" aria-pressed={filter === f.action} onClick={() => setFilter(filter === f.action ? null : f.action)}>
            <span className="filter-count">{counts[f.action].toLocaleString("en-US")}</span>
            <span className="filter-label">{f.label}</span>
            <span className="filter-meaning">{f.meaning}</span>
          </button>
        ))}
      </div>

      <div className="bar">
        <p className="label">{isSample ? sampleLabel : `Your portfolio, ${s.total.toLocaleString("en-US")} ZIP ${s.total === 1 ? "code" : "codes"}`}</p>
        <div className="bar-actions">
          {!isSample && <button type="button" onClick={() => { setOwn(null); setFilter(null); }}>Use the sample again</button>}
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close" : "Check your own ZIP codes"}</button>
        </div>
      </div>
      {open && <OwnPortfolio onDone={(clean) => { setFilter(null); if (clean) setOpen(false); heading.current?.focus(); }} />}

      <div className="sort-small">
        <label htmlFor="sort">Sort by</label>
        <select id="sort" value={sort.key} onChange={(e) => setKey(e.target.value as SortKey)}>
          {COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </div>

      <table className="zips" role="table">
        <caption className="sr">ZIP codes in this portfolio, with band, action, and main reason</caption>
        <thead role="rowgroup">
          <tr role="row">
            {COLUMNS.map((c) => (
              <th key={c.key} role="columnheader" scope="col" className={c.key === "band" ? "band-cell" : c.key} aria-sort={sort.key === c.key ? (sort.down ? "descending" : "ascending") : undefined}>
                <button type="button" onClick={() => setKey(c.key)}>{c.label}<span aria-hidden="true">{sort.key === c.key ? (sort.down ? " ↓" : " ↑") : ""}</span></button>
              </th>
            ))}
            <th role="columnheader" scope="col" className="reason">Main reason</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {shown.map((r) => (
            <tr key={r.zip} role="row">
              <td role="cell" className="zip"><Link href={`/zip/${r.zip}`}>{r.zip}</Link></td>
              <td role="cell" className="county">{r.county ?? countyName(null)}</td>
              <td role="cell" className="insuredValue">{usd(r.insuredValue)}</td>
              <td role="cell" className="band-cell"><BandTag band={r.band} /></td>
              <td role="cell" className="action-cell"><ActionTag action={r.action} /></td>
              <td role="cell" className="reason">{r.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length === 0 && <p className="quiet">No ZIP codes have this action.</p>}
      <p className="quiet">Band 1 is the lowest expected wildfire loss in California, and band 5 is the top 10%. Select a ZIP code to see the reasons behind its band.</p>
    </div>
  );
}
