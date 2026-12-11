#!/usr/bin/env python3
"""
Speech layer B fixtures: spoken commands (OpenAI text to speech, a synthetic voice, never a real person) and
synthetic kitchen noise, mixed at a measured signal-to-noise ratio.

  python3 scripts/speech/make_fixtures.py            # makes eval/speech/fixtures/{clean,mix}/*.wav
  python3 scripts/speech/make_fixtures.py --no-tts   # only re-mixes from the committed clean clips

Clean clips are committed (small); the noise mixes are rebuilt from a fixed seed and are not committed.
The API key comes from OPENAI_API_KEY in the environment and is never printed or written anywhere.
Needs numpy and ffmpeg.
"""
import json
import os
import subprocess
import sys
import tempfile
import urllib.request
import wave
from pathlib import Path

import numpy as np

SR = 16_000
ROOT = Path(__file__).resolve().parents[2] / "eval" / "speech" / "fixtures"
CLEAN, MIX = ROOT / "clean", ROOT / "mix"
SNRS = [20, 10, 5]  # dB; plus "clean"

# id, words, expected app action, voice, nex said it a moment ago (self-voice test)
COMMANDS = [
    ("next-step", "next step", "next", "alloy", None),
    ("how-much-salt", "how much salt do I add?", "howMuch:salt", "verse", None),
    ("timer-5", "set 5 minute timer", "timerAdd:5", "coral", None),
    ("agla-step", "agla step", "next", "ash", None),
    ("go-back", "go back", "back", "sage", None),
    (
        "nex-self",
        "Heat two tablespoons of ghee in a pan and add the cumin seeds.",
        "none",
        "nova",
        "Step 6. Heat two tablespoons of ghee in a pan and add the cumin seeds. It's ready when they splutter.",
    ),
]


def tts(text: str, voice: str, out: Path) -> None:
    key = os.environ.get("OPENAI_API_KEY") or "proxy-injected"
    body = json.dumps({
        "model": "gpt-4o-mini-tts",
        "voice": voice,
        "input": text,
        "instructions": "A home cook in an Indian kitchen talking to a cooking app. Natural, not slow.",
        "response_format": "wav",
    }).encode()
    req = urllib.request.Request("https://api.openai.com/v1/audio/speech", data=body, method="POST",
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r, tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
        f.write(r.read())
        raw = f.name
    # 16 kHz mono 16-bit, the format the app's microphone path sends.
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", raw, "-ac", "1", "-ar", str(SR), "-sample_fmt", "s16", str(out)], check=True)
    os.unlink(raw)


def read(p: Path) -> np.ndarray:
    with wave.open(str(p)) as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768


def write(p: Path, x: np.ndarray) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(p), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


def kitchen_noise(seconds: float, seed: int) -> np.ndarray:
    """Exhaust fan (brown noise + 100/150 Hz hum), pressure-cooker hiss bursts, utensil clatter. Synthetic."""
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    brown = np.cumsum(rng.normal(0, 1, n))
    brown -= np.convolve(brown, np.ones(4000) / 4000, mode="same")  # keep it from drifting
    fan = brown / (np.abs(brown).max() + 1e-9) * 0.5 + 0.15 * np.sin(2 * np.pi * 100 * t) + 0.08 * np.sin(2 * np.pi * 150 * t)
    hiss = np.diff(rng.normal(0, 1, n + 1))  # crude high-pass white noise
    env = np.zeros(n)
    for start in rng.uniform(0, max(seconds - 2, 0.1), size=max(1, int(seconds / 8))):
        a, b = int(start * SR), int(min(seconds, start + rng.uniform(1, 2.5)) * SR)
        env[a:b] = np.hanning(b - a)
    clatter = np.zeros(n)
    for start in rng.uniform(0, seconds, size=int(seconds * 0.8)):
        a = int(start * SR)
        k = np.arange(min(1600, n - a))
        clatter[a:a + len(k)] += rng.uniform(0.3, 1) * np.exp(-k / 180) * np.sin(2 * np.pi * rng.uniform(2000, 5000) * k / SR)
    x = fan + 0.35 * env * hiss + 0.6 * clatter
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-9)  # unit RMS


def active_rms(x: np.ndarray) -> float:
    frames = x[: len(x) // 320 * 320].reshape(-1, 320)
    r = np.sqrt((frames ** 2).mean(axis=1))
    loud = r[r > r.max() * 0.1]
    return float(np.sqrt((loud ** 2).mean()))


def main() -> None:
    no_tts = "--no-tts" in sys.argv
    CLEAN.mkdir(parents=True, exist_ok=True)
    manifest = []
    for i, (cid, text, expected, voice, nex) in enumerate(COMMANDS):
        clean = CLEAN / f"{cid}.wav"
        if not clean.exists():
            if no_tts:
                sys.exit(f"missing {clean.name}; run without --no-tts")
            tts(text, voice, clean)
        speech = read(clean)
        # The speech starts 1 s in, then 11 s of room: long enough that a looping fake mic doesn't repeat it in the test window.
        lead, total = SR, SR * 12
        bed = kitchen_noise(total / SR, seed=100 + i)
        placed = np.zeros(total)
        placed[lead:lead + len(speech)] = speech[: total - lead]
        write(MIX / f"{cid}__clean.wav", placed)
        s_rms = active_rms(speech)
        for snr in SNRS:
            noise = bed * s_rms / (10 ** (snr / 20))
            write(MIX / f"{cid}__{snr}db.wav", placed + noise)
        manifest.append({"id": cid, "text": text, "expected": expected, "nexJustSaid": nex, "speechStart": 1.0, "speechSeconds": round(len(speech) / SR, 2)})
    # Noise bursts with nobody speaking, at the same levels as the mixes: speech to text tends to "hear" recipe
    # words in these; the app must do nothing.
    ref = active_rms(read(CLEAN / "next-step.wav"))
    for k in range(3):
        burst = kitchen_noise(4, seed=500 + k)
        for level, snr in [("clean", 30), *[(f"{d}db", d) for d in SNRS]]:
            write(MIX / f"noise-burst-{k + 1}__{level}.wav", burst * ref / (10 ** (snr / 20)))
        manifest.append({"id": f"noise-burst-{k + 1}", "text": "", "expected": "none", "nexJustSaid": None, "speechStart": 0.5, "speechSeconds": 2.5})
    # 30 s of kitchen noise and nobody speaking: must trigger nothing and send nothing.
    write(MIX / "noise-only-30s.wav", kitchen_noise(30, seed=7) * 0.1)
    (ROOT / "manifest.json").write_text(json.dumps({"sampleRate": SR, "snrDb": SNRS, "fixtures": manifest}, indent=2) + "\n")
    print(f"{len(manifest)} commands × clean + {len(SNRS)} noise levels, and noise-only-30s → {MIX.relative_to(ROOT.parents[2])}")


if __name__ == "__main__":
    main()
