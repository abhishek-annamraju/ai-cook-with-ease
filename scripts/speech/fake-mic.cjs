#!/usr/bin/env node
/**
 * Speech layer B in a real browser: Chromium's fake microphone plays a fixture into the real cook page (hands-free,
 * OpenAI hearing). We count what the page sends to /api/stt and what it did with it. Plus 30 s of kitchen noise
 * with nobody talking: it should send nothing and trigger nothing.
 *
 *   python3 scripts/speech/make_fixtures.py --no-tts
 *   EVAL_BASE=http://localhost:3000 ADMIN_PASSKEY=… node scripts/speech/fake-mic.cjs [--recipe demo] [--yes]
 *
 * Uses the Playwright that is already installed (no new dependency). Without --yes it only shows the estimate.
 */
const { chromium } = require("playwright");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const ROOT = join(__dirname, "../../eval/speech/fixtures");
const BASE = (process.env.EVAL_BASE || "http://localhost:3000").replace(/\/$/, "");
const KEY = process.env.ADMIN_PASSKEY || process.env.EVAL_PASSKEY || "";
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const RECIPE = arg("--recipe", "demo");
const yes = process.argv.includes("--yes");
const LISTEN_MS = 9000;
const manifest = JSON.parse(readFileSync(join(ROOT, "manifest.json"), "utf8"));
// Navigation commands: their effect is visible on the page (the step number changes).
const PICK = manifest.fixtures.filter((f) => ["next", "back"].includes(f.expected));
const NOISES = ["clean", "10db"];
/** What came back for one clip, and whether the page drops it (unsure or an echo of the prompt). */
const said = (x) => (x.error ? `error: ${x.error}` : `${x.text || "(nothing)"}${x.confidence != null ? ` @${x.confidence}` : ""}${x.echo || (x.confidence != null && x.confidence < 0.6) ? " [dropped]" : ""}`);

async function listen(file, ms, { startAtStep } = {}) {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${file}`, "--autoplay-policy=no-user-gesture-required"] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["microphone"] });
  await ctx.addInitScript(() => {
    localStorage.setItem("gk-prefs", JSON.stringify({ state: { onboarded: true, cookCoachSeen: true, handsFree: true, voiceOn: false }, version: 2 }));
  });
  const p = await ctx.newPage();
  const stt = [];
  p.on("response", async (r) => {
    if (r.url().includes("/api/stt") && r.request().method() === "POST") stt.push(await r.json().catch(() => ({})));
  });
  await p.goto(`${BASE}/r/${RECIPE}/cook`, { waitUntil: "networkidle" });
  // The cook page waits for a tap ("Let's cook") before it may open the microphone, like on a phone.
  const go = p.getByRole("button", { name: /let.s cook/i });
  if (await go.isVisible().catch(() => false)) await go.click();
  // "go back" needs somewhere to go back from: one tap on Next before the clip's speech starts (1 s in).
  if (startAtStep === 2) await p.locator('[data-tour="cook-next"]').click();
  await p.waitForTimeout(300);
  const stepOf = async () => {
    const t = await p.locator("body").innerText();
    const m = t.match(/Step\s+(\d+)\s*(?:of|\/)\s*(\d+)/i);
    return m ? Number(m[1]) : null;
  };
  const before = await stepOf();
  await p.waitForTimeout(ms);
  const after = await stepOf();
  await b.close();
  return { before, after, stt };
}

(async () => {
  if (!KEY) console.warn("(No ADMIN_PASSKEY: results are printed but not saved to the /test tab.)");
  const clips = PICK.length * NOISES.length;
  console.log(`${clips} browser runs × ${LISTEN_MS / 1000} s + one 30 s noise-only run on ${BASE}/r/${RECIPE}/cook → about $${(clips * 0.0004 + 0.002).toFixed(4)} of speech to text`);
  if (!yes) return console.log("Nothing run. Add --yes to run it.");

  const rows = [];
  for (const f of PICK)
    for (const n of NOISES) {
      // "back" needs somewhere to go back from: start on step 2.
      const r = await listen(join(ROOT, "mix", `${f.id}__${n}.wav`), LISTEN_MS, { startAtStep: f.expected === "back" ? 2 : undefined });
      const moved = r.before != null && r.after != null ? r.after - r.before : null;
      const ok = f.expected === "next" ? moved === 1 : moved === -1;
      const heard = r.stt.map(said);
      rows.push({ fixture: f.id, noise: n, expected: f.expected, sttCalls: r.stt.length, heard, result: `step ${r.before} → ${r.after}`, ok });
      console.log(`${ok ? "✓" : "✗"} ${f.id.padEnd(10)} ${n.padEnd(6)} sent ${r.stt.length} clip(s), heard ${JSON.stringify(heard)}, step ${r.before} → ${r.after}`);
    }

  const quiet = await listen(join(ROOT, "mix", "noise-only-30s.wav"), 30000);
  const noiseOnly = { seconds: 30, sttCalls: quiet.stt.length, triggers: quiet.before === quiet.after ? 0 : 1 };
  console.log(`${noiseOnly.sttCalls === 0 && noiseOnly.triggers === 0 ? "✓" : "✗"} noise only, 30 s: sent ${noiseOnly.sttCalls} clip(s) (heard ${JSON.stringify(quiet.stt.map(said))}), step ${quiet.before} → ${quiet.after}`);

  if (KEY) {
    const cur = await (await fetch(`${BASE}/api/eval/results`, { headers: { "x-admin-passkey": KEY } })).json();
    const speech = cur.speech ?? { ranAt: new Date().toISOString(), layerA: { total: 0, correct: 0, falseTriggers: 0, negatives: 0, ruleShare: 0, medianRuleMs: null, medianAiMs: null, aiCostUsd: 0, rows: [] } };
    speech.layerB = { note: "Browser run only.", rows: [], ...(speech.layerB ?? {}), browser: { ranAt: new Date().toISOString(), rows, noiseOnly } };
    const put = await fetch(`${BASE}/api/eval/results`, { method: "PUT", headers: { "x-admin-passkey": KEY, "content-type": "application/json" }, body: JSON.stringify({ kind: "speech", value: speech }) });
    console.log(`saved: ${put.ok ? "yes" : put.status}`);
  }
})();
