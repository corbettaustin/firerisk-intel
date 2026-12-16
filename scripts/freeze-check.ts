// Compare the scores file with its published SHA-256 hash.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const actual = createHash("sha256").update(readFileSync("data/scores_v2.json")).digest("hex");
const published = readFileSync("data/scores_v2.sha256", "utf8").trim().split(/\s+/)[0];
console.log(`Published  ${published}\nThis file  ${actual}\n${actual === published ? "They match." : "They don't match."}`);
if (actual !== published) process.exitCode = 1;
