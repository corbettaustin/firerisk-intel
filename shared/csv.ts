import type { PortfolioRow } from "./types";

export const MAX_ROWS = 5000;

export interface ParsedPortfolio {
  rows: PortfolioRow[];
  /** Rows that were left out, each with its row number and the reason. */
  errors: string[];
  /** Rows that were kept but changed. */
  notes: string[];
}

function splitLine(line: string, sep: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      cells.push(cell.trim());
      cell = "";
    } else cell += c;
  }
  cells.push(cell.trim());
  return cells;
}

const clip = (s: string) => (s.length > 24 ? `${s.slice(0, 24)}…` : s);

/** Read a portfolio CSV in the browser. Good rows are kept; each bad row gets a message that names it. */
export function parsePortfolio(text: string): ParsedPortfolio {
  const fail = (message: string): ParsedPortfolio => ({ rows: [], errors: [message], notes: [] });
  const lines = text.replace(/^﻿/, "").split(/\r\n|\r|\n/);
  const start = lines.findIndex((l) => l.trim() !== "");
  if (start < 0) return fail("The file is empty.");

  const first = lines[start]!;
  const sep = first.includes("\t") ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
  const heads = splitLine(first, sep).map((h) => h.toLowerCase().replace(/[\s-]+/g, "_"));
  const zipCol = heads.indexOf("zip");
  const valueCol = heads.indexOf("insured_value");
  if (zipCol < 0 || valueCol < 0) return fail(`Row ${start + 1}: the first row needs the headings "zip" and "insured_value".`);

  const body = lines.map((line, i) => ({ line, n: i + 1 })).slice(start + 1).filter((l) => l.line.trim() !== "");
  if (body.length === 0) return fail("The file has headings but no rows.");
  if (body.length > MAX_ROWS) return fail(`The file has ${body.length.toLocaleString("en-US")} rows. The limit is ${MAX_ROWS.toLocaleString("en-US")}.`);

  const out: ParsedPortfolio = { rows: [], errors: [], notes: [] };
  const seen = new Map<string, { row: PortfolioRow; n: number }>();
  for (const { line, n } of body) {
    const cells = splitLine(line, sep);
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
    const amount = rawValue.replace(/[$\s]/g, "");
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
    const before = seen.get(zip);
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
