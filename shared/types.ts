import type { MultiPolygon, Polygon } from "geojson";

export type Action = "Refer" | "Check" | "Standard" | "Can't score, refer";
export type Band = 1 | 2 | 3 | 4 | 5;
export type Year = "2018" | "2019" | "2020" | "2021" | "2022" | "2023";
export type ByYear = Record<Year, number>;

/** One row of data/scores_v2.json. */
export interface ZipRow {
  zip: string;
  county: string | null;
  status: "scored" | "cant_score";
  /** FEMA expected yearly wildfire building loss per $1,000 of building value. */
  rate: number | null;
  /** Share of scored ZIP codes with a strictly lower rate, from 0 to 1. Zero means tied for the lowest. */
  percentile: number | null;
  band: Band | null;
  bandLow: Band | null;
  bandHigh: Band | null;
  action: Action;
  insuredValue: ByYear;
  premium: ByYear;
  policies: ByYear;
  catLoss: ByYear;
  insurerFireScore: number | null;
  mainReason: string;
  reasons: string[];
}

export interface ScoresFile {
  meta: {
    name: string;
    version: string;
    scoredOn: string;
    counts: { insured: number; scored: number; cantScore: number };
    rateUnit: string;
    bandTopRates: number[];
    bandShares: string[];
    sources: Record<string, { name: string; date: string }>;
  };
  zips: ZipRow[];
}

export interface PortfolioRow {
  zip: string;
  insuredValue: number;
}

export interface SampleFile {
  label: string;
  seed: number;
  rows: PortfolioRow[];
}

export type Area = Polygon | MultiPolygon;

export interface ShapesFile {
  type: "FeatureCollection";
  features: { type: "Feature"; properties: { zip: string }; geometry: Area }[];
}

export interface Fire {
  id: string;
  /** Satellite pass as NASA stamps it: local date at 00:00 (overnight) or 12:00 (afternoon). */
  pass: string;
  areaSqKm: number;
  geometry: Area;
}

export interface FireResponse {
  state: "live" | "saved" | "unavailable";
  fetchedAt: string | null;
  /** Newest satellite pass in the result. */
  lastPass: string | null;
  /** Records left out because their outline, time, or size can't be read. */
  unreadable: number;
  fires: Fire[];
}

export interface MemoResponse {
  text: string;
  source: "ai" | "template";
  /** Why the template was used, if it was. */
  note: string | null;
  filled: { name: string; value: string }[];
}

export interface MetaResponse {
  sha256: string;
  hashMatches: boolean;
  aiMemo: boolean;
}

/** A number on the evidence page, with the results file and line it came from. */
export interface Fact {
  v: string;
  file: string;
  quote: string;
}
