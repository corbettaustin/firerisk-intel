import Anthropic from "@anthropic-ai/sdk";
import type { Generate } from "./memo";

/** The cheapest current Haiku model. Set MEMO_MODEL to change it. */
export const DEFAULT_MODEL = "claude-haiku-5-5";

/** Build the memo writer from the environment. Returns null without a key, and the app then uses the template. */
export function memoWriter(env: NodeJS.ProcessEnv): Generate | null {
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  // One memo makes two calls at most: a draft, and a second one if the first fails its checks.
  const client = new Anthropic({ apiKey, timeout: 25_000, maxRetries: 0 });
  const model = env.MEMO_MODEL?.trim() || DEFAULT_MODEL;
  return async ({ system, user }) => {
    const reply = await client.messages.create({
      model,
      max_tokens: 3000, // The model thinks before it writes, and thinking counts toward this cap.
      output_config: { effort: "low" },
      system,
      messages: [{ role: "user", content: user }],
    });
    if (reply.stop_reason !== "end_turn") throw new Error(`stopped early: ${reply.stop_reason}`);
    return reply.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
  };
}
