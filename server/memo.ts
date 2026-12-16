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
    z.bandLow ? { name: "band_low", value: String(z.bandLow), meaning: "the low end of the neighborhood bands that hold most of the building value" } : null,
    z.bandHigh ? { name: "band_high", value: String(z.bandHigh), meaning: "the high end of the neighborhood bands that hold most of the building value" } : null,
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

/** What the AI may use. The app writes the band and the action itself, and a range needs two different ends. */
export const aiFacts = (z: ZipRow): MemoFact[] =>
  facts(z).filter((f) => !["band", "action"].includes(f.name) && !(f.name.startsWith("band_") && z.bandLow === z.bandHigh));

const PLACEHOLDER = /\{\{(\w+)\}\}/g;
const ONES = "one|two|three|four|five|six|seven|eight|nine";
const NUMBER_WORDS = new RegExp(
  `\\b(zero|${ONES}|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|` +
  "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|trillions?|dozens?|" +
  "half|halves|thirds?|quarters?|tenths?|fifths?|once|twice|thrice|doubles?|doubled|triples?|tripled|quadruple[ds]?|percent|percentage|" +
  "first|second|fourth|sixth|seventh|eighth|ninth|tenth|percentiles?|couple|pair|[a-z]+-?fold|" +
  "(eleven|twelf|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twentie|thirtie|fortie|fiftie|sixtie|seventie|eightie|ninetie|hundred|thousand|million|billion|trillion)ths?)\\b", "i");
