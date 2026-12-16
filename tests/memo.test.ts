import { describe, expect, it } from "vitest";
import { MemoLimits } from "../server/limits";
import { buildPrompt, draftMemo, facts, findProblems, templateMemo, type Generate } from "../server/memo";
import { zip } from "./helpers";

const paradise = zip("95969");
const unscored = zip("95352");
const GOOD = `ZIP code {{zip}} in {{county}} County is in band {{band}}. Suggested action: {{action}}. FEMA's expected wildfire loss ranks higher here than in {{fema_rank}} of scored California ZIP codes, and the parts of the area range from band {{band_low}} to band {{band_high}}. Insurers reported {{cat_loss_total}} in catastrophe fire and smoke losses over {{loss_years}}, against {{premium_2023}} in premium for the latest year, which covers every peril. Insurers gave the area an average fire score of {{insurer_fire_score}}. Before deciding, ask for current fire history, access routes, and the concentration of policies in the area.`;

const replies = (...texts: (string | Error)[]) => {
  const calls: string[] = [];
  const generate: Generate = async (p) => {
    calls.push(p.user);
    const next = texts.shift();
    if (next === undefined) throw new Error("no reply left");
    if (next instanceof Error) throw next;
    return next;
  };
  return { generate, calls };
};

describe("memo checks", () => {
  const problems = (text: string, row = paradise) => findProblems(text, facts(row));

  it("accepts a memo that uses placeholders", () => {
    expect(problems(GOOD)).toEqual([]);
  });

  it("rejects digits in any script", () => {
    expect(problems(GOOD.replace("{{fema_rank}}", "72%"))[0]).toMatch(/digit/);
    expect(problems(GOOD + " ٣")[0]).toMatch(/digit/);
    expect(problems(GOOD + " Ⅳ")[0]).toMatch(/digit/);
  });

  it.each(["three", "Twelve", "forty-two", "a hundred", "billions", "half", "a quarter", "twice", "a dozen", "zero", "second", "percent",
    "tenfold", "two-fold", "a couple", "a pair", "the twentieth percentile", "an eleventh", "a hundredth"])(
    "rejects the spelled-out number in %j", (word) => {
      expect(problems(`${GOOD} It is ${word} of the total.`).join()).toMatch(/spelled-out number/);
    });

  it("does not mistake ordinary words for numbers", () => {
    expect(problems(`${GOOD} Someone should often weigh the tension here and attend to it.`)).toEqual([]);
  });

  it("rejects a placeholder it doesn't know, and one with no data for this ZIP code", () => {
    expect(problems(GOOD + " {{claims_2024}}")).toEqual(["unknown placeholder: claims_2024"]);
    expect(problems(GOOD, unscored).join()).toMatch(/unknown placeholder: band/);
  });

  it("rejects broken braces", () => {
    expect(problems(GOOD + " {zip}").join()).toMatch(/brace/);
  });

  it("requires the exact action line and the band", () => {
    expect(problems(GOOD.replace("Suggested action: {{action}}.", "")).join()).toMatch(/Suggested action/);
    expect(problems(GOOD.replace("is in band {{band}}", "is ranked")).join()).toMatch(/\{\{band\}\}/);
  });

  it.each([
    "We should raise the premium here.", "A surcharge is fair.", "Apply a lower rate.", "Decline new policies.",
    "This house is at risk.", "Nonrenew the policies.", "The home at this address is exposed.", "The area is low risk.", "It is safe.",
    "Insurers here should charge extra.", "Insurers should stop writing here.", "Do not insure here.", "Avoid writing policies here.", "Exclude wildfire from new policies.",
  ])("rejects pricing, a decision, or a claim about one house: %s", (bad) => {
    expect(problems(`${GOOD} ${bad}`).join()).toMatch(/price|decision|single house|safe/);
  });

  it("rejects a dollar figure under the wrong label", () => {
    expect(problems(`${GOOD} The premium here is {{cat_loss_total}}.`).join()).toMatch(/cat_loss_total.*loss/);
    expect(problems(`${GOOD} Insurers collected {{cat_loss_total}} in premium and reported {{premium_2023}} in losses.`)).toHaveLength(2);
    expect(problems(`${GOOD} That compares with {{insured_value_2023}}.`).join()).toMatch(/insured_value_2023/);
    expect(problems(`${GOOD} Insurers covered {{insured_value_2023}} of value across {{policies_2023}} policies.`)).toEqual([]);
  });

  it("rejects memos that are far too short or long", () => {
    expect(problems("{{zip}} {{band}} Suggested action: {{action}}.").join()).toMatch(/words/);
    expect(problems(`${GOOD} ${"More context follows here. ".repeat(50)}`).join()).toMatch(/words/);
  });
});

