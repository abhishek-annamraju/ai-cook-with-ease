# Key decisions

Living document. Each entry gives the decision, why, and what would change it.

## Product

1. **Honesty is the feature.** Every quantity carries a source (creator said / on screen / converted / by eye / AI estimate / unknown), a confidence and evidence. Gaps are shown as gaps. *Why:* a confident wrong number in a recipe costs a meal; a visible "?" costs a glance at the video. *Changes if:* user research shows the labels add noise. Then we'd collapse them, but never remove "estimate" and "not stated".
2. **"AI extracts words; code handles numbers."** The model writes `qtyRaw`/`unitRaw` exactly as said; `lib/units` parses, scales and converts. Translations mask numbers (`⟦n⟧`), and ELI5 rewrites that change a number are rejected. *Why:* LLMs are bad at arithmetic and worse at keeping it consistent.
3. **No attribution, no recipe.** Imports without a creator name are refused unless the user says it's their own recipe. Creator name + link appear on every view, including share cards and the helper page.
4. **Never re-host video.** We store derived recipe JSON + link + thumbnail URL. Videos play from `youtube-nocookie.com`, loaded only on tap.
5. **Refuse non-cooking content** with a cheap gate (classifier on title/description/captions) before any expensive call.
6. **nex adapts its tone to the cook's age band** (under 35: a playful buddy; 35–55: a calm, practical coach; 55+: a patient, respectful companion) and has a "talk less" switch. nex answers in under 50 words, in plain spoken text, because answers are read aloud.
7. **Device-local library, no accounts in v0.1.** Recipes, notes, photos and progress live in localStorage, with export/delete in Settings. *Why:* no auth means no personal data on the server, and a faster v0.1. *Changes when:* we need sync across devices or social features (Supabase auth was in the brief; deferred, see NOT_BUILT).

8b. **A guided recipe, not a dashboard.** The recipe is four stages, each on its own page: `/r/:id` overview → `/ingredients` → `/prep` → `/cook`. Information appears only when it's useful: the tadka line-up shows up in Prepare, doneness cues in Cook, and "unsure" notes stay folded on the overview. Separate pages mean the browser Back button works and each stage can be linked. The last stage reached is saved on the device so "Continue" returns there. The prep checklist is worked out by code from the recipe (`lib/recipe/prep.ts`), not by AI. *Changes if:* testing shows cooks want everything on one page to skim, in which case we'd add a "whole recipe" view rather than undo the stages.

