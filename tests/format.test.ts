import { expect, test } from "vitest";
import { longDate, usd, usdShort } from "../src/format";

test("puts the minus sign before the dollar sign", () => {
  expect(usd(-257_650)).toBe("−$257,650");
  expect(usdShort(-257_650)).toBe("−$258K");
});

test("keeps one decimal below 100 so a column of values lines up", () => {
  expect(["$6.9B", "$2.0B"]).toEqual([6.9e9, 1.96e9].map(usdShort));
  expect(usdShort(820_000)).toBe("$820K");
  expect(usdShort(0)).toBe("$0");
});

test("writes dates in words", () => {
  expect(longDate("2026-12-16")).toBe("Dec 16, 2026");
});
