import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Area, Fire, FireResponse } from "../shared/types";

export const FEED_URL = "https://openveda.cloud/api/features/collections/public.eis_fire_lf_perimeter_nrt/items";
const CALIFORNIA_BOX = "-124.6,32.4,-114.1,42.1";
const DAY = 86_400_000;
const FRESH_FOR = 30 * 60_000;
const RETRY_AFTER = 60_000;
const PAGE = 200;
const MAX_PAGES = 15;

interface Options {
  fetch?: typeof fetch;
  now?: () => number;
  cacheFile?: string;
  url?: string;
  timeoutMs?: number;
}

interface FeedRecord {
  geometry: Area | null;
  properties: { fireid: number; t: string; farea: number };
}

interface Saved { fetchedAt: string; lastPass: string | null; fires: Fire[] }

const round = (c: unknown): unknown =>
  Array.isArray(c) ? c.map(round) : typeof c === "number" ? Math.round(c * 1e4) / 1e4 : c;

/** Reads NASA's near-real-time fire perimeters, keeps them for 30 minutes, and falls back to the last good result. */
export class FireFeed {
  private saved: Saved | null = null;
  private loadedFile = false;
  private failedAt = -Infinity;
  private running: Promise<FireResponse> | null = null;
  private readonly o: Required<Omit<Options, "cacheFile">> & { cacheFile?: string };

  constructor(o: Options = {}) {
    this.o = { fetch: o.fetch ?? fetch, now: o.now ?? Date.now, url: o.url ?? FEED_URL, timeoutMs: o.timeoutMs ?? 20_000, cacheFile: o.cacheFile };
  }

  get(): Promise<FireResponse> {
    this.running ??= this.load().finally(() => (this.running = null));
    return this.running;
  }

  private async load(): Promise<FireResponse> {
    const now = this.o.now();
    await this.readFile();
    if (this.saved && now - Date.parse(this.saved.fetchedAt) < FRESH_FOR) return { state: "live", ...this.saved };
    if (now - this.failedAt >= RETRY_AFTER) {
      try {
        this.saved = await this.fetchAll(now);
        this.failedAt = -Infinity;
        await this.writeFile();
        return { state: "live", ...this.saved };
      } catch (e) {
        this.failedAt = now;
        console.warn(`NASA feed call failed: ${e instanceof Error ? e.message : "unknown error"}`);
      }
    }
    return this.saved ? { state: "saved", ...this.saved } : { state: "unavailable", fetchedAt: null, lastPass: null, fires: [] };
  }

  private async fetchAll(now: number): Promise<Saved> {
    const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
    // NASA stamps passes in local time without a zone, so the window runs one day past now.
    const range = `${iso(now - 7 * DAY)}/${iso(now + DAY)}`;
    const records: FeedRecord[] = [];
    for (let i = 0; i < MAX_PAGES; i++) {
      const url = new URL(this.o.url);
      url.search = new URLSearchParams({
        bbox: CALIFORNIA_BOX, datetime: range, sortby: "-t", simplify: "0.001", limit: String(PAGE), offset: String(records.length), f: "geojson",
      }).toString();
      const res = await this.o.fetch(url, { signal: AbortSignal.timeout(this.o.timeoutMs), headers: { accept: "application/geo+json" } });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const body = (await res.json()) as { features?: FeedRecord[]; numberMatched?: number };
      if (!Array.isArray(body.features)) throw new Error("reply has no features list");
      records.push(...body.features);
      if (body.features.length === 0 || records.length >= (body.numberMatched ?? 0)) break;
    }
    const latest = new Map<string, Fire>();
    for (const { geometry, properties: p } of records) {
      if (!geometry || (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon")) continue;
      const id = String(p.fireid);
      if ((latest.get(id)?.pass ?? "") >= p.t) continue;
      latest.set(id, { id, pass: p.t, areaSqKm: Math.round(p.farea * 10) / 10, geometry: { ...geometry, coordinates: round(geometry.coordinates) } as Area });
    }
    const fires = [...latest.values()].sort((a, b) => b.pass.localeCompare(a.pass) || b.areaSqKm - a.areaSqKm);
    return { fetchedAt: new Date(now).toISOString(), lastPass: fires[0]?.pass ?? null, fires };
  }

  private async readFile() {
    if (this.loadedFile || !this.o.cacheFile) return;
    this.loadedFile = true;
    try {
      const s = JSON.parse(await readFile(this.o.cacheFile, "utf8")) as Saved;
      if (Array.isArray(s.fires) && !Number.isNaN(Date.parse(s.fetchedAt))) this.saved = s;
    } catch {
      // No saved result yet.
    }
  }

  private async writeFile() {
    if (!this.o.cacheFile) return;
    try {
      await mkdir(dirname(this.o.cacheFile), { recursive: true });
      await writeFile(this.o.cacheFile, JSON.stringify(this.saved));
    } catch {
      console.warn("Could not save the NASA result to disk. The app still holds it in memory.");
    }
  }
}