8c. **From "Dadi" to nex.** v0.1 started with a grandmother persona ("Dadi", Grandma's Kitchen). We replaced it because (1) it tied cooking to women, and (2) not every cook relates to an Indian-grandmother voice. nex is a gender-neutral, culture-neutral character (75 expressions supplied by the product owner) and the app is now "Cook with nex". English is the default; Hindi and Hinglish are still a choice, and Hinglish voice commands still work. Indian recipes, units (katori, chammach) and the honest-quantity rules are unchanged.
8d. **Emotions follow the moment, not a script.** `lib/nex.ts` groups the poses into moods and picks one from context: each cooking technique (chopping, stirring, tossing, simmering), the import stage, the error type, each Help! problem, ingredient progress, timers, idle (nex dozes after 2 minutes), and chat replies — where the AI returns a mood with every answer (`nex_persona.v1`). A seed (step number, message index) varies the pose so nex never looks frozen, without flickering.

## Extraction pipeline

8. **Caption-first, video when needed.** For YouTube: oEmbed + watch page + innertube player (description, chapters, captions). If the description already holds a full recipe, we extract from text (cheap, accurate). Otherwise we use Gemini video understanding if a key is configured (low media resolution first, escalating on "Look again"). Otherwise captions/description text, with a confidence penalty and a visible "I read the captions, I didn't watch" warning.
9. **Shared global cache keyed by link** (`yt_<id>`, `w_<hash>`, `t_<hash>`, `p_<hash>`). The second person to import a video pays nothing and waits ~0s. Pasted text is PII-redacted before hashing.
10. **Steps before ingredients in the schema**, plus a code cross-check (used-but-not-listed and listed-but-unused become warnings).
11. **Strict JSON schemas shared by all providers** (all fields required, nullable via `type: [x, "null"]`), so Claude structured outputs, OpenAI strict mode and Gemini `responseJsonSchema` all accept the same schema.
12. **Prompts are versioned files** in `lib/ai/prompts/` (`extract_recipe.v1`, `is_cooking_video.v1`, …). The version is logged with every AI call and stored on each recipe.
13. **The creator's own ingredient word wins over the model's English** for glossary lookups (found when ghee was being labelled "butter").

## Tech

14. **Stack matches the sibling projects** (ai-vedic-stories, ai-interview-prep): Next 16 App Router, React 19 + React Compiler lint, Tailwind 4, zustand, vitest, `pg`. Postgres (Neon) instead of Supabase for the same reason; both are Postgres, and the switch is one file (`lib/server/db.ts`).
15. **AI providers: Claude + OpenAI now, OpenRouter at deploy, Gemini optional for video.** One `AIProvider` interface with `withFallback`, so a provider outage falls through to the other. Model names come from env. Defaults: Claude Opus 5.5 for main extraction and Claude Haiku 5.5 for cheap tasks; `gpt-5.4-mini`/`nano` when OpenAI is primary. *During this build only the OpenAI key was available to the build sandbox*, so all measured numbers use OpenAI.
16. **No new heavy dependencies.** Voice uses the Web Speech API + `speechSynthesis`, timers use WebAudio for the chime, and the screen stays on via the Wake Lock API. Visual cues are hand-drawn SVG + CSS. framer-motion is installed (sibling parity) but unused.
17. **Native `<dialog>` with `showModal()`** for every modal (focus trap, Esc and inert background come free), with `closedby="any"` and a pointer-position fallback for light dismiss.
18. **The eval runs through the real HTTP endpoint**, not by importing the pipeline. The same command measures localhost or the deployed URL, and the admin passkey (header only) lifts rate limits for it.

18b. **Voice understanding: an on-device orchestrator decides, per phrase, who handles it.** Every phrase first goes through a free word-matcher that runs in the browser (it knows "let's go ahead", "chalo", "done", "got the jeera and haldi", "serves 6" and so on, and picks the best of the speech engine's three guesses). Only when nothing matches, and the phrase is long enough to mean something, is it sent to `/api/intent`: the cheap model, prompt `voice_intent.v2`, a fixed list of actions, and a confidence below 0.45 counts as "nothing". So "can we make it lighter on the stomach" becomes *Healthier* and "sounds good, let's keep moving" becomes *next*, while "mom's calling" does nothing. The words are PII-redacted and never stored; only the cost row is kept. The demo recipe never calls the AI. Questions ("nex, how long for the garlic?") go to nex as before.
    The orchestrator (`lib/voiceRoute.ts`, pure and unit-tested) picks one of three routes for every phrase: **device** (a known phrase, free), **AI** (Claude Haiku 5.5, Claude's smallest and cheapest model, thinking off for speed; OpenAI's cheap model if no Claude key) or **skip**. It skips nex's own voice coming back through the mic, filler ("hmm okay"), single words, long conversations, repeats within 10 s, and anything over 8 AI calls a minute. It also sends to the AI two cases the device would get wrong: a tick that names nothing on screen ("got the masala box") and a command word buried in a long sentence ("…go to the next wedding…").
18c. **Cost rows are written with `after()`.** They used to be fire-and-forget; on a serverless host the function is frozen once the response is sent, so the Neon insert was often lost and the admin showed $0. The admin now also says where costs are kept (database, memory, or the database error).

## Deferred / changed

19. **Rasoi's 302-recipe library is not imported.** Its repo wasn't reachable from the build sandbox, and importing someone's library needs a licence check of the *data* (not just the code). Ideas only, credited in THIRD_PARTY.md.
20. **Instagram is "coming soon"**. Reels need a logged-in scraper or the Graph API; neither is acceptable for v0.1. The app tells the user to paste the caption instead.
