import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Runs a copy of the script in --dry-run mode with its own seed file. The copy
// lives under node_modules so that its imports resolve and linters skip it; no
// credentials are passed, so nothing can be written.
const ROOT = path.join(__dirname, "..");
let dir = "";

beforeAll(() => {
  dir = mkdtempSync(path.join(ROOT, "node_modules/.seed-test-"));
  mkdirSync(path.join(dir, "scripts"));
  mkdirSync(path.join(dir, "seed"));
  cpSync(path.join(ROOT, "scripts/seed-content.mjs"), path.join(dir, "scripts/seed-content.mjs"));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function dryRun(content: unknown) {
  writeFileSync(path.join(dir, "seed/content.json"), JSON.stringify(content));
  return spawnSync(process.execPath, [path.join(dir, "scripts/seed-content.mjs"), "--dry-run"], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, NODE_ENV: "test" },
  });
}
const video = (url: string) => dryRun({ videos: [{ id: "v1", title: "T", url }] }).status;

describe("seed script video addresses (BH-31)", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ?x=1",
  ])("accepts %s like the admin panel", (url) => expect(video(url)).toBe(0));

  it.each([
    "https://youtu.be/dQw4w9WgXcQQQ",
    "https://notyoutube.com/watch?v=dQw4w9WgXcQ",
  ])("refuses %s like the admin panel", (url) => expect(video(url)).toBe(1));
});
