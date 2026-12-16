// Run the built app against a pretend NASA feed, to see how the live fire page handles trouble.
//   npm run try:feed -- empty   NASA answers with no fires
//   npm run try:feed -- down    NASA fails and nothing is saved
//   npm run try:feed -- saved   NASA fails and a two-hour-old result is saved
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const mode = process.argv[2];
if (!["empty", "down", "saved"].includes(mode)) throw new Error("Choose empty, down, or saved.");

const cache = mkdtempSync(join(tmpdir(), "firerisk-"));
if (mode === "saved") {
  const square = [[[-122.05, 38.95], [-121.95, 38.95], [-121.95, 39.05], [-122.05, 39.05], [-122.05, 38.95]]];
  const pass = `${new Date().toISOString().slice(0, 10)}T00:00:00`;
  writeFileSync(join(cache, "fires.json"), JSON.stringify({
    fetchedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(), lastPass: pass, unreadable: 0,
    fires: [{ id: "made-up-fire", pass, areaSqKm: 12, geometry: { type: "Polygon", coordinates: square } }],
  }));
}
const feed = createServer((_req, res) => {
  res.statusCode = mode === "empty" ? 200 : 503;
  res.end(mode === "empty" ? '{"type":"FeatureCollection","numberMatched":0,"features":[]}' : "down");
});
feed.listen(0, "127.0.0.1", () => {
  const app = spawn(process.execPath, ["dist/server.js"], {
    cwd: join(import.meta.dirname, ".."), stdio: "inherit", env: { PORT: "5001", ...process.env, CACHE_DIR: cache, FIRE_FEED_URL: `http://127.0.0.1:${feed.address().port}/` },
  });
  app.on("exit", (code) => process.exit(code ?? 0));
});
