# Cook with nex: one-page write-up

**The problem.** Millions of Indians learn to cook from YouTube, but a video is a bad recipe. Amounts are said once, fast, in Hinglish ("dedh katori", "andaaz se"). You can't scroll a video with wet hands. And when the dal is too salty, the video can't help. AI summarisers make this worse in a quiet way: they invent confident numbers.

**Who it's for.** The 25–40-year-old cooking from a phone propped on the counter; the parent sending a recipe to the house cook; the elder who wants bigger text and a voice.

**The bet.** *An honest recipe beats a complete one.* Every quantity shows where it came from (✓ the creator said it · ≈ by eye or an estimate · ? not stated), with "show me where" jumping the video to the moment. Gaps are shown, never filled. Non-cooking videos are refused. A recipe without a creator credit is not made.

**Who guides you.** nex, a friendly companion who is deliberately gender- and culture-neutral (we dropped an early "Grandma" persona because it tied cooking to women and not everyone relates to it). nex has 75 expressions and its face follows the moment: chopping, stirring, a timer ringing, a mistake, a finished dish.

**What v0.1 does**
1. **Import** a YouTube link (or blog, text, photo), including from the YouTube app's share button (PWA share target).
2. **Read the recipe card**: scaled servings, katori ↔ cups ↔ grams (only with a cited density), and one-tap personal versions (less oil, vrat, Jain, no onion-garlic, "abroad" swaps), shown as changes to the original.
3. **Cook** one step at a time: read aloud, hands-free in Hinglish ("agla", "kitna jeera?", "2 minute aur"), several timers, a whistle counter, the screen kept on, resume after a phone call with a recap, a tadka-order card, animated doneness cues, and 🆘 rescue for "too salty / burning / too watery".
4. **Send it to the cook**: a no-login page in Hindi, with picture ingredients and each step read aloud. Numbers are locked during translation.
5. **Keep it** in an on-device notebook: search in any spelling, "what can I cook with what I have", ratings, a cooked-it streak.

**How it's built (the agentic part).** A pipeline of small, single-purpose AI calls with code in between, not one big prompt:
link check → global cache → *is this cooking?* (cheap model) → captions/description first, video only if needed → *extract words exactly as said* (main model) → **code** parses, converts, cross-checks and computes diet → *simplify + visual cues* (cheap; rejected if a number changes) → **code** gates confidence + attribution → cache for everyone.
Prompts are versioned files. Providers sit behind one adapter (Claude, OpenAI, Gemini for video, OpenRouter at deploy) with automatic fallback. Every call is cost-logged.

**Results so far** (`eval/results.md`)
- 7 runnable cases: **7/7 correct kind of answer** (2 refusals, 1 prompt-injection resisted), **99% overall** on ingredient recall, quantities, steps and order.
- **~$0.010 and ~9 s per new recipe**; $0 and instant for cached links.
- **Caveat:** these are synthetic text cases (the easy end). The 8 real-video slots are defined but not yet labelled, because the build sandbox couldn't reach YouTube. This is the first thing to do after deploy.
- The eval paid for itself on its first run: it found that Hinglish units packed into the quantity ("2 bade chammach") came out blank. Fixed in code, 95% → 99%.

**What I'd measure in a pilot**
- **Cook-through rate**: started cook mode → reached "Khana taiyaar".
- **Correction rate** per recipe: how often users fix a quantity. This is the honest accuracy number.
- **"Look again" / "show me where" taps**: where trust breaks.
- **Cost per *cooked* recipe**, not per import.

**Biggest risks** (`docs/RISKS.md`): a wrong quantity cooked (mitigated by labels, evidence and corrections), creator goodwill (no re-hosting, credit everywhere, instant takedown), and the unmeasured Claude/Gemini paths (they need keys).

**Next three**
1. Label 8 real videos and run the eval on the deployed URL. Choose the production extraction model (Sonnet 5.5 vs Opus 5.5) on those scores and cost.
2. Add Postgres + accounts, so the library syncs and corrections improve the shared recipe.
3. Add an offline service worker for cook mode, then Instagram via share-caption.

**Why this matters for agentic care.** It's the same shape: an assistant beside a person doing a real task with their hands full. It has to say what it doesn't know, show its evidence, hand numbers to deterministic code, escalate safely ("turn off the flame first"), and adapt its tone to who it's talking to.
