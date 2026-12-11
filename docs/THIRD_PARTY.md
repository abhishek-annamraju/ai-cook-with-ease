# Third-party code, data and ideas

No files were copied from any of the four reference repos in v0.1. Where the brief lists them, we
re-implemented the *logic as described in the brief* in TypeScript from scratch. Each idea is credited here.

| Source | Licence | What we used | Where |
|---|---|---|---|
| Reel2Recipe (Stinocon) | MIT | Ideas: AI reports qty/unit *as said*, code converts with fixed tables; per-quantity source tags; a "by eye" vague-measure table; gaps declared not filled; translation as a separate number-free call with a pinned glossary; untrusted text in delimiters | `lib/units/`, `data/vague.json`, `data/ingredients_glossary.json`, `lib/safety.ts` |
| social-recipes-kit (Latintzar) | MIT | Ideas: per-ingredient `confidence` + `evidence` + `unknowns` list; `canonical` single-noun names | `lib/types.ts`, `lib/ai/prompts/` |
| Rasoi (aicodedecode) | MIT | Ideas: Hinglish voice words (agla, peeche, dobara, timer shuru, ruko) and quantity words (aadha, dedh, dhai, paav); `hi-IN`/`en-IN` speechSynthesis; wake-lock re-request on `visibilitychange`; lazy `youtube-nocookie.com` embed; tag-contradiction rule (no "vegan" with ghee). The 302-recipe library is **not yet imported** (repo was not reachable from the build session) — see DECISIONS.md | `lib/voice.ts`, `lib/units/`, `components/recipe/VideoEmbed.tsx`, `lib/recipe/diet.ts` |
| ReelMeal (meni555) | AGPL-3.0 | **Ideas only, no code**: friendly progress stages; steps before ingredients in the schema; JSON-LD `Recipe` parsing for blogs; no-AI fallback for "200 g flour" lines; SSRF guard | `lib/extract/`, `lib/server/fetch-guard.ts` |
| Cue photo sheets (supplied by the product owner for this project) | Provided for use in this app | 525 cut-out photos of cooking stages, cuts and dishes; labels rewritten for the app | `public/cues/`, `lib/cueCatalog.ts`, `scripts/cues/` |

Data sources: densities in `data/densities.json` cite USDA FoodData Central household measures per entry.

Character art: the nex character and its 75 expressions (`public/nex/`, app icons) were supplied by the product owner for this project.

Speech test fixtures: `eval/speech/fixtures/clean/*.wav` are synthetic voices made with OpenAI text to speech (gpt-4o-mini-tts) by `scripts/speech/make_fixtures.py`; the kitchen noise is generated in code (numpy, fixed seed). No real person's voice.
