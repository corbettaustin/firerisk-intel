import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import compression from "compression";
import express, { type ErrorRequestHandler, type Express } from "express";
import type { FireResponse, MetaResponse, ScoresFile } from "../shared/types";
import { MemoLimits } from "./limits";
import { draftMemo, fromTemplate, type Generate } from "./memo";

interface Deps {
  /** Project folder that holds data/ and dist/client/. */
  root: string;
  feed: { get(): Promise<FireResponse> };
  /** Null when there is no AI key. */
  generate: Generate | null;
  limits?: MemoLimits;
  /** True behind one proxy, such as Replit's, so limits apply to visitors and not to the proxy. */
  trustProxy?: boolean;
  /** Adds the pages after the API routes. */
  pages?: (app: Express) => void;
}

const LIMIT_NOTES = {
  visitor: "You reached the limit of 5 AI memos per hour, so the app used the standard template.",
  day: "The app reached its limit of 100 AI memos for today, so it used the standard template.",
};

export function createApp({ root, feed, generate, limits = new MemoLimits(), trustProxy = false, pages }: Deps) {
  const data = resolve(root, "data");
  const bytes = readFileSync(join(data, "scores_v2.json"));
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const hashFile = join(data, "scores_v2.sha256");
  const published = existsSync(hashFile) ? readFileSync(hashFile, "utf8").trim().split(/\s+/)[0] : null;
  const byZip = new Map((JSON.parse(bytes.toString("utf8")) as ScoresFile).zips.map((z) => [z.zip, z]));
  const meta: MetaResponse = { sha256, hashMatches: sha256 === published, aiMemo: generate !== null };

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", trustProxy ? 1 : false);
  app.use(compression());
  app.use((_req, res, next) => {
    res.set({
      "x-content-type-options": "nosniff",
      "referrer-policy": "same-origin",
      "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'self'",
    });
    next();
  });

  // Browsers keep these files but ask each time whether they changed, so an update can't mix old data with new code.
  const files = { index: false, fallthrough: false, cacheControl: false, setHeaders: (res: express.Response) => void res.setHeader("cache-control", "no-cache") } as const;
  app.use("/data", express.static(data, files));
  app.use("/results", express.static(resolve(root, "evidence"), files));
  app.get("/api/health", (_req, res) => void res.json({ ok: true }));
  app.get("/api/meta", (_req, res) => void res.json(meta));
  app.get("/api/fires", async (_req, res) => void res.set("cache-control", "no-store").json(await feed.get()));

  app.post("/api/memo", express.json({ limit: "1kb" }), async (req, res) => {
    const body: unknown = req.body;
    const zip = body && typeof body === "object" && Object.keys(body).length === 1 ? (body as { zip?: unknown }).zip : undefined;
    if (typeof zip !== "string" || !/^\d{5}$/.test(zip)) {
      return void res.status(400).json({ error: "Send one five-digit ZIP code and nothing else." });
    }
    const row = byZip.get(zip);
    if (!row) return void res.status(404).json({ error: `${zip} isn't in the state file, so there is nothing to write a memo from.` });
    if (generate) {
      const left = limits.take(req.ip ?? "unknown");
      if (left !== "ok") return void res.json(fromTemplate(row, LIMIT_NOTES[left]));
    }
    res.json(await draftMemo(row, generate));
  });

  app.use("/api", (_req, res) => void res.status(404).json({ error: "There is no API at this address." }));
  pages?.(app);
  app.use(onError);
  return app;
}

/** Serve the built pages. Every unknown path gets the app, which shows its own "not found" page. */
export const servePages = (root: string) => (app: Express) => {
  const client = resolve(root, "dist/client");
  app.use(express.static(client, { index: false, setHeaders: (res, path) => {
    if (/[\\/]assets[\\/]/.test(path)) res.setHeader("cache-control", "public, max-age=31536000, immutable");
  } }));
  app.get("/{*path}", (_req, res) => void res.set("cache-control", "no-cache").sendFile("index.html", { root: client }));
};

const onError: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const status = typeof err?.status === "number" && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(`Request failed: ${err instanceof Error ? err.message : "unknown error"}`);
  const messages: Record<number, string> = { 400: "The request isn't valid JSON.", 404: "There is no file at this address.", 413: "The request is too large." };
  res.status(status).json({ error: messages[status] ?? "Something went wrong on the server. Try again." });
};
