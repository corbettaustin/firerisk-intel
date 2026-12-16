import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { assess, type AssessedRow } from "../shared/portfolio";
import type { PortfolioRow, SampleFile, ScoresFile, ZipRow } from "../shared/types";

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return (await res.json()) as T;
}

type Load<T> = { state: "loading" } | { state: "failed" } | { state: "ready"; value: T };

export function useJson<T>(url: string): Load<T> {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });
  useEffect(() => {
    let live = true;
    getJson<T>(url).then((value) => live && setLoad({ state: "ready", value }), () => live && setLoad({ state: "failed" }));
    return () => void (live = false);
  }, [url]);
  return load;
}

interface Portfolio {
  rows: AssessedRow[];
  /** True until the visitor loads their own file. */
  isSample: boolean;
  sampleLabel: string;
  /** Null goes back to the sample. The rows stay in this browser tab. */
  setOwn: (rows: PortfolioRow[] | null) => void;
}

interface AppData {
  meta: ScoresFile["meta"];
  byZip: Map<string, ZipRow>;
  portfolio: Portfolio;
}

const Context = createContext<AppData | null>(null);

export function useData(): AppData {
  const value = useContext(Context);
  if (!value) throw new Error("useData needs DataProvider");
  return value;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const scores = useJson<ScoresFile>("/data/scores_v2.json");
  const sample = useJson<SampleFile>("/data/sample_portfolio.json");
  const [own, setOwn] = useState<PortfolioRow[] | null>(null);

  const value = useMemo<AppData | null>(() => {
    if (scores.state !== "ready" || sample.state !== "ready") return null;
    const byZip = new Map(scores.value.zips.map((z) => [z.zip, z]));
    return {
      meta: scores.value.meta, byZip,
      portfolio: { rows: assess(own ?? sample.value.rows, byZip), isSample: own === null, sampleLabel: sample.value.label, setOwn },
    };
  }, [scores, sample, own]);

  if (scores.state === "failed" || sample.state === "failed") {
    return <main className="page"><h1>The data didn't load</h1><p>Check your connection, then reload the page.</p></main>;
  }
  if (!value) return <main className="page" aria-busy="true"><p className="quiet">Loading 2,105 ZIP codes…</p></main>;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
