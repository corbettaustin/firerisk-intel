// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import type { FireResponse } from "../shared/types";

const live: FireResponse = { state: "live", fetchedAt: "2026-12-16T18:00:00.000Z", lastPass: "2026-12-16T00:00:00", fires: [] };
let fires: FireResponse | "down";
let aiMemo: boolean;

beforeEach(() => {
  fires = live;
  aiMemo = false;
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal("fetch", async (url: string) => {
    const json = (v: unknown) => ({ ok: true, json: async () => v });
    if (url.startsWith("/data/")) return json(JSON.parse(readFileSync(`.${url}`, "utf8")));
    if (url === "/api/meta") return json({ sha256: "ab".repeat(32), hashMatches: true, aiMemo });
    if (url === "/api/fires") { if (fires === "down") throw new Error("down"); return json(fires); }
    throw new Error(`unexpected ${url}`);
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function open(path: string, heading: RegExp) {
  window.history.pushState(null, "", path);
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: heading }, { timeout: 8000 });
}
const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

describe("portfolio check", () => {
  it("opens with the labeled sample and says how many ZIP codes need a closer look", async () => {
    await open("/", /of 40 ZIP codes need a closer look/);
    expect(screen.getByText("Sample portfolio, made-up values")).toBeTruthy();
    expect(rows()).toHaveLength(40);
  });

  it("filters by action and sorts by insured value", async () => {
    await open("/", /closer look/);
    fireEvent.click(screen.getByRole("button", { name: /^\s*\d+\s*Check/ }));
    expect(rows().length).toBeLessThan(40);
    for (const row of rows()) expect(within(row).getByText("Check")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Insured value/ }));
    const values = rows().map((r) => Number(within(r).getAllByRole("cell")[2]!.textContent!.replace(/\D/g, "")));
    expect(values).toEqual([...values].sort((a, b) => b - a));
  });

  it("explains a bad file and keeps the portfolio that was already there", async () => {
    await open("/", /closer look/);
    fireEvent.click(screen.getByRole("button", { name: "Check your own ZIP codes" }));
    fireEvent.change(screen.getByRole("textbox", { name: /paste/i }), { target: { value: "hello\nworld" } });
    fireEvent.click(screen.getByRole("button", { name: "Check these ZIP codes" }));
    expect(screen.getByRole("alert").textContent).toMatch(/Nothing was loaded.*Row 1/);
    expect(rows()).toHaveLength(40);
  });

  it("loads pasted ZIP codes and refers one it can't score", async () => {
    await open("/", /closer look/);
    fireEvent.click(screen.getByRole("button", { name: "Check your own ZIP codes" }));
    fireEvent.change(screen.getByRole("textbox", { name: /paste/i }), { target: { value: "zip,insured_value\n95969,1000000\n95352,500000" } });
    fireEvent.click(screen.getByRole("button", { name: "Check these ZIP codes" }));
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(screen.getByText("Can't score, refer")).toBeTruthy();
  });
});

describe("ZIP page", () => {
  it("shows the same band and action as the portfolio check", async () => {
    await open("/zip/95969", /95969/);
    expect(screen.getByText("Band 3 of 5")).toBeTruthy();
    expect(screen.getByText("Check")).toBeTruthy();
    expect(screen.getByText("$4,044,460,357")).toBeTruthy();
    expect(screen.getByText("−$257,650")).toBeTruthy();
  });

  it("never calls a ZIP code without data low risk", async () => {
    await open("/zip/95352", /95352/);
    expect(screen.getByText("Can't score, refer")).toBeTruthy();
    expect(document.body.textContent!.replaceAll("doesn't mean low risk", "")).not.toMatch(/\blow\b/i);
  });

  it("handles a ZIP code that isn't in the state file", async () => {
    await open("/zip/10001", /10001/);
    expect(screen.queryByText(/Band \d/)).toBeNull();
  });

  it("doesn't promise AI when the app has no key", async () => {
    await open("/zip/95969", /95969/);
    expect(await screen.findByText(/has no AI key/)).toBeTruthy();
    cleanup();
    aiMemo = true;
    await open("/zip/95969", /95969/);
    expect(await screen.findByText(/The AI writes the sentences/)).toBeTruthy();
  });
});

