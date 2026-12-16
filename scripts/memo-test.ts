// Draft memos for 20 ZIP codes, check each one against the data, and write the results to evidence/.
//   npm run memo:test            tests the template
//   npm run memo:test -- --ai    tests the AI version, and needs ANTHROPIC_API_KEY in .env
import { readFileSync, writeFileSync } from "node:fs";
import { DEFAULT_MODEL, memoWriter } from "../server/claude";
import { draftMemo } from "../server/memo";
import type { ScoresFile } from "../shared/types";
import { checkMemo } from "./memo-check";

/** Every band, the largest losses, no losses, no policies, no insurer score, no county, and no FEMA score. */
export const TEST_ZIPS = [
  "90001", "94065", "90071", "90079", "90027", "94591", "95993", "95969", "90049", "96150",
  "90265", "95640", "96161", "90290", "95735", "96126", "95352", "90203", "95724", "92878",
];

const ai = process.argv.includes("--ai");
try { process.loadEnvFile(".env"); } catch { /* A .env file is optional. */ }
const generate = ai ? memoWriter(process.env) : null;
if (ai && !generate) {
  console.error("The AI test needs ANTHROPIC_API_KEY in the .env file. Nothing was tested.");
  process.exit(1);
}

const { zips, meta } = JSON.parse(readFileSync("data/scores_v2.json", "utf8")) as ScoresFile;
const body: string[] = [];
let passed = 0;
let drafted = 0;
for (const zip of TEST_ZIPS) {
  const row = zips.find((z) => z.zip === zip)!;
  const memo = await draftMemo(row, generate);
  const problems = checkMemo(memo, row);
  if (problems.length === 0) passed++;
  if (memo.source === "ai") drafted++;
  body.push("", `${zip} | band ${row.band ?? "none"} | ${row.action} | ${memo.source} | ${problems.length ? `FAIL: ${problems.join("; ")}` : "PASS"}`, memo.text.replace("\n\n", "\n"));
}
const head = [
  `Memo test, ${ai ? `AI version (${process.env.MEMO_MODEL?.trim() || DEFAULT_MODEL})` : "standard template"}`,
  `Run on ${new Date().toISOString().slice(0, 10)} against scores version ${meta.version}`,
  `Memos that passed every check: ${passed} of ${TEST_ZIPS.length}`,
  ...(ai ? [`Memos written by AI: ${drafted} of ${TEST_ZIPS.length}. The rest fell back to the template.`] : ["The AI version needs a key and is tested separately."]),
  "Checks: every number matches the data, the action matches the band, and no memo suggests a price, a coverage decision, or a claim about one house.",
];
const file = `evidence/RESULTS_15_memo_${ai ? "ai" : "template"}.txt`;
writeFileSync(file, [...head, ...body].join("\n") + "\n");
console.log(`${head.slice(0, 4).join("\n")}\nWrote ${file}`);
if (passed < TEST_ZIPS.length) process.exitCode = 1;
