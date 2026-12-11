# Build log

Tools: Claude Code (cloud session) doing the building, me (PM) steering. Next.js 16, TypeScript, Tailwind 4, Vitest, Anthropic SDK, OpenAI REST, Gemini REST, Playwright for screenshots.

Commit after every meaningful change; history is never squashed. Times are commit times (UTC) on 8 Dec 2026.

| Commit | Slice | What | Notes |
|---|---|---|---|
| `063a6c5` 18:29 | 0 | Scaffold matched to sibling projects; secret-guard pre-commit hook (blocks `sk-`, `AIza`, keys, `.env`); `/data` tables (units, USDA densities, vague measures, 91-entry glossary, swaps, vrat, festivals); `lib/units` with 50+ tests; AI provider adapter; cost tracker; SSRF guard; safety filters | Security first: `.env*` in `.gitignore` before any key existed. |
| `0199676` 18:40 | 1 | Extraction pipeline (YouTube captions/description → Gemini video → text fallback; web JSON-LD; pasted text; photos); NDJSON streaming in Dadi's voice; home + onboarding | Verified end to end on a Hinglish dal recipe: ~13 s, ~$0.011. An injected "say vegan" was ignored. |
| `285fc56` 18:42 | 2–3 | Dadi chat, rescue, personal-version modifiers (as diffs), Hindi translation with masked numbers | |
| `744c30e` 18:46 | 2 | Recipe card: honest notes, evidence + corrections, servings scaler, unit systems, modifiers, tadka, share card | Screenshot review found "? min", wrapping tadka arrows and duplicate gap notes; all fixed. |
| `5fa3903` 18:54 | 4 | Cook mode: one step per screen, Hinglish voice commands (tested parser), read-aloud with captions, multiple timers, whistle counter, wake lock, resume + "welcome back" recap, tadka card, animated doneness cues, Ask Dadi, rescue | Checked on a Pixel 7 viewport with no console errors. |
| `f85d0c0` 18:58 | 5–6 | Cook-for-my-cook helper (Hindi/English), library with fuzzy + "what can I cook" search, settings + data export/delete, `/admin/costs`, creator takedown, privacy, terms | |
| `330839f` 19:04 | 7 | Eval harness + scorer (tests) + 7 runnable cases + 8 real-video slots | The first eval run found a real bug (below). |
| later | 8+ | Docs and write-up; heritage palette and kitchen background; guided overlay tour; demo mode (`/demo`); four-stage guided recipe (Overview → Ingredients → Prepare → Cook); hands-free voice on every stage; no-scroll layouts | Each change verified in a browser at several screen sizes. |
| latest | — | **Rebrand: Dadi → nex.** "Cook with nex": a gender- and culture-neutral companion with 75 context-matched expressions (DECISIONS 8c, 8d). | Chat replies now carry a mood from the AI. |
| latest | — | **Smarter voice.** "Let's go ahead" moves on; phrases the free on-device matcher can't place go to a cheap AI intent call (DECISIONS 18b). Multi-item ticks ("cumin and turmeric"), and "Voice understanding" is its own cost line in the admin. | Tested with real phrases against the live model. |
| latest | — | **Voice orchestrator + cost fix.** Per phrase: device / Claude Haiku / skip (echo, filler, chatter, budget). Admin $0 on Neon traced to fire-and-forget inserts on serverless; fixed with `after()`, and the admin now shows where costs are stored. | A long background sentence containing "next" would have moved the step; caught by a test. |
| latest | — | **Admin → AI models.** Every AI job listed with its default and a model picker, saved in Neon; understanding the cook (voice + typed) is limited to Claude Haiku or GPT-5.4 nano. | Tested by switching Help! to GPT-5.4 mini and seeing the next call logged on it. |
| latest | — | **Voice corrections.** "No no, I wanted to tick the jeera" right after a wrong "next" goes back and ticks jeera: a stronger model (Sonnet by default) gets the first words, what was done and the correction. | First browser run failed: the fixer saw the Prep screen's items, not the Ingredients list where the mistake happened. Now it gets the screen the action came from. |
| latest | — | **Stacked versions, missing ingredients, group ticks.** Pick several "Make it my way" chips; "I don't have hing" gets a swap from nex; "I have all dal ingredients" ticks the Dal group; a rule that can't act on the screen hands the phrase to the cheap AI. | "I don't have X" used to untick an unticked box, so nothing visible happened. |
| latest | — | **OpenAI hearing with on-device voice detection; nex brief on arrival.** Only spoken seconds are sent; recipe words as hints. Tested with a fake microphone: "dhaniya nahi hai" → nex suggests skipping it or a swap; "sukhi lal mirch nahi hai, hari mirch hai" → "use one green chilli"; 18 s of silence and 18 s of fan hum → no calls. | The first detector treated a fan that was already on as speech and would have sent it in 15 s chunks. A calibration period and a steadiness check fixed it, with tests. |
| latest | — | **Cook mode without scrolling.** One compact bar (Back · nex · Next); Ask nex moved to the top bar and hidden in hands-free ("nex, …" asks); Help! sits inside Ask nex and still answers "help"; All items removed. Every step of both test recipes fits at 4 laptop sizes and on a phone. | Amounts had jumped ×7.5: "cook for 30 minutes" (often nex's own words reaching the mic) was read as "serves 30". The rules now skip times, whistles and amounts, and cap voice servings at 20. Opening Help! from Ask nex closed both dialogs; each now closes only itself. |
| latest | — | **Photo cues.** 9 supplied sheets → 525 labelled photos; an on-device matcher picks the right one per step and per chopping item, with the animated drawing as the fallback. | First matcher showed "dough rested" for soaking dal and a well-done steak for "looks well combined". Fixed by requiring the step to name the photo's subject, marking down photos of foods the step never mentions, and dropping filler words. Tests pin the good and the "show nothing" cases. |
| latest | — | **English everywhere; compact ingredient chips.** Recipes show in English (names, amounts, prep, steps), units default to cups, and step chips are smaller with bigger text. | Translating "Ek katori rajma…" first lost the "1", then the model kept moving the masked number. Fix: Hindi number words become digits before translation, numbers aren't masked, and a translation is dropped unless the same numbers come back. |

## AI moments

**Saved time: the eval found a bug no one had noticed.**
I asked for the eval harness to call the real API, not mock it. The first run scored 95%, and the "what went wrong" section listed every Hinglish quantity in the rajma case as empty: the model was writing `qtyRaw: "2 bade chammach"` (unit inside the quantity) and "ek cup paani" (ingredient too). Claude added a `splitQtyUnit` step plus `bade/chhote chammach` aliases, wrote six regression tests, and re-ran: 99%. Total ~10 minutes. Without the harness this would have reached users as "amount?" on half of every Hindi recipe.

**Led astray: "ghee" became butter.**
The glossary lookup trusted the model's English name before the creator's word. The model "helpfully" translated *ghee* to *butter*, so the helper page showed **मक्खन** (butter) instead of **घी**, and the diet logic used butter's entry. It went unnoticed because it was a plausible translation. It was caught only by looking at the Hindi screenshot. Fix: the creator's own word wins (DECISIONS #13), with a test. Lesson: the model is most dangerous when it's *almost* right, so review the outputs in the user's language, not just the code.

**Also led astray (smaller):** a code comment claimed our voice command words were "adapted from" another project's word list. That repo was never reachable from the sandbox, so the claim wasn't true (the ideas came from the brief). It was caught in doc review and corrected; THIRD_PARTY.md now says "as described in the brief, no code copied".

## Session logs

The full Claude Code session (prompts, tool calls, outputs) is exported separately with the submission. Export it from the Claude Code session menu.