describe("moving between pages", () => {
  it("moves focus to the new page and changes the title", async () => {
    await open("/", /closer look/);
    expect(document.title).toBe("Portfolio check | FireRisk Intel");
    fireEvent.click(screen.getByRole("link", { name: "Evidence" }));
    await screen.findByRole("heading", { level: 1, name: /Evidence/ });
    expect(document.activeElement?.id).toBe("main");
    expect(document.title).toBe("Evidence and decisions | FireRisk Intel");
  });

  it("gives the skip link a target while data loads and when it fails", () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    render(<App />);
    expect(document.querySelectorAll("main#main")).toHaveLength(1);
  });

  it("says when a ZIP code is tied for the lowest expected loss", async () => {
    await open("/zip/90001", /90001/);
    expect(document.body.textContent).toMatch(/expected wildfire building loss at zero/);
    expect(screen.getByRole("img", { name: /Tied for the lowest/ })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/higher (here )?than (in )?\d+%/);
  });
});

describe("live fires", () => {
  it("says a day with no fires is normal", async () => {
    await open("/fires", /Live fires/);
    expect(await screen.findByText(/No tracked fires in California/)).toBeTruthy();
    expect(screen.getByText(/Dec 16, overnight pass/)).toBeTruthy();
  });

  it("says when the feed is unavailable, and doesn't report zero fires", async () => {
    fires = "down";
    await open("/fires", /Live fires/);
    expect(await screen.findByText("NASA feed unavailable.")).toBeTruthy();
    expect(screen.queryByText(/No tracked fires/)).toBeNull();
    expect(screen.getByRole("img", { name: /Map of California/ }).getAttribute("aria-label")).not.toMatch(/0 tracked fires/);
  });

  it("labels a saved result with its time", async () => {
    fires = { ...live, state: "saved" };
    await open("/fires", /Live fires/);
    expect((await screen.findByText(/last saved result/)).textContent).toMatch(/Dec 16, 2026/);
    expect(screen.getByText(/in the 7 days before that/)).toBeTruthy();
    expect(screen.queryByText(/in the last 7 days/)).toBeNull();
  });

  it("gives each zoom button its own name", async () => {
    const square = (x: number) => ({ type: "Polygon" as const, coordinates: [[[x, 39], [x + 0.1, 39], [x + 0.1, 39.1], [x, 39.1], [x, 39]]] });
    fires = { ...live, fires: [1, 2].map((n) => ({ id: String(n), pass: live.lastPass!, areaSqKm: n * 10, geometry: square(-122 + n / 2) })) } as FireResponse;
    await open("/fires", /Live fires/);
    const names = (await screen.findAllByRole("button", { name: /Zoom to/ })).map((b) => b.getAttribute("aria-label"));
    expect(new Set(names).size).toBe(2);
    expect(names[0]).toMatch(/near \d{5}/);
  });
});

describe("evidence", () => {
  it("shows failed tests beside passed ones", async () => {
    await open("/evidence", /Evidence and decisions/);
    const table = screen.getAllByRole("table")[0]!;
    expect(within(table).getAllByText(/Fail|Miss/)).toHaveLength(3);
    expect(within(table).getAllByText(/Pass$/)).toHaveLength(3);
  });

  it("shows how each test passed or failed, from the results files", async () => {
    await open("/evidence", /Evidence and decisions/);
    const text = document.body.textContent!;
    for (const n of ["0.73", "0.69", "283,567", "205,057", "27%", "70%"]) expect(text).toContain(n);
  });

  it("has no test result typed by hand in its code", () => {
    const code = readFileSync("src/EvidencePage.tsx", "utf8");
    const typed = code.match(/(?<![\w-])\$?\d+(?:\.\d+|,\d{3})+%?|\b\d+%/g) ?? [];
    // These are not results: what a coin flip scores, the width of every range, and a unit.
    expect(typed.filter((n) => !["0.5", "90%", "$1,000"].includes(n))).toEqual([]);
  });
});
