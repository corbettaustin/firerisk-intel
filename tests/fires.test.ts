import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FireFeed } from "../server/fires";

const box = { type: "Polygon", coordinates: [[[-121, 39], [-120.9, 39], [-120.9, 39.1], [-121, 39]]] };
const record = (fireid: number, t: string, farea: number) => ({ type: "Feature", geometry: box, properties: { fireid, t, farea } });
const page = (features: unknown[], matched = features.length) =>
  new Response(JSON.stringify({ type: "FeatureCollection", numberMatched: matched, features }), { status: 200 });

const T0 = Date.parse("2026-12-16T20:00:00Z");
const MIN = 60_000;

function feed(replies: (() => Response | Promise<Response>)[], dir = mkdtempSync(join(tmpdir(), "fires-"))) {
  const urls: URL[] = [];
  let now = T0;
  const f = new FireFeed({
    cacheFile: join(dir, "fires.json"),
    now: () => now,
    fetch: async (url) => {
      urls.push(new URL(String(url)));
      const next = replies.shift();
      if (!next) throw new Error("no reply left");
      return next();
    },
  });
  return { f, urls, dir, wait: (ms: number) => (now += ms) };
}

describe("FireFeed", () => {
  it("asks for California and the last 7 days", async () => {
    const { f, urls } = feed([() => page([])]);
    await f.get();
    expect(urls[0]!.pathname).toBe("/api/features/collections/public.eis_fire_lf_perimeter_nrt/items");
    expect(urls[0]!.searchParams.get("bbox")).toBe("-124.6,32.4,-114.1,42.1");
    expect(urls[0]!.searchParams.get("datetime")).toBe("2026-12-09T20:00:00Z/2026-12-17T20:00:00Z");
  });

  it("keeps the latest record for each fire", async () => {
    const { f } = feed([() => page([
      record(1, "2026-12-15T00:00:00", 4), record(1, "2026-12-16T00:00:00", 6), record(1, "2026-12-15T12:00:00", 5),
      record(2, "2026-12-14T12:00:00", 9),
    ])]);
    const r = await f.get();
    expect(r.state).toBe("live");
    expect(r.fires.map((x) => [x.id, x.pass, x.areaSqKm])).toEqual([["1", "2026-12-16T00:00:00", 6], ["2", "2026-12-14T12:00:00", 9]]);
    expect(r.lastPass).toBe("2026-12-16T00:00:00");
    expect(r.fetchedAt).toBe("2026-12-16T20:00:00.000Z");
  });

  it("reads every page", async () => {
    const { f, urls } = feed([() => page([record(1, "2026-12-16T00:00:00", 6)], 2), () => page([record(2, "2026-12-16T00:00:00", 3)], 2)]);
    expect((await f.get()).fires).toHaveLength(2);
    expect(urls[1]!.searchParams.get("offset")).toBe("1");
  });

  it("treats a day with no fires as a normal live result", async () => {
    const r = await feed([() => page([])]).f.get();
    expect(r).toMatchObject({ state: "live", fires: [], lastPass: null });
  });

  it("calls NASA once in 30 minutes, even when visitors arrive together", async () => {
    const { f, urls, wait } = feed([() => page([]), () => page([])]);
    await Promise.all([f.get(), f.get(), f.get()]);
    wait(29 * MIN);
    await f.get();
    expect(urls).toHaveLength(1);
    wait(2 * MIN);
    await f.get();
    expect(urls).toHaveLength(2);
  });

  it("shows the saved result with its original time when a later call fails", async () => {
    const { f, wait } = feed([() => page([record(1, "2026-12-16T00:00:00", 6)]), () => new Response("busy", { status: 503 })]);
    await f.get();
    wait(31 * MIN);
    const r = await f.get();
    expect(r).toMatchObject({ state: "saved", fetchedAt: "2026-12-16T20:00:00.000Z" });
    expect(r.fires).toHaveLength(1);
  });

  it("finds the saved result after a restart", async () => {
    const a = feed([() => page([record(1, "2026-12-16T00:00:00", 6)])]);
    await a.f.get();
    const b = feed([() => Promise.reject(new Error("offline"))], a.dir);
    b.wait(60 * MIN);
    expect(await b.f.get()).toMatchObject({ state: "saved", fires: [{ id: "1" }] });
  });

  it("says unavailable when the call fails and nothing is saved", async () => {
    expect(await feed([() => Promise.reject(new Error("offline"))]).f.get())
      .toEqual({ state: "unavailable", fetchedAt: null, lastPass: null, unreadable: 0, fires: [] });
  });

  it("treats a reply in the wrong shape as a failure, not as no fires", async () => {
    expect((await feed([() => new Response("<html>maintenance</html>")]).f.get()).state).toBe("unavailable");
    expect((await feed([() => new Response(JSON.stringify({ detail: "error" }))]).f.get()).state).toBe("unavailable");
  });

  it.each([
    ["an empty page before the last record", [() => page([record(1, "2026-12-16T00:00:00", 6)], 3), () => page([], 3)]],
    ["more pages than the app will read", Array.from({ length: 60 }, (_, i) => () => page([record(i, "2026-12-16T00:00:00", 6)], 5000))],
  ])("treats a partial result as a failure: %s", async (_, replies) => {
    expect((await feed(replies).f.get()).state).toBe("unavailable");
  });

  it("doesn't believe a total that shrinks between pages", async () => {
    const some = [1, 2, 3].map((n) => record(n, "2026-12-16T00:00:00", 6));
    expect((await feed([() => page(some, 6), () => page([], 0)]).f.get()).state).toBe("unavailable");
  });

  it("treats a reply as a failure when none of its records can be read", async () => {
    expect((await feed([() => page([{ ...record(1, "2026-12-16T00:00:00", 6), geometry: null }])]).f.get()).state).toBe("unavailable");
  });

  it("keeps the last complete result when a later one is partial", async () => {
    const { f, wait } = feed([
      () => page([record(1, "2026-12-16T00:00:00", 6), record(2, "2026-12-16T00:00:00", 6)]),
      () => page([record(1, "2026-12-16T12:00:00", 7)], 2), () => page([], 2),
    ]);
    await f.get();
    wait(31 * MIN);
    const r = await f.get();
    expect(r.state).toBe("saved");
    expect(r.fires).toHaveLength(2);
  });

  it("reads on when NASA leaves out the total", async () => {
    const bare = (features: unknown[]) => () => new Response(JSON.stringify({ features }));
    const full = Array.from({ length: 200 }, (_, i) => record(i, "2026-12-16T00:00:00", 6));
    const { f, urls } = feed([bare(full), bare([record(900, "2026-12-16T00:00:00", 6)])]);
    expect((await f.get()).fires).toHaveLength(201);
    expect(urls).toHaveLength(2);
  });

  it("leaves out a record it can't draw, counts it, and keeps the fire's older outline", async () => {
    const broken = (id: number, over: object) => ({ ...record(id, "2026-12-16T00:00:00", 6), ...over });
    const poly = (coordinates: unknown) => ({ geometry: { type: "Polygon", coordinates } });
    const { f } = feed([() => page([
      broken(1, poly([])), broken(2, poly([[]])), broken(3, poly([[[-121, 39], [null, 39], [-120.9, 39.1], [-121, 39]]])),
      broken(4, { geometry: null }), broken(5, { properties: { fireid: 5, t: "soon", farea: 3 } }), broken(6, { properties: { fireid: 6, t: "2026-12-16T00:00:00", farea: null } }),
      broken(7, poly([])), record(7, "2026-12-15T00:00:00", 4), null,
    ])]);
    const r = await f.get();
    expect(r.fires.map((x) => [x.id, x.pass])).toEqual([["7", "2026-12-15T00:00:00"]]);
    expect(r.unreadable).toBe(8);
  });

  it("ignores a saved file it can't draw", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fires-"));
    writeFileSync(join(dir, "fires.json"), JSON.stringify({ fetchedAt: "2026-12-16T19:59:00Z", lastPass: null, unreadable: 0, fires: [{ id: "1", pass: "2026-12-16T00:00:00", areaSqKm: 1, geometry: { type: "Polygon", coordinates: [] } }] }));
    expect((await feed([() => Promise.reject(new Error("offline"))], dir).f.get()).state).toBe("unavailable");
  });

  it("waits a minute before it tries a failed feed again", async () => {
    const { f, urls, wait } = feed([() => Promise.reject(new Error("offline")), () => page([])]);
    await f.get();
    await f.get();
    expect(urls).toHaveLength(1);
    wait(61_000);
    expect((await f.get()).state).toBe("live");
  });
});
