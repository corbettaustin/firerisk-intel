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

  it("does not misread a decimal or scientific value", () => {
    expect(parsePortfolio("zip,insured_value\n95969,1234.56").rows[0]?.insuredValue).toBe(1234.56);
    expect(parsePortfolio("zip,insured_value\n95969,1e9").errors).toHaveLength(1);
  });
});
