#!/usr/bin/env node
/**
 * Speech layer B: the synthetic audio fixtures through the app's real hearing path (OpenAI speech to text →
 * on-device rules → AI intent when handed over), on a running app. Results are saved with the /test tab's speech.
 *
 *   python3 scripts/speech/make_fixtures.py          # once: builds the noise mixes
 *   EVAL_BASE=https://your-app.vercel.app ADMIN_PASSKEY=… node scripts/speech/layer-b.mjs          # shows the estimate
 *   EVAL_BASE=… ADMIN_PASSKEY=… node scripts/speech/layer-b.mjs --yes                               # runs it
 *   … --reduced   # 5 commands × clean / 10 dB only
 *
 * The passkey is read from the environment and only sent in the x-admin-passkey header; it is never printed.
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../eval/speech/fixtures");
const BASE = (process.env.EVAL_BASE || "http://localhost:3000").replace(/\/$/, "");
const KEY = process.env.ADMIN_PASSKEY || process.env.EVAL_PASSKEY || "";
const yes = process.argv.includes("--yes");
const reduced = process.argv.includes("--reduced");
const STT_USD_PER_MIN = 0.006; // gpt-4o-transcribe, config/pricing.ts
const SR = 16000;

if (!KEY) {
  console.error("Set ADMIN_PASSKEY (or EVAL_PASSKEY) in the environment.");
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(join(ROOT, "manifest.json"), "utf8"));
const noises = reduced ? ["clean", "10db"] : ["clean", ...manifest.snrDb.map((d) => `${d}db`)];
const fixtures = reduced ? manifest.fixtures.filter((f) => f.expected !== "none").slice(0, 5) : manifest.fixtures;

/** The speech window the app's voice detector would send: 0.4 s before (its pre-roll) to 0.6 s after. */
function window(file, f) {
  const buf = readFileSync(file);
  const data = buf.subarray(44);
  const a = Math.max(0, Math.round((f.speechStart - 0.4) * SR)) * 2;
  const b = Math.min(data.length, Math.round((f.speechStart + f.speechSeconds + 0.6) * SR) * 2);
  const pcm = data.subarray(a, b);
  const head = Buffer.from(buf.subarray(0, 44));
  head.writeUInt32LE(36 + pcm.length, 4);
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

const jobs = [];
for (const f of fixtures)
  for (const n of noises) {
    const file = join(ROOT, "mix", `${f.id}__${n}.wav`);
    if (!existsSync(file)) {
      console.error(`Missing ${file}. Run: python3 scripts/speech/make_fixtures.py --no-tts`);
      process.exit(1);
    }
    jobs.push({ f, n, wav: window(file, f) });
  }

const seconds = jobs.reduce((s, j) => s + (j.wav.length - 44) / (SR * 2), 0);
const estimate = (seconds / 60) * STT_USD_PER_MIN + jobs.length * 0.0005;
console.log(`${jobs.length} clips (${fixtures.length} phrases × ${noises.join(", ")}), ${seconds.toFixed(0)} s of audio → about $${estimate.toFixed(4)} on ${BASE}`);
if (!yes) {
  console.log("Nothing sent. Add --yes to run it.");
  process.exit(0);
}

const runId = `speechb${Date.now()}`;
const rows = [];
for (const j of jobs) {
  const form = new FormData();
  form.set("audio", new Blob([j.wav], { type: "audio/wav" }), "clip.wav");
  form.set("fixture", j.f.id);
  form.set("noise", j.n);
  form.set("expected", j.f.expected);
  if (j.f.nexJustSaid) form.set("nexJustSaid", j.f.nexJustSaid);
  form.set("runId", runId);
  form.set("confirm", "true");
  const res = await fetch(`${BASE}/api/eval/speech`, { method: "POST", headers: { "x-admin-passkey": KEY }, body: form });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Stopped: ${out.error || res.status}`);
    break;
  }
  rows.push(out.row);
  console.log(`${out.row.intentOk ? "✓" : "✗"} ${j.f.id.padEnd(14)} ${j.n.padEnd(6)} heard “${out.row.heard}” → ${out.row.actual}  (${out.row.ms} ms, $${out.row.costUsd.toFixed(5)})`);
}

// Save with the rest of the speech results (keeps layer A and the browser run).
const cur = await (await fetch(`${BASE}/api/eval/results`, { headers: { "x-admin-passkey": KEY } })).json();
const speech = cur.speech ?? { ranAt: new Date().toISOString(), layerA: { total: 0, correct: 0, falseTriggers: 0, negatives: 0, ruleShare: 0, medianRuleMs: null, medianAiMs: null, aiCostUsd: 0, rows: [] } };
speech.layerB = {
  ...(speech.layerB ?? {}),
  ranAt: new Date().toISOString(),
  note: `${reduced ? "Reduced: 5 commands × clean / 10 dB. " : ""}Synthetic voices (OpenAI text to speech) and synthetic kitchen noise (fan hum, cooker hiss, clatter) mixed at ${noises.filter((n) => n !== "clean").join(", ")} SNR, sent through the real speech-to-text and voice router. Not real recordings: on-phone checks are in the manual checklist.`,
  rows,
};
const put = await fetch(`${BASE}/api/eval/results`, { method: "PUT", headers: { "x-admin-passkey": KEY, "content-type": "application/json" }, body: JSON.stringify({ kind: "speech", value: speech }) });
const by = (n) => rows.filter((r) => r.noise === n);
for (const n of noises) console.log(`${n.padEnd(6)} ${by(n).filter((r) => r.intentOk).length}/${by(n).length} right`);
console.log(`Spent $${rows.reduce((s, r) => s + r.costUsd, 0).toFixed(4)} · saved: ${put.ok ? "yes" : `no (${put.status})`}`);
