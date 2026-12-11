# Cook with nex

Paste a recipe video link. Get a recipe you can actually cook from, with **nex** — a friendly cooking companion — beside you.

Cook with nex turns a YouTube cooking video (or pasted text, a blog link, or a photo of a recipe) into step-by-step cooking notes. Every quantity says where it came from. Cook mode reads each step aloud and listens for Hinglish commands ("agla", "dobara", "kitna jeera?").

**nex** has 75 expressions (`public/nex/`) and picks the one that fits the moment: each cooking technique, timers, mistakes, chat replies, celebrations. See `lib/nex.ts`.

**v0.1**, built for the Circle Health take-home (Senior PM – Agentic Care).

## Try it without any keys: `/demo`

Open **`/demo`** to try the whole app without importing anything. Everything except voice understanding works with no AI calls; understanding what you *say* uses the cheap AI even in the demo (about $0.0001 a phrase, and only for phrases the on-device rules can't place). It pre-loads on your device:
- 4 sample recipes, plus ratings, notes, a 3-day streak and one recipe left half-cooked.
- Imports that play the real progress flow: a recipe video, an unclear video (low confidence) and a food vlog (refused).
- Rule-based answers from Ask nex, Help! and "Make it my way".
- Pre-written Hindi steps for the cook page, and sample numbers on the cost dashboard.

"Take the tour" walks through each screen. "Exit demo" removes the sample data and leaves your own recipes alone. The samples were written for this app and are built with the same code as real imports (`lib/demo.ts`, `lib/demo-canned.ts`).

## What works in v0.1

| | |
|---|---|
| **Import** | YouTube links (incl. Shorts): captions + description first, video understanding with Gemini when a key is set. Also blog links (JSON-LD), pasted text, and photos/screenshots. PWA share target, so you can share from the YouTube app. |
| **A guided recipe, in four stages** | **1 Overview** (what it is, time, servings, diet, anything to start ahead) → **2 Ingredients** (checklist, units, tap any amount for proof) → **3 Prepare** (soak, chop, measure, line up the tadka, with timers) → **4 Cook**. Information appears when it's needed, Back works everywhere, and the app remembers where you stopped. Every quantity shows where it came from: *creator said* ✓, *by eye* or *estimate* ≈, *not stated* ?. Non-cooking videos are refused. No creator, no recipe. |
| **Numbers by code, not AI** | The AI writes down words exactly as said ("dedh katori"). `lib/units` turns them into numbers, scales servings, converts katori/cup/grams (only with a cited density) and shows both °C/°F. |
| **Personal versions** | Less oil, healthier, less spicy, vrat, Jain, no onion-garlic, restaurant-style, ghar-ka, "abroad" swaps, returned as a diff over the original. |
| **Cook mode** | One step per screen with big text and huge tap zones. Read-aloud with captions, hands-free voice commands, several adjustable timers, whistle counter, screen kept on, auto-resume plus a "welcome back" recap, tadka order card, animated doneness cues, Ask nex, 🆘 rescue. |
| **Cook for my cook** | A no-login `/helper/:id` page in Hindi or English, with picture ingredients and each step read aloud. Numbers are masked during translation so they can't change. |
| **My recipes** | On-device library: search in any spelling/language, "what can I cook with what I have", ratings, notes, cooked-it streak. |
| **Ops** | Per-recipe AI cost tracking + `/admin/costs`, rate limits + daily quota, creator `/takedown`, privacy/terms, secrets pre-commit hook. |

## Run it

```bash
npm install
```

```bash
cp .env.local.example .env.local   # add at least one AI key (see below)
```

```bash
npm run dev
```

Keys (env vars only, never commit them):

| Variable | Needed for |
|---|---|
| `ANTHROPIC_API_KEY` and/or `OPENAI_API_KEY` | Text work: extraction from captions/text/photos, nex's chat, modifiers, translation. Either one works; the other is used as a fallback. |
| `GEMINI_API_KEY` | Optional. Watches the video itself (frames + audio). Without it, YouTube imports use captions + description only and say so. |
| `OPENROUTER_API_KEY` | Planned for the final deployment (adapter in place, set `AI_TEXT_PROVIDER=openrouter`). |
| `DATABASE_URL` | Optional Postgres (Neon). Without it, a per-instance in-memory cache is used. |
| `ADMIN_PASSKEY` | `/admin/costs` and the eval runner. |

Model names also come from env (`CLAUDE_MODEL`, `OPENAI_MODEL`, …). See `.env.local.example`.

## Checks

```bash
npm run lint && npm run typecheck && npm test
```

**Evaluation (`/test`, admin only).** Open `/test`, enter the admin passkey, press **Start testing**: one estimate and confirm, then the 5 golden videos + 1 refusal through the real pipeline, a cached re-run, a scripted cook session and 74 voice phrases, all under one budget (`EVAL_MAX_USD`, default $1). The KPIs sit on top. The same from the command line (writes `eval/results.md` and `eval/results.json`):

```bash
EVAL_BASE=https://your-app.vercel.app ADMIN_PASSKEY=… npm run eval -- --yes
```

Audio tests (synthetic voices from OpenAI text to speech, never real people; synthetic kitchen noise mixed at 20/10/5 dB; clean clips in `eval/speech/fixtures/clean`, mixes rebuilt by `python3 scripts/speech/make_fixtures.py --no-tts`):

```bash
EVAL_BASE=… ADMIN_PASSKEY=… npm run eval:speech-audio -- --yes
```

```bash
EVAL_BASE=… ADMIN_PASSKEY=… npm run eval:speech-mic -- --yes
```

The pre-commit hook (`.githooks/pre-commit`, enabled with `git config core.hooksPath .githooks`) blocks anything that looks like a key (`sk-…`, `AIza…`, private keys, `.env` files).

## Docs

- [`docs/WRITEUP.md`](docs/WRITEUP.md): one-page write-up
- [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md): how it was built, AI moments
- [`docs/DECISIONS.md`](docs/DECISIONS.md) · [`docs/NOT_BUILT.md`](docs/NOT_BUILT.md) · [`docs/RISKS.md`](docs/RISKS.md) · [`docs/COST.md`](docs/COST.md) · [`docs/THIRD_PARTY.md`](docs/THIRD_PARTY.md)
- [`eval/results.md`](eval/results.md): accuracy scores

## Layout

```
app/            routes (App Router) + API routes
components/     UI (recipe card, cook mode, helper, library, settings)
lib/ai/         provider adapter (Claude / OpenAI / Gemini / OpenRouter), versioned prompts, cost tracking
lib/extract/    import pipeline (YouTube, web, text, photo)
lib/recipe/     build recipe from AI output, diet, confidence, modifiers
lib/units/      quantity parsing + conversion (all numbers live here)
data/           units, densities (USDA-cited), vague measures, glossary, swaps, festivals
eval/           eval cases, scorer, runner, results
```
