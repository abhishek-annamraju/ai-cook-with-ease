# Cost per recipe

Every AI call is logged with feature, prompt version, model, tokens, USD and latency (`lib/ai/cost.ts`). The live view is at `/admin/costs`. Prices are in `lib/ai/pricing.ts` and can be overridden with `PRICING_JSON`.

## Cost mix in the admin (`/admin/costs` → Activity mix)

Every AI call is tagged with what the cook was doing, and questions to nex also record whether they were asked **by voice or typed**. The dashboard shows:

- **Where the money goes:** one bar and table across recipe parsing, Q&A by voice, Q&A typed, Help!, personal versions and translation (`lib/costMix.ts`, tested).
- **Average per question:** voice vs typed. They cost about the same, because listening and reading aloud happen in the browser at **$0**. Only the question's AI answer is paid for.
- **Cost per recipe:** each recipe's spend split by activity, with how many questions were asked by voice and by typing.

Measured once on 10 Dec: a recipe parsed for $0.015, a voice question cost $0.0003, and a typed question cost $0.0003.

## Measured (v0.1, OpenAI as primary, 8 Dec 2026)

From `eval/results.md`, 5 recipes extracted from pasted text:

| | Per recipe |
|---|---|
| **Average cost** | **$0.010** |
| Median latency | ~9 s (first time); ~0 s for anyone importing the same link later (cache) |
| Calls per new recipe | 3 for text: extract (mini) → ELI5 + visual cues + tadka (nano) → Hindi names (nano). YouTube adds a cheap "is this a cooking video?" gate (nano) first. |
| Refused (not a recipe) | a fraction of a cent, ~1 s (one short call; no follow-up calls) |

Other features, per use (from `/admin/costs`):

| Feature | Model tier | Cost per use |
|---|---|---|
| Personal version (less oil, vrat, …) | main | ~$0.002 |
| Ask nex (one question) | cheap | ~$0.0004 |
| Rescue | cheap | ~$0.0004 |
| Hindi steps for the cook (once per recipe, then cached for everyone) | cheap | ~$0.0004 |
| Speech to text (OpenAI hearing, only while someone speaks) | gpt-4o-transcribe (switchable) | ~$0.0004–0.0006 per phrase (~1–1.5 s); silence and steady noise are never sent |
| Voice corrections ("no, I meant…" right after an action) | Claude Sonnet 5.5 (switchable) | ~$0.001–0.002 per correction; rare |
| Voice understanding (only when the orchestrator can't place a phrase) | Claude Haiku 5.5 (or GPT-5.4 nano; switch in /admin → AI models) | ~$0.0001 per phrase; most voice commands cost $0; capped at 8 a minute |

## Estimated for other providers (not measured: no key in the build sandbox)

Token counts are taken from the measured runs: extraction is about 2.8k tokens in and 2.8k out per recipe.

| Main model | Extract only | Note |
|---|---|---|
| Claude Opus 5.5 ($4 / $20 per MTok) | ~$0.07 | Current default when `ANTHROPIC_API_KEY` is set. Best quality; ~7× the OpenAI-mini cost. |
| Claude Sonnet 5.5 ($2 / $10 per MTok) | ~$0.034 | Set `CLAUDE_MODEL=claude-sonnet-5-5`. Probably the right production default; decide with the real-video eval. |
| Claude Haiku 5.5 ($0.10 / $0.50 per MTok) | ~$0.002 | Used for the cheap tier. Its newer tokenizer counts ~30% more tokens, which is still tiny. |
| Gemini video understanding | roughly $0.01–0.03 for a 10-min video at low resolution | Approximate list prices; check current pricing before relying on this. Only runs when captions/description aren't enough. |

## What keeps it low

1. **A global cache by link.** A popular video is paid for once.
2. **Refuse early.** For YouTube a cheap gate refuses vlogs and reviews before any expensive call; for text, the extract call says "not a recipe" and nothing else runs.
3. **Caption-first.** If the description has the full recipe, we never watch the video.
4. **Cheap models for small jobs**: ELI5, translation, nex chat, rescue.
5. **Limits**: 15 new extractions per user per day (`DAILY_EXTRACTIONS_PER_USER`) and per-minute rate limits on every AI route. Cache hits are free and unlimited.

## Budget sketch

At $0.01–0.04 per *new* recipe and, say, a 40% cache-hit rate, 1,000 imports a day costs **$6–24/day**. Questions to nex add ~$0.40 per 1,000.