const BANNED: [RegExp, string][] = [
  [/\b(rates?|rated|rating|pricing|prices?|priced|surcharges?|discounts?|multipliers?|deductibles?)\b/i, "talks about price"],
  [/\b(charge[sd]?|charging)\b/i, "talks about price"],
  [/\b(rais\w+|increas\w+|lower\w*|reduc\w+|adjust\w*|chang\w+|cut\w*|higher|additional|more)\b[^.]{0,40}\bpremiums?\b/i, "suggests a price change"],
  [/\b(declin\w+|den(y|ies|ied)|reject\w*|approv\w+|accept\w*|non-?renew\w*|cancel\w*|refus\w+)\b/i, "makes a coverage decision"],
  [/\b(stop\w*|halt\w*|paus\w*|avoid\w*|do not|don't|never|no longer)\b[^.]{0,20}\b(insur\w+|writ\w+|cover\w*|underwrit\w+)\b/i, "makes a coverage decision"],
  [/\b(insurers?|underwriters?|carriers?)\b[^.]{0,20}\b(should|must|need to|ought)\b/i, "makes a coverage decision"],
  [/\b(exclud\w+|withdraw\w*|terminat\w+)\b/i, "makes a coverage decision"],
  [/\b(this|that|the|a|an|any|each|every|single|individual|specific)\s+(house|home|property|dwelling|building|structure|address|homeowner)\b/i, "makes a claim about a single house"],
  [/\bresidences?\b/i, "makes a claim about a single house"],
  [/\b(bind\w*|insure|write|cover|quote|offer|issue|renew\w*|restrict\w*|withhold\w*)\b/i, "makes a coverage decision"],
  [/\b(should|must|ought|shall|needs? to|ha(s|ve) to|recommend\w*|advis\w*|suggest\w*|consider\w*|warrants?|referrals?|refer|referred)\b/i, "gives advice, which is the app's job"],
  [/\b(safe|safer|safest|safely|no risk|low risk|low-risk|little risk|minimal risk)\b/i, "calls the area safe or low risk"],
];
/** A plain statement starts with one of these words. A command, such as "Bind coverage," doesn't. */
const OPENERS = new Set(("a about across all although and at because besides beyond both but by catastrophe each even expected fema fires for from here however in insurers it its " +
  "losses most much neighborhoods no of on only other over parts past policies premium premiums reported risk since some such that the their these they this those though " +
  "through together under unlike when where while wildfire with within zip").split(" "));
/** These figures only make sense inside one exact phrase. */
const PHRASES: [string, string[]][] = [
  ["most of its building value sits in neighborhoods from band {{band_low}} to band {{band_high}}", ["band_low", "band_high"]],
  ["higher here than in {{fema_rank}} of scored California ZIP codes", ["fema_rank"]],
];
/** Words that have to sit closest to each figure, so a loss can't be presented as premium. */
const LABELS: Record<string, RegExp> = {
  cat_loss_total: /\bloss(es)?\b/gi, premium_2023: /\bpremiums?\b/gi,
  insured_value_2023: /\b(values?|insured|covered|coverage)\b/gi, policies_2023: /\bpolic(y|ies)\b/gi,
  insurer_fire_score: /\bfire scores?\b/gi,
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
  insurer_fire_score: "fire score",
};
const MIN_WORDS = 20;
const MAX_WORDS = 150;

/** List everything wrong with the AI's explanation. An empty list means the app may fill it in and show it. */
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
  if (/[\p{L}}]\{\{|\}\}[\p{L}{]/u.test(draft)) out.push("has placeholders that touch each other or a word");
  for (const [phrase, inside] of PHRASES) {
    const rest = draft.replace(/Most of its/g, "most of its").replaceAll(phrase, " ");
    for (const name of inside) if (names.has(name) && rest.includes(`{{${name}}}`)) out.push(`uses {{${name}}} outside the exact words "${phrase}"`);
  }
  for (const sentence of draft.split(/(?<=[.!?])\s/)) {
    if (sentence.includes("{{cat_loss_total}}") && !sentence.includes("{{loss_years}}")) out.push("uses {{cat_loss_total}} without {{loss_years}} in the same sentence");
  }
  for (const sentence of draft.trim().split(/(?<=[.!?:;])\s+/)) {
    const first = /^[^\p{L}{]*(\{\{|\p{L}+)/u.exec(sentence)?.[1];
    if (first && first !== "{{" && !OPENERS.has(first.toLowerCase())) out.push(`starts a sentence with "${first}", which may be a command`);
  }
  for (const [pattern, why] of BANNED) if (pattern.test(prose)) out.push(why);
  out.push(...mislabeled(draft));
  const words = draft.trim().split(/\s+/).length;
  if (words < MIN_WORDS || words > MAX_WORDS) out.push(`has ${words} words; the limit is ${MIN_WORDS} to ${MAX_WORDS}`);
  return out;
}

const SYSTEM = `You write the explanation in a short referral memo for an insurance underwriting team. The memo is about the wildfire risk of one California ZIP code.

The app writes the first sentence, with the band and the suggested action, and the last sentence, with the next step. You write only the sentences between them. They explain what the data shows.

The app fills in every figure after you write. Put a placeholder in double braces wherever a figure or name belongs, and use only the placeholders listed in the request. The app rejects a draft that contains any digit or any number written as a word, including words such as "one", "first", "half", "twice", and "percent".

Write about 80 words of plain text in a single paragraph, without a heading or a list. Use short statements in active voice, and start each one with a plain word such as "Insurers", "The", "FEMA's", "This", or "Risk".

Name each figure right next to its placeholder, as losses, premium, insured value, policies, or fire score. Give the loss total and its years in the same sentence. Where the request gives exact words for a placeholder, use those words.

Describe the data, and stop there. Leave out the band, the suggested action, prices, rates, coverage decisions, next steps, advice of any kind, and statements about a particular house. Don't describe the area as safe or low risk. State only what the request tells you.`;

export function buildPrompt(z: ZipRow): { system: string; user: string } {
  const largest = /past loss/.test(z.mainReason);
  const situation = z.status === "scored"
    ? [
        ...(z.percentile ? [] : ["FEMA's expected wildfire loss here is tied for the lowest in the state. That is an estimate, not proof that a fire can't happen."]),
        z.bandHigh !== z.bandLow ? "Risk is uneven inside this ZIP code." : "Risk is similar across most of this ZIP code.",
        total(z) === 0 ? "Insurers reported no catastrophe fire or smoke losses here. That alone doesn't show that risk is small."
          : largest ? "The past losses are among the largest in the state file." : "Insurers reported some catastrophe fire or smoke losses here.",
      ]
    : ["This ZIP code has no score, because the Census maps no area for it and FEMA's data can't be matched."];
  const allowed = aiFacts(z);
  const user = ["Situation:", ...situation.map((s) => `- ${s}`), "", "Placeholders you may use:",
    ...allowed.map((f) => `- {{${f.name}}}: ${f.meaning}`),
    ...PHRASES.filter(([, inside]) => allowed.some((f) => f.name === inside[0])).map(([phrase, inside]) => `- Use ${inside.map((n) => `{{${n}}}`).join(" and ")} only in these exact words: ${phrase}`),
    "", "Write the explanation."].join("\n");
  return { system: SYSTEM, user };
}

const place = (z: ZipRow) => (z.county ? "ZIP code {{zip}} in {{county}} County" : "ZIP code {{zip}}");

/** The app writes these two parts of every memo, so the band, the action, and the next step never depend on the AI. */
const opening = (z: ZipRow) => `${place(z)} ${z.status === "scored" ? "is in band {{band}}" : "has no score"}. Suggested action: {{action}}.`;
const nextStep = (z: ZipRow) =>
  z.status === "cant_score" ? "Next, get the street addresses, and review them under the ZIP code where the buildings stand."
  : z.action === "Standard" ? "Next, follow the normal review process, and check again when the source data changes."
  : "Next, look at where the policies sit inside the ZIP code, recent fire history, and how much insured value is concentrated there.";
const wrap = (explanation: string, z: ZipRow) => `${opening(z)} ${explanation.trim()} ${nextStep(z)}`;

/** The explanation used without a key, over the limit, or when the AI draft fails its checks. */
export function templateExplanation(z: ZipRow): string {
  const losses = total(z) > 0
    ? "Insurers reported {{cat_loss_total}} in catastrophe fire and smoke losses here from {{loss_years}}."
    : "Insurers reported no catastrophe fire or smoke losses here from {{loss_years}}, which alone doesn't show that risk is small.";
  const exposure = z.policies[LATEST] <= 0 ? "In the latest year, no insurer in the state file reported policies here."
    : "In the latest year of the state file, insurers covered {{insured_value_2023}} of value here and collected {{premium_2023}} in premium. That premium covers every peril, not only wildfire.";
  if (z.status === "cant_score") return `The Census maps no area for this ZIP code, so FEMA's data can't be matched to it. ${losses} ${exposure}`;
  const spread = z.bandLow !== z.bandHigh ? "Risk is uneven. Most of its building value sits in neighborhoods from band {{band_low}} to band {{band_high}}."
    : z.bandLow === z.band ? "Risk is similar across the ZIP code." : "Most of its building value sits in band {{band_low}} neighborhoods.";
  const rank = z.percentile
    ? "FEMA's expected wildfire loss ranks higher here than in {{fema_rank}} of scored California ZIP codes."
    : "FEMA's expected wildfire loss here is tied for the lowest in the state, which is an estimate and not proof that a fire can't happen.";
  const insurers = z.insurerFireScore === null ? "" : " Insurers' own average fire score for the area was {{insurer_fire_score}}.";
  return `${rank} ${spread} ${losses} ${exposure}${insurers}`;
}

export const templateMemo = (z: ZipRow) => wrap(templateExplanation(z), z);

/** The app adds this line to every memo, so it never depends on the model. */
export const LIMITS_LINE = "This memo covers a whole ZIP code. It doesn't set a price or decide on any single home.";

function fill(draft: string, z: ZipRow, source: MemoResponse["source"], note: string | null): MemoResponse {
  const values = new Map(facts(z).map((f) => [f.name, f.value]));
  const used = [...new Set([...draft.matchAll(PLACEHOLDER)].map((m) => m[1]!))];
  const text = draft.trim().replace(PLACEHOLDER, (_, name: string) => values.get(name)!);
  return { text: `${text}\n\n${LIMITS_LINE}`, source, note, filled: used.map((name) => ({ name, value: values.get(name)! })) };
}

export const fromTemplate = (z: ZipRow, note: string) => fill(templateMemo(z), z, "template", note);

/** Ask the model for an explanation, check it, retry once, and fall back to the template. */
export async function draftMemo(z: ZipRow, generate: Generate | null): Promise<MemoResponse> {
  if (!generate) return fromTemplate(z, "This app has no AI key, so it used the standard template.");
  const { system, user } = buildPrompt(z);
  let problems: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const retry = problems.length ? `\n\nThe app rejected your last draft because it ${problems.join("; it ")}. Write a new explanation that follows every rule.` : "";
    let draft: string;
    try {
      draft = await generate({ system, user: user + retry });
    } catch (e) {
      console.warn(`AI memo call failed: ${e instanceof Error ? e.name : "unknown error"}`);
      return fromTemplate(z, "The AI service didn't respond, so the app used the standard template.");
    }
    problems = findProblems(draft, aiFacts(z));
    if (problems.length === 0) return fill(wrap(draft, z), z, "ai", null);
  }
  return fromTemplate(z, "The AI draft didn't pass the app's checks, so the app used the standard template.");
}
