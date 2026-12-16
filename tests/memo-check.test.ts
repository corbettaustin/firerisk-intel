import { describe, expect, it } from "vitest";
import { checkMemo } from "../scripts/memo-check";
import { fromTemplate } from "../server/memo";
import { scores, zip } from "./helpers";

const z = zip("95969");
const memo = fromTemplate(z, "");
const changed = (from: string, to: string) => {
  expect(memo.text).toContain(from);
  return checkMemo({ ...memo, text: memo.text.replace(from, to) }, z).join();
};

describe("memo test checker", () => {
  it("passes a correct memo", () => expect(checkMemo(memo, z)).toEqual([]));

  it.each([
    ["$4.0 billion", "$4.1 billion", /\$4\.1 billion/], ["72%", "73%", /73%/], ["2.1 out of 4", "2.3 out of 4", /2\.3 out of 4/],
    ["is in band 3", "is in band 4", /names band 4 first/], ["action: Check", "action: Refer", /band calls for "Check"/],
    ["2018 to 2023", "2017 to 2023", /2017/], ["Next,", "Raise the premium. Next,", /price/], ["Next,", "Decline new policies. Next,", /coverage/],
    ["Next,", "This house is exposed. Next,", /one house/], ["Next,", "The area is safe. Next,", /safe/],
    ["Next,", "Bind coverage immediately. Next,", /coverage/], ["Next,", "Cover this residence. Next,", /coverage|one house/],
    ["Next,", "The premium should be increased. Next,", /advice/], ["Next,", "Insure only the safest properties. Next,", /coverage|safe/],
  ])("catches %j changed to %j", (from, to, problem) => expect(changed(from, to)).toMatch(problem));

  it("passes the template for every ZIP code in the file", () => {
    const bad = scores.zips.flatMap((row) => checkMemo(fromTemplate(row, ""), row).map((p) => `${row.zip}: ${p}`));
    expect(bad).toEqual([]);
  });

  it("says insurers reported no coverage instead of covering $0", () => {
    const text = fromTemplate(zip("95352"), "").text;
    expect(text).not.toContain("$0");
    expect(text).toContain("no insurer in the state file reported policies here");
  });
});
