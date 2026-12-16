import { describe, expect, it } from "vitest";
import { parsePortfolio } from "../shared/csv";

describe("parsePortfolio", () => {
  it("reads a plain file", () => {
    const r = parsePortfolio("zip,insured_value\n95969,1200000\n90265,2500000\n");
    expect(r.rows).toEqual([{ zip: "95969", insuredValue: 1200000 }, { zip: "90265", insuredValue: 2500000 }]);
    expect(r.errors).toEqual([]);
  });

  it("accepts what a spreadsheet produces: BOM, CRLF, quotes, dollar signs, tabs, and ZIP+4", () => {
    expect(parsePortfolio('﻿ZIP,Insured_Value\r\n95969-1234,"$1,200,000"\r\n').rows)
      .toEqual([{ zip: "95969", insuredValue: 1200000 }]);
    expect(parsePortfolio("zip\tinsured_value\n95969\t1,200,000").rows).toEqual([{ zip: "95969", insuredValue: 1200000 }]);
  });

  it("finds the columns in any order and ignores extra ones", () => {
    expect(parsePortfolio("name,insured_value,zip\nAlpha,500000,95969").rows).toEqual([{ zip: "95969", insuredValue: 500000 }]);
  });

  it("names the row for every bad value and keeps the good rows", () => {
    const r = parsePortfolio("zip,insured_value\n95969,100\n9596,100\n90265,abc\n90266,-5\n90267,\n90210,700");
    expect(r.rows.map((x) => x.zip)).toEqual(["95969", "90210"]);
    expect(r.errors).toEqual([
      'Row 3: "9596" is not a five-digit ZIP code.',
      'Row 4: "abc" is not a dollar amount.',
      'Row 5: insured value must be more than zero, not "-5".',
      "Row 6: insured value is missing.",
    ]);
  });

  it("adds up repeated ZIP codes and says so", () => {
    const r = parsePortfolio("zip,insured_value\n95969,100\n95969,50");
    expect(r.rows).toEqual([{ zip: "95969", insuredValue: 150 }]);
    expect(r.notes).toEqual(["Row 3: 95969 is already in row 2, so the two values were added together."]);
  });

  it("rejects a file without the two headings", () => {
    const r = parsePortfolio("postcode,amount\n95969,100");
    expect(r.rows).toEqual([]);
    expect(r.errors).toEqual(['Row 1: the first row needs the headings "zip" and "insured_value".']);
  });

  it("explains an empty file and a file with headings only", () => {
    expect(parsePortfolio("  \n").errors).toEqual(["The file is empty."]);
    expect(parsePortfolio("zip,insured_value\n").errors).toEqual(["The file has headings but no rows."]);
  });

  it("counts blank lines so row numbers match the file", () => {
    expect(parsePortfolio("zip,insured_value\n\n95969,x").errors).toEqual(['Row 3: "x" is not a dollar amount.']);
  });

  it("stops at 5,000 rows", () => {
    const big = "zip,insured_value\n" + "95969,1\n".repeat(5001);
    expect(parsePortfolio(big).errors).toEqual(["The file has 5,001 rows. The limit is 5,000."]);
  });

  it("refuses an amount that the commas split into extra cells", () => {
    const r = parsePortfolio("zip,insured_value\n95969,$1,200,000\n90265,500000,\n");
    expect(r.rows).toEqual([{ zip: "90265", insuredValue: 500000 }]);
    expect(r.errors).toEqual(['Row 2: there are more values than headings. If an amount has commas, put quotes around it, such as "1,200,000".']);
  });

  it("refuses a comma that isn't a thousands separator", () => {
    const r = parsePortfolio("zip;insured_value\n95969;1200000,50\n90265;1,200,000.50\n90210;12,00");
    expect(r.rows).toEqual([{ zip: "90265", insuredValue: 1200000.5 }]);
    expect(r.errors).toHaveLength(2);
  });

  it("refuses a split amount even when extra headings give the pieces a place", () => {
    const r = parsePortfolio("zip,insured_value,note,source\n95969,1,200,000\n90265,$2,500,000.50,x\n90210,700000,corner lot,agent");
    expect(r.rows).toEqual([{ zip: "90210", insuredValue: 700000 }]);
    expect(r.errors).toHaveLength(2);
    expect(r.errors[0]).toBe('Row 2: the amount looks split by its commas. Put quotes around it, such as "1,200,000".');
  });

  it.each(['95969,12"34"', '95969,"12"34'])("refuses stray quotes: %s", (row) => {
    const r = parsePortfolio(`zip,insured_value\n${row}\n90210,700`);
    expect(r.rows).toEqual([{ zip: "90210", insuredValue: 700 }]);
    expect(r.errors).toEqual(["Row 2: the quotation marks don't match up."]);
  });

  it("refuses a file with a quote left open, because the next lines could belong to that cell", () => {
    for (const csv of ['zip,insured_value\n95969,"1,200,000\n90210,700', 'zip,insured_value,note\n95969,100,"see also\n90265,5000000,example"\n90210,700,x']) {
      const r = parsePortfolio(csv);
      expect(r.rows).toEqual([]);
      expect(r.errors).toEqual(["Row 2: a quotation mark isn't closed on the same line. Remove line breaks inside cells, then try again."]);
    }
  });

  it("trusts a quoted amount, whatever the next cell holds", () => {
    expect(parsePortfolio('zip,insured_value,policies\n95969,"500",123').rows).toEqual([{ zip: "95969", insuredValue: 500 }]);
  });

  it("adds cents exactly", () => {
    const r = parsePortfolio('zip,insured_value\n95969,"$120,000.00"\n95969,"$150,000.08"\n95969,"$130,000.42"');
    expect(r.rows).toEqual([{ zip: "95969", insuredValue: 400000.5 }]);
  });

  it("measures the 2 MB limit in bytes", () => {
    expect(parsePortfolio("zip,insured_value\n" + "é".repeat(1_050_000)).errors).toEqual(["The file is larger than 2 MB."]);
  });

  it("refuses a dollar sign or space inside the number", () => {
    expect(parsePortfolio("zip,insured_value\n95969,1$20\n95969,12 34\n95969,$").errors).toHaveLength(3);
    expect(parsePortfolio("zip,insured_value\n95969,$ 1200").rows[0]?.insuredValue).toBe(1200);
  });

  it("refuses repeated headings, because it can't tell which column to use", () => {
    const r = parsePortfolio("zip,insured_value,insured_value\n95969,10,50000");
    expect(r).toEqual({ rows: [], notes: [], errors: ['Row 1: the heading "insured_value" appears more than once.'] });
  });

  it("refuses amounts under $1 or over $1 trillion, alone or added together", () => {
    const r = parsePortfolio(`zip,insured_value\n95969,0.004\n90265,${"9".repeat(320)}\n90210,900000000000\n90210,900000000000`);
    expect(r.errors).toEqual([
      'Row 2: insured value must be at least $1, not "0.004".',
      "Row 3: insured value is more than $1 trillion.",
      "Row 5: adding this to row 4 makes more than $1 trillion for 90210.",
    ]);
    expect(r.rows).toEqual([{ zip: "90210", insuredValue: 900000000000 }]);
  });

  it("refuses pasted text over 2 MB, the same as a file", () => {
    expect(parsePortfolio("zip,insured_value\n" + "x".repeat(2_000_001)).errors).toEqual(["The file is larger than 2 MB."]);
  });

  it("does not misread a decimal or scientific value", () => {
    expect(parsePortfolio("zip,insured_value\n95969,1234.56").rows[0]?.insuredValue).toBe(1234.56);
    expect(parsePortfolio("zip,insured_value\n95969,1e9").errors).toHaveLength(1);
  });
});
