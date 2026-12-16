import type { MemoResponse, ZipRow } from "../shared/types";

/**
 * Check a finished memo against one row of the scores file.
 * This file shares no code with server/memo.ts, so a mistake there can't hide here.
 */
export function checkMemo(memo: MemoResponse, z: ZipRow): string[] {
  const problems: string[] = [];
  const text = memo.text;

  const action = z.band === null ? "Can't score, refer" : z.band >= 4 ? "Refer" : z.band === 3 || z.bandHigh! >= 4 ? "Check" : "Standard";
  const stated = /Suggested action: ([^.]+)\./.exec(text)?.[1];
  if (stated !== action) problems.push(`action is "${stated}", but the band calls for "${action}"`);
  if (!text.includes(z.zip)) problems.push("the ZIP code is missing");
  // The first band named has to be the ZIP code's own. Later ones may describe its parts.
  const band = /\bband (\d)/.exec(text)?.[1];
  if (z.band !== null && Number(band) !== z.band) problems.push(`names band ${band} first, but the ZIP code is in band ${z.band}`);
  if (z.band === null && band) problems.push("a ZIP code without a score has a band");

  // Every number in the memo has to equal a number in the row, after rounding.
  const loss = Object.values(z.catLoss).reduce((a, b) => a + b, 0);
  const dollars = [z.insuredValue["2023"], z.premium["2023"], loss];
  const plain = [Number(z.zip), z.band, z.bandLow, z.bandHigh, Math.round(z.policies["2023"]), 2018, 2023].filter((n) => n !== null);
  const score = z.insurerFireScore;
  let rest = text;
  const take = (pattern: RegExp, ok: (m: RegExpExecArray) => boolean) => {
    for (const m of rest.matchAll(pattern)) if (!ok(m)) problems.push(`"${m[0]}" doesn't match the data`);
    rest = rest.replace(pattern, " ");
  };
  take(/−?\$([\d,.]*\d)(?: (billion|million))?/g, (m) => {
    const unit = m[2] === "billion" ? 1e9 : m[2] === "million" ? 1e6 : 1;
    const value = Number(m[1]!.replace(/,/g, "")) * unit * (m[0].startsWith("−") ? -1 : 1);
    const step = unit === 1 ? 0.5 : unit / 20;
    return dollars.some((d) => Math.abs(d - value) <= step * 1.0001);
  });
  take(/(\d+)%/g, (m) => z.percentile! > 0 && Math.trunc(Math.round(z.percentile! * 10_000) / 100) === Number(m[1]));
  take(/([\d.]+) out of 4/g, (m) => score !== null && Math.abs(score - Number(m[1])) <= 0.05001);
  take(/\d[\d,]*(?:\.\d+)?/g, (m) => plain.includes(Number(m[0].replace(/,/g, ""))));

  if (/\b(surcharge|discount|multiplier|deductible|(raise|increase|lower|reduce|adjust) the (premium|rate|price))/i.test(text)) problems.push("suggests a price");
  if (/\b(decline|deny|reject|approve|cancel|non-?renew)\b/i.test(text)) problems.push("makes a coverage decision");
  if (/\b(should|must|ought to|recommend|advise|warrants?)\b/i.test(text)) problems.push("gives advice");
  if (/\b(bind|insure|cover) /i.test(text)) problems.push("makes a coverage decision");
  if (/\b(residences?|safest|safer)\b/i.test(text)) problems.push("names a residence or calls something safe");
  const body = text.replace("It doesn't set a price or decide on any single home.", "");
  if (/\b(this|the|that) (house|home|property|building)\b/i.test(body)) problems.push("makes a claim about one house");
  if (/\b(is safe|low[- ]risk|no risk)\b/i.test(text)) problems.push("calls the area safe or low risk");
  return problems;
}
