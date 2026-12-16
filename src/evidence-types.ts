import type { Fact } from "../shared/types";

type Facts<K extends string> = Record<K, Fact>;
export type Rates = Fact[];
export type RankRow = { name: string } & Facts<"gini" | "low" | "high">;
export type GainRow = { name: string } & Facts<"gini" | "gain" | "gainLow" | "gainHigh">;

/** data/evidence.json, written by pipeline/firerisk/evidence.py. */
export interface Evidence {
  counts: Facts<"insured" | "scored" | "cantScore">;
  cantScoreValue: Fact;
  totals: Facts<"equal" | "compared">;
  ranking: { period: string; rows: RankRow[] }[];
  bands: { period: string; rates: Rates }[];
  leaveOneOut: Facts<"broken" | "tested" | "zipA" | "zipB"> & { rows: { zip: string; rates: Rates }[] };
  paradise: Facts<"band" | "share">;
  share2018: Fact;
  actions: ({ action: string } & Facts<"zips" | "zipShare" | "valueShare" | "lossShare">)[];
  closerLook: Facts<"zipShare" | "valueShare" | "lossShare">;
  replay: Facts<"passEarly" | "passFalse" | "early" | "ever" | "noHomes" | "warned" | "possibly" | "early4h" | "inFirst" | "campInFirst" | "warnedNoCamp" | "possiblyNoCamp" | "homes" | "fires">;
  house: Facts<"all" | "completeLow" | "completeHigh" | "heldOutAll" | "heldOutComplete" | "destroyedUnknown" | "survivedUnknown">;
  satellite: { period: string; rows: GainRow[] }[];
  memo: Facts<"passed" | "tested">;
  v1: Facts<"raw" | "shown" | "doubled" | "years" | "over"> & { rows: ({ year: string } & Facts<"raw" | "shown" | "ratio">)[] };
}

export const num = (f: Fact) => Number(f.v.replace(/[,%$+]/g, ""));
