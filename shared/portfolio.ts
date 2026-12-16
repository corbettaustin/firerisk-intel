import type { Action, Band, PortfolioRow, ZipRow } from "./types";

export const UNKNOWN_ZIP = "Not in the state's file of insured California ZIP codes";

/** Whole percent of scored ZIP codes with a lower rate, rounded down. The share has four decimals. */
export const rankPercent = (share: number) => Math.floor(Math.round(share * 10_000) / 100);

export interface AssessedRow {
  zip: string;
  county: string | null;
  insuredValue: number;
  band: Band | null;
  action: Action;
  reason: string;
}

/** Look up each ZIP code. The action always comes from the scores file, so no two pages can disagree. */
export function assess(rows: PortfolioRow[], byZip: Map<string, ZipRow>): AssessedRow[] {
  return rows.map(({ zip, insuredValue }) => {
    const z = byZip.get(zip);
    if (!z) return { zip, insuredValue, county: null, band: null, action: "Can't score, refer", reason: UNKNOWN_ZIP };
    return { zip, insuredValue, county: z.county, band: z.band, action: z.action, reason: z.mainReason };
  });
}

export interface Summary {
  total: number;
  refer: number;
  check: number;
  cantScore: number;
  /** Every ZIP code that isn't Standard. */
  look: number;
  /** Share of insured value in those ZIP codes. */
  lookShare: number;
}

export function summarize(rows: AssessedRow[]): Summary {
  const count = (a: Action) => rows.filter((r) => r.action === a).length;
  const sum = (list: AssessedRow[]) => list.reduce((t, r) => t + r.insuredValue, 0);
  const flagged = rows.filter((r) => r.action !== "Standard");
  return {
    total: rows.length, refer: count("Refer"), check: count("Check"), cantScore: count("Can't score, refer"),
    look: flagged.length, lookShare: rows.length ? sum(flagged) / sum(rows) : 0,
  };
}
