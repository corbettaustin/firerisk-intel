import { readFileSync } from "node:fs";
import type { SampleFile, ScoresFile, ShapesFile } from "../shared/types";

const read = <T>(name: string) => JSON.parse(readFileSync(`data/${name}`, "utf8")) as T;
export const scores = read<ScoresFile>("scores_v2.json");
export const sample = read<SampleFile>("sample_portfolio.json");
export const shapes = read<ShapesFile>("zip_shapes.json");
export const byZip = new Map(scores.zips.map((z) => [z.zip, z]));
export const zip = (code: string) => {
  const row = byZip.get(code);
  if (!row) throw new Error(`${code} is not in the scores file`);
  return row;
};
