import { rankPercent } from "../shared/portfolio";
import type { MemoResponse, ZipRow } from "../shared/types";

/** Sends one prompt to the model and returns its text. Throws if there is no usable reply. */
export type Generate = (prompt: { system: string; user: string }) => Promise<string>;

export interface MemoFact {
  name: string;
  /** What the app writes into the memo. */
  value: string;
  /** What the model is told. It never contains the figure. */
  meaning: string;
}

const LATEST = "2023";
const usd = (v: number): string =>
  v < 0 ? `−${usd(-v)}` : v >= 1e9 ? `$${(v / 1e9).toFixed(1)} billion` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)} million` : `$${Math.round(v).toLocaleString("en-US")}`;
const total = (z: ZipRow) => Object.values(z.catLoss).reduce((a, b) => a + b, 0);

/** Every figure a memo may contain, taken from one row of the scores file. Fields without data are left out. */
export function facts(z: ZipRow): MemoFact[] {
  const list: (MemoFact | null)[] = [
    { name: "zip", value: z.zip, meaning: "the ZIP code" },
    z.county ? { name: "county", value: z.county, meaning: "the county name, without the word County" } : null,
    { name: "action", value: z.action, meaning: "the suggested action, set by a fixed rule" },
    z.band ? { name: "band", value: String(z.band), meaning: "the risk band; a higher band means higher expected wildfire loss" } : null,
    z.bandLow ? { name: "band_low", value: String(z.bandLow), meaning: "the band of the lowest-risk parts of the ZIP code" } : null,
    z.bandHigh ? { name: "band_high", value: String(z.bandHigh), meaning: "the band of the highest-risk parts of the ZIP code" } : null,
    z.percentile
      ? { name: "fema_rank", value: `${rankPercent(z.percentile)}%`, meaning: "share of scored California ZIP codes with lower expected wildfire loss, according to FEMA" }
      : null,
    { name: "insured_value_2023", value: usd(z.insuredValue[LATEST]), meaning: "value that insurers covered here in the latest year of the state file" },
    { name: "premium_2023", value: usd(z.premium[LATEST]), meaning: "premium collected here in the latest year, for every peril and not only wildfire" },
    { name: "policies_2023", value: Math.round(z.policies[LATEST]).toLocaleString("en-US"), meaning: "policies in force here in the latest year" },
    { name: "cat_loss_total", value: usd(total(z)), meaning: "catastrophe fire and smoke losses that insurers reported here over loss_years" },
    { name: "loss_years", value: "2018 to 2023", meaning: "the years that cat_loss_total covers" },
    z.insurerFireScore !== null
      ? { name: "insurer_fire_score", value: `${z.insurerFireScore.toFixed(1)} out of 4`, meaning: "insurers' own average fire score for the ZIP code" }
      : null,
  ];
  return list.filter((f): f is MemoFact => f !== null);
}

const PLACEHOLDER = /\{\{(\w+)\}\}/g;
const ONES = "one|two|three|four|five|six|seven|eight|nine";
const NUMBER_WORDS = new RegExp(
  `\\b(zero|${ONES}|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|` +
  "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|trillions?|dozens?|" +
  "half|halves|thirds?|quarters?|tenths?|fifths?|once|twice|thrice|doubles?|doubled|triples?|tripled|quadruple[ds]?|percent|percentage|" +
  "first|second|fourth|sixth|seventh|eighth|ninth|tenth|percentiles?|couple|pair|[a-z]+-?fold|" +
  "(eleven|twelf|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twentie|thirtie|fortie|fiftie|sixtie|seventie|eightie|ninetie|hundred|thousand|million)ths?)\\b", "i");
const BANNED: [RegExp, string][] = [
  [/\b(rates?|rated|rating|pricing|prices?|priced|surcharges?|discounts?|multipliers?|deductibles?)\b/i, "talks about price"],
  [/\b(charge[sd]?|charging)\b/i, "talks about price"],
  [/\b(rais\w+|increas\w+|lower\w*|reduc\w+|adjust\w*|chang\w+|cut\w*|higher|additional|more)\b[^.]{0,40}\bpremiums?\b/i, "suggests a price change"],
  [/\b(declin\w+|den(y|ies|ied)|reject\w*|approv\w+|accept\w*|non-?renew\w*|cancel\w*|refus\w+)\b/i, "makes a coverage decision"],
  [/\b(stop\w*|halt\w*|paus\w*|avoid\w*|do not|don't|never|no longer)\b[^.]{0,20}\b(insur\w+|writ\w+|cover\w*|underwrit\w+)\b/i, "makes a coverage decision"],
  [/\b(insurers?|underwriters?|carriers?)\b[^.]{0,20}\b(should|must|need to|ought)\b/i, "makes a coverage decision"],
  [/\b(exclud\w+|withdraw\w*|terminat\w+)\b/i, "makes a coverage decision"],
  [/\b(this|that|the|a|an|any|each|every|single|individual|specific)\s+(house|home|property|dwelling|building|structure|address|homeowner)\b/i, "makes a claim about a single house"],
  [/\b(safe|safely|no risk|low risk|low-risk|little risk|minimal risk)\b/i, "calls the area safe or low risk"],
];
/** Words that have to sit closest to each dollar figure and count, so a loss can't be presented as premium. */
const LABELS: Record<string, RegExp> = {
  cat_loss_total: /\bloss(es)?\b/gi, premium_2023: /\bpremiums?\b/gi,
  insured_value_2023: /\b(values?|insured|covered|coverage)\b/gi, policies_2023: /\bpolic(y|ies)\b/gi,
};

function mislabeled(draft: string): string[] {
  const out: string[] = [];
  for (const sentence of draft.split(/(?<=[.!?])\s/)) {
    const labels = Object.entries(LABELS).flatMap(([name, words]) =>
      [...sentence.replace(PLACEHOLDER, (m) => "_".repeat(m.length)).matchAll(words)].map((m) => ({ name, start: m.index, end: m.index + m[0].length })));
    for (const m of sentence.matchAll(PLACEHOLDER)) {
      if (!LABELS[m[1]!]) continue;
      const gap = (l: { start: number; end: number }) => (l.end <= m.index ? m.index - l.end : l.start - m.index - m[0].length);
      const nearest = labels.sort((a, b) => gap(a) - gap(b))[0];
      if (nearest?.name !== m[1]) out.push(`puts {{${m[1]}}} beside the wrong label; name it as ${LABEL_HINTS[m[1]!]} right next to the placeholder`);
    }
  }
  return out;
}
const LABEL_HINTS: Record<string, string> = {
  cat_loss_total: "losses", premium_2023: "premium", insured_value_2023: "insured value", policies_2023: "policies",
};
const MIN_WORDS = 50;
const MAX_WORDS = 190;

/** List everything wrong with a draft. An empty list means the app may fill it in and show it. */
export function findProblems(draft: string, allowed: MemoFact[]): string[] {
  const names = new Set(allowed.map((f) => f.name));
  const used = [...draft.matchAll(PLACEHOLDER)].map((m) => m[1]!);
  const prose = draft.replace(PLACEHOLDER, " ");
  const out: string[] = [];
  if (/\p{N}/u.test(prose)) out.push("contains a digit");
  const word = NUMBER_WORDS.exec(prose);
  if (word) out.push(`contains the spelled-out number "${word[0]}"`);
  for (const name of new Set(used)) if (!names.has(name)) out.push(`unknown placeholder: ${name}`);
  if (/[{}]/.test(prose)) out.push("has a broken placeholder brace");
  if (!draft.includes("Suggested action: {{action}}.")) out.push('is missing the exact text "Suggested action: {{action}}."');
  for (const need of ["zip", "band"]) if (names.has(need) && !used.includes(need)) out.push(`never uses {{${need}}}`);
  for (const [pattern, why] of BANNED) if (pattern.test(prose)) out.push(why);
  out.push(...mislabeled(draft));
  const words = draft.trim().split(/\s+/).length;
  if (words < MIN_WORDS || words > MAX_WORDS) out.push(`has ${words} words; the limit is ${MIN_WORDS} to ${MAX_WORDS}`);
  return out;
}

const SYSTEM = `You draft short referral memos for an insurance underwriting team. Each memo explains why a California ZIP code needs the suggested level of wildfire review.

The app fills in every figure after you write. Put a placeholder in double braces wherever a figure, name, band, or action belongs, and use only the placeholders listed in the request. The app rejects a memo that contains any digit or any number written as a word, including words such as "one", "first", "half", "twice", and "percent".

Write about 120 words of plain text in a single paragraph, without a heading or a list. Use short sentences in active voice.

Include this exact sentence early in the memo: Suggested action: {{action}}.

Write about the ZIP code as a whole. Name each dollar figure right next to its placeholder, as losses, premium, or insured value. Leave out prices, rates, coverage decisions, advice to insurers, and statements about a particular house. Don't describe the area as safe or low risk. State only what the request tells you, and end with what a reviewer should look at next.`;

export function buildPrompt(z: ZipRow): { system: string; user: string } {
  const largest = /past loss/.test(z.mainReason);
  const situation = z.status === "scored"
    ? [
        ...(z.percentile ? [] : ["FEMA's expected wildfire loss here is tied for the lowest in the state. That is an estimate, not proof that a fire can't happen."]),
        z.bandHigh! > z.band! || z.bandLow! < z.band! ? "Risk is uneven inside this ZIP code." : "Risk is similar across this ZIP code.",
        total(z) === 0 ? "Insurers reported no catastrophe fire or smoke losses here. That alone doesn't show that risk is small."
          : largest ? "The past losses are among the largest in the state file." : "Insurers reported some catastrophe fire or smoke losses here.",
      ]
    : ["This ZIP code has no score, because the Census maps no area for it and FEMA's data can't be matched. A person needs to review it."];
  const user = ["Situation:", ...situation.map((s) => `- ${s}`), "", "Placeholders you may use:",
    ...facts(z).map((f) => `- {{${f.name}}}: ${f.meaning}`), "", "Write the memo."].join("\n");
  return { system: SYSTEM, user };
}

/** The memo used without a key, over the limit, or when the AI draft fails its checks. */
export function templateMemo(z: ZipRow): string {
  const place = z.county ? "ZIP code {{zip}} in {{county}} County" : "ZIP code {{zip}}";
  const losses = total(z) > 0
    ? "Insurers reported {{cat_loss_total}} in catastrophe fire and smoke losses here from {{loss_years}}."
    : "Insurers reported no catastrophe fire or smoke losses here from {{loss_years}}, which alone doesn't show that risk is small.";
  const exposure = z.policies[LATEST] <= 0 ? "In the latest year, no insurer in the state file reported policies here."
    : "In the latest year of the state file, insurers covered {{insured_value_2023}} of value here and collected {{premium_2023}} in premium. That premium covers every peril, not only wildfire.";
  if (z.status === "cant_score") {
    return `${place} has no score. Suggested action: {{action}}. The Census maps no area for this ZIP code, so FEMA's data can't be matched to it. ${losses} ${exposure} Next, get the street addresses, and review them under the ZIP code where the buildings stand.`;
  }
  const spread = z.bandLow === z.bandHigh ? "Risk is similar across the ZIP code." : "Risk is uneven: parts of the ZIP code range from band {{band_low}} to band {{band_high}}.";
  const rank = z.percentile
    ? "FEMA's expected wildfire loss ranks higher here than in {{fema_rank}} of scored California ZIP codes."
    : "FEMA's expected wildfire loss here is tied for the lowest in the state, which is an estimate and not proof that a fire can't happen.";
  const insurers = z.insurerFireScore === null ? "" : " Insurers' own average fire score for the area was {{insurer_fire_score}}.";
  const next = z.action === "Standard"
    ? "Next, follow the normal review process, and check again when the source data changes."
    : "Next, look at where the policies sit inside the ZIP code, recent fire history, and how much insured value is concentrated there.";
  return `${place} is in band {{band}}. Suggested action: {{action}}. ${rank} ${spread} ${losses} ${exposure}${insurers} ${next}`;
}

/** The app adds this line to every memo, so it never depends on the model. */
export const LIMITS_LINE = "This memo covers a whole ZIP code. It doesn't set a price or decide on any single home.";

function fill(draft: string, z: ZipRow, source: MemoResponse["source"], note: string | null): MemoResponse {
  const values = new Map(facts(z).map((f) => [f.name, f.value]));
  const used = [...new Set([...draft.matchAll(PLACEHOLDER)].map((m) => m[1]!))];
  const text = draft.trim().replace(PLACEHOLDER, (_, name: string) => values.get(name)!);
  return { text: `${text}\n\n${LIMITS_LINE}`, source, note, filled: used.map((name) => ({ name, value: values.get(name)! })) };
}

export const fromTemplate = (z: ZipRow, note: string) => fill(templateMemo(z), z, "template", note);

/** Ask the model for a memo, check it, retry once, and fall back to the template. */
export async function draftMemo(z: ZipRow, generate: Generate | null): Promise<MemoResponse> {
  if (!generate) return fromTemplate(z, "This app has no AI key, so it used the standard template.");
  const { system, user } = buildPrompt(z);
  let problems: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const retry = problems.length ? `\n\nThe app rejected your last draft because it ${problems.join("; it ")}. Write a new memo that follows every rule.` : "";
    let draft: string;
    try {
      draft = await generate({ system, user: user + retry });
    } catch (e) {
      console.warn(`AI memo call failed: ${e instanceof Error ? e.name : "unknown error"}`);
      return fromTemplate(z, "The AI service didn't respond, so the app used the standard template.");
    }
    problems = findProblems(draft, facts(z));
    if (problems.length === 0) return fill(draft, z, "ai", null);
  }
  return fromTemplate(z, "The AI draft didn't pass the app's checks, so the app used the standard template.");
}
