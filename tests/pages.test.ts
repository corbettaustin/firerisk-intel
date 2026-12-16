import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import request from "supertest";
import { expect, test } from "vitest";
import { servePages } from "../server/app";

test("serves the app for any page address, even when the project sits in a dot folder", async () => {
  const root = join(mkdtempSync(join(tmpdir(), "pages-")), ".hidden", "app");
  mkdirSync(join(root, "dist/client"), { recursive: true });
  writeFileSync(join(root, "dist/client/index.html"), "<title>FireRisk Intel</title>");
  const app = express();
  servePages(root)(app);
  for (const path of ["/", "/zip/95969"]) {
    const res = await request(app).get(path);
    expect(res.status).toBe(200);
    expect(res.text).toContain("FireRisk Intel");
  }
});
