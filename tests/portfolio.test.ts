import { describe, expect, it } from "vitest";
import { assess, rankPercent, summarize } from "../shared/portfolio";
import { byZip, sample } from "./helpers";

describe("portfolio check", () => {
  it("gives every row the band and action from the scores file", () => {
    for (const r of assess(sample.rows, byZip)) {
      expect(r.action).toBe(byZip.get(r.zip)?.action);
      expect(r.band).toBe(byZip.get(r.zip)?.band);
    }
  });

  it("never calls an unknown ZIP code low risk", () => {
    const [row] = assess([{ zip: "10001", insuredValue: 5 }], byZip);
    expect(row).toMatchObject({ action: "Can't score, refer", band: null, reason: "Not in the state's file of insured California ZIP codes" });
  });

  it("counts everything except Standard as needing a closer look", () => {
    const s = summarize(assess(sample.rows, byZip));
    expect(s.total).toBe(40);
    expect(s.look).toBe(s.refer + s.check + s.cantScore);
    expect(s).toMatchObject({ refer: 11, check: 7, cantScore: 1, look: 19 });
    expect(s.lookShare).toBeGreaterThan(0);
    expect(s.lookShare).toBeLessThan(1);
  });
});

it("turns a share into a whole percent without rounding up", () => {
  expect([0.29, 0.57, 0.7299, 0.9994, 0].map(rankPercent)).toEqual([29, 57, 72, 99, 0]);
});