describe("prompt", () => {
  it("never shows the model a figure from the data", () => {
    const { user } = buildPrompt(paradise);
    expect(user.replace(/\{\{\w+\}\}/g, "")).not.toMatch(/\p{N}/u);
    expect(user).toContain("{{premium_2023}}");
  });
});

describe("FEMA rank", () => {
  it("leaves the rank out when a ZIP code is tied for the lowest expected loss", () => {
    const zero = zip("90001");
    expect(facts(zero).map((f) => f.name)).not.toContain("fema_rank");
    expect(templateMemo(zero)).toContain("tied for the lowest");
    expect(buildPrompt(zero).user).toMatch(/lowest/);
  });

  it("never says a ZIP code ranks higher than all of them", () => {
    expect(facts(zip("91931")).find((f) => f.name === "fema_rank")?.value).toBe("99%");
  });
});

describe("draftMemo", () => {
  it("fills the placeholders from the data file", async () => {
    const r = await draftMemo(paradise, replies(GOOD).generate);
    expect(r.source).toBe("ai");
    expect(r.text).toContain("ZIP code 95969 in Butte County is in band 3. Suggested action: Check.");
    expect(r.text).not.toContain("{{");
    expect(r.text).toContain("It doesn't set a price or decide on any single home.");
    expect(r.filled).toContainEqual({ name: "fema_rank", value: "72%" });
  });

  it("retries once, tells the model what was wrong, and then succeeds", async () => {
    const { generate, calls } = replies("It ranks in the top 10%.", GOOD);
    expect((await draftMemo(paradise, generate)).source).toBe("ai");
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatch(/digit/);
  });

  it("uses the template after two bad replies", async () => {
    const { generate, calls } = replies("Bad 1", "Bad 2", GOOD);
    const r = await draftMemo(paradise, generate);
    expect(calls).toHaveLength(2);
    expect(r).toMatchObject({ source: "template" });
    expect(r.note).toMatch(/didn't pass/);
  });

  it("uses the template when the AI service fails", async () => {
    const r = await draftMemo(paradise, replies(new Error("overloaded")).generate);
    expect(r).toMatchObject({ source: "template" });
    expect(r.note).toMatch(/didn't respond/);
  });

  it("uses the template and says so when there is no key", async () => {
    const r = await draftMemo(paradise, null);
    expect(r).toMatchObject({ source: "template" });
    expect(r.note).toMatch(/no AI key/i);
  });

  it("has a template that passes its own checks, scored or not", () => {
    for (const z of [paradise, unscored, zip("90001"), zip("92247")]) expect(findProblems(templateMemo(z), facts(z))).toEqual([]);
  });
});

describe("limits", () => {
  const HOUR = 3_600_000;
  it("allows 5 AI memos per visitor per hour", () => {
    let now = Date.parse("2026-12-16T10:00:00Z");
    const l = new MemoLimits(() => now);
    for (let i = 0; i < 5; i++) expect(l.take("a")).toBe("ok");
    expect(l.take("a")).toBe("visitor");
    expect(l.take("b")).toBe("ok");
    now += HOUR + 1;
    expect(l.take("a")).toBe("ok");
  });

  it("allows 100 AI memos per day in total", () => {
    let now = Date.parse("2026-12-16T10:00:00Z");
    const l = new MemoLimits(() => now);
    for (let i = 0; i < 100; i++) expect(l.take(`v${i}`)).toBe("ok");
    expect(l.take("new")).toBe("day");
    now += 24 * HOUR;
    expect(l.take("new")).toBe("ok");
  });

  it("does not count a refused request", () => {
    const l = new MemoLimits(() => 0);
    for (let i = 0; i < 50; i++) l.take("a");
    for (let i = 0; i < 95; i++) expect(l.take(`v${i}`)).toBe("ok");
  });
});
