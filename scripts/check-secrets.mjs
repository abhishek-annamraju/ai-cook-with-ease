#!/usr/bin/env node
// Blocks commits that contain API-key-looking strings. Runs on staged files (pre-commit) or the
// whole tree (`npm run secrets:check -- --all`). Never prints the matched value, only file:line.
import { execSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

const PATTERNS = [
  /sk-[A-Za-z0-9_-]{20,}/, // OpenAI / Anthropic / OpenRouter style
  /sk-ant-[A-Za-z0-9_-]{10,}/,
  /AIza[0-9A-Za-z_-]{30,}/, // Google API keys
  /ghp_[A-Za-z0-9]{30,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /postgres(ql)?:\/\/[^:\s]+:[^@\s]{6,}@/, // connection strings with passwords
];
const all = process.argv.includes("--all");
const files = execSync(all ? "git ls-files" : "git diff --cached --name-only --diff-filter=ACM", { encoding: "utf8" })
  .split("\n")
  .filter((f) => f && existsSync(f) && !f.startsWith("node_modules/") && f !== "package-lock.json" && f !== "scripts/check-secrets.mjs");

let bad = 0;
for (const f of files) {
  if (/\.(png|jpe?g|gif|webp|ico|woff2?)$/i.test(f)) continue;
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (PATTERNS.some((p) => p.test(line))) {
      console.error(`secret-guard: possible secret in ${f}:${i + 1} (value hidden)`);
      bad++;
    }
  });
  if (/(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".example")) {
    console.error(`secret-guard: refusing to commit env file ${f}`);
    bad++;
  }
}
if (bad) {
  console.error(`secret-guard: blocked ${bad} finding(s). Move keys to env vars / platform secrets.`);
  process.exit(1);
}
