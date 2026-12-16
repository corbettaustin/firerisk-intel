import type { PortfolioRow } from "./types";

export const MAX_ROWS = 5000;
export const MAX_BYTES = 2_000_000;
export const TOO_LARGE = "The file is larger than 2 MB.";
/** Far above any real ZIP code, and low enough that every total stays exact. */
const MAX_AMOUNT = 1e12;
const QUOTES = "the quotation marks don't match up.";

export interface ParsedPortfolio {
  rows: PortfolioRow[];
  /** Rows that were left out, each with its row number and the reason. */
  errors: string[];
  /** Rows that were kept but changed. */
  notes: string[];
}

/** Split one line into cells. Returns null if a quotation mark is stray or never closed. */
function splitLine(line: string, sep: string): string[] | null {
  const cells: string[] = [];
  let cell = "";
  let state: "open" | "quoted" | "closed" = "open";
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (state === "quoted") {
      if (c !== '"') cell += c;
      else if (line[i + 1] === '"') {
        cell += '"';
        i++;
      } else state = "closed";
    } else if (c === sep) {
      cells.push(cell.trim());
      cell = "";
      state = "open";
    } else if (c === '"') {
      if (state === "closed" || cell.trim() !== "") return null;
      cell = "";
      state = "quoted";
    } else if (state === "open") cell += c;
    else if (c.trim() !== "") return null;
  }
  if (state === "quoted") return null;
  cells.push(cell.trim());
  return cells;
}

const clip = (s: string) => (s.length > 24 ? `${s.slice(0, 24)}…` : s);

/** Read a portfolio CSV in the browser. Good rows are kept; each bad row gets a message that names it. */
export function parsePortfolio(text: string): ParsedPortfolio {
  const fail = (message: string): ParsedPortfolio => ({ rows: [], errors: [message], notes: [] });
  if (text.length > MAX_BYTES) return fail(TOO_LARGE);
  const lines = text.replace(/^﻿/, "").split(/\r\n|\r|\n/);
  const start = lines.findIndex((l) => l.trim() !== "");
  if (start < 0) return fail("The file is empty.");

  const first = lines[start]!;
  const sep = first.includes("\t") ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
  const heads = splitLine(first, sep)?.map((h) => h.toLowerCase().replace(/[\s-]+/g, "_"));
  if (!heads) return fail(`Row ${start + 1}: ${QUOTES}`);
  const zipCol = heads.indexOf("zip");
  const valueCol = heads.indexOf("insured_value");
  if (zipCol < 0 || valueCol < 0) return fail(`Row ${start + 1}: the first row needs the headings "zip" and "insured_value".`);
  const twice = ["zip", "insured_value"].find((h) => heads.indexOf(h) !== heads.lastIndexOf(h));
  if (twice) return fail(`Row ${start + 1}: the heading "${twice}" appears more than once.`);

  const body = lines.map((line, i) => ({ line, n: i + 1 })).slice(start + 1).filter((l) => l.line.trim() !== "");
  if (body.length === 0) return fail("The file has headings but no rows.");
  if (body.length > MAX_ROWS) return fail(`The file has ${body.length.toLocaleString("en-US")} rows. The limit is ${MAX_ROWS.toLocaleString("en-US")}.`);

  const out: ParsedPortfolio = { rows: [], errors: [], notes: [] };
  const seen = new Map<string, { row: PortfolioRow; n: number }>();
  for (const { line, n } of body) {
    const cells = splitLine(line, sep);
    if (!cells) {
      out.errors.push(`Row ${n}: ${QUOTES}`);
      continue;
    }
    if (cells.slice(heads.length).some((c) => c !== "")) {
      out.errors.push(`Row ${n}: there are more values than headings. If an amount has commas, put quotes around it, such as "1,200,000".`);
      continue;
    }
    const rawZip = cells[zipCol] ?? "";
    const rawValue = cells[valueCol] ?? "";
    const zip = /^(\d{5})(-\d{4})?$/.exec(rawZip)?.[1];
    if (!zip) {
      out.errors.push(rawZip ? `Row ${n}: "${clip(rawZip)}" is not a five-digit ZIP code.` : `Row ${n}: the ZIP code is missing.`);
      continue;
    }
    if (!rawValue) {
      out.errors.push(`Row ${n}: insured value is missing.`);
      continue;
    }
    // With extra columns, an unquoted 1,200,000 becomes 1 here and 200 in the next cell.
    if (sep === "," && /^\$?\s*\d{1,3}$/.test(rawValue) && /^\d{3}(\.\d+)?$/.test(cells[valueCol + 1] ?? "")) {
      out.errors.push(`Row ${n}: the amount looks split by its commas. Put quotes around it, such as "1,200,000".`);
      continue;
    }
    const amount = rawValue.replace(/^(-?)\s*\$?\s*/, "$1");
    // Commas may only separate thousands, so "1200000,50" is refused and not read as 120,000,050.
    if (!/^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(amount)) {
      out.errors.push(`Row ${n}: "${clip(rawValue)}" is not a dollar amount.`);
      continue;
    }
    const insuredValue = Number(amount.replace(/,/g, ""));
    if (!(insuredValue > 0)) {
      out.errors.push(`Row ${n}: insured value must be more than zero, not "${clip(rawValue)}".`);
      continue;
    }
    if (insuredValue < 1) {
      out.errors.push(`Row ${n}: insured value must be at least $1, not "${clip(rawValue)}".`);
      continue;
    }
    if (insuredValue > MAX_AMOUNT) {
      out.errors.push(`Row ${n}: insured value is more than $1 trillion.`);
      continue;
    }
    const before = seen.get(zip);
    if (before && before.row.insuredValue + insuredValue > MAX_AMOUNT) {
      out.errors.push(`Row ${n}: adding this to row ${before.n} makes more than $1 trillion for ${zip}.`);
      continue;
    }
    if (before) {
      before.row.insuredValue += insuredValue;
      out.notes.push(`Row ${n}: ${zip} is already in row ${before.n}, so the two values were added together.`);
      continue;
    }
    const row = { zip, insuredValue };
    seen.set(zip, { row, n });
    out.rows.push(row);
  }
  return out;
}
