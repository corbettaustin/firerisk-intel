import { join, resolve } from "node:path";
import type { Express } from "express";
import { createApp } from "./app";
import { memoWriter } from "./claude";
import { FireFeed } from "./fires";

/** Both server/dev.ts and dist/server.js sit one folder below the project root. */
export const root = resolve(import.meta.dirname, "..");

export function start(pages: (app: Express) => void) {
  try {
    process.loadEnvFile(join(root, ".env"));
  } catch {
    // There is no .env file. Replit and most hosts set the environment directly.
  }
  const env = process.env;
  const generate = memoWriter(env);
  const feed = new FireFeed({ cacheFile: join(env.CACHE_DIR || join(root, ".cache"), "fires.json"), url: env.FIRE_FEED_URL || undefined });
  const app = createApp({ root, feed, generate, pages, trustProxy: Boolean(env.REPL_ID) || env.TRUST_PROXY === "true" });
  const port = Number(env.PORT) || 5000;
  app.listen(port, "0.0.0.0", (err?: Error) => {
    if (err) throw err;
    console.log(`FireRisk Intel is on http://localhost:${port} (AI memo: ${generate ? "on" : "off, using the template"})`);
  });
}
