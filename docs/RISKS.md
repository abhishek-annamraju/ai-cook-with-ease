# Risks

| Risk | Likelihood | Impact | Mitigation now | Next |
|---|---|---|---|---|
| **Wrong quantity cooked** (AI misheard "2" as "1/2") | Medium | High (a ruined dish; trust lost) | Source labels on every quantity; evidence + "show me where" timestamp; numbers computed by code; ELI5/translation can't change numbers; low-confidence banner and "Look again". | Real-video eval with gold labels; a correction loop that improves the shared recipe. |
| **Hallucinated recipe for a non-recipe video** | Low–Med | High | Cheap gate refuses vlogs/reviews; extraction schema has `isRecipe`; eval has refusal cases (2/2 pass). | More tricky refusal cases (food vlogs that half-teach). |
| **Prompt injection via video description / pasted text** | Medium | Medium | Source text wrapped in `<source_material>` with an untrusted-data rule; diet tags computed by code, not AI; eval case passes (no sugar added, not labelled vegan). | Red-team set. |
| **Creator IP / goodwill** | Medium | High | No re-hosting, attribution everywhere, "No attribution, no recipe", instant self-serve takedown, link back + "say thank you" prompt. | Creator partnerships; opt-in "verified by creator". |
| **Takedown abuse** (anyone can hide any recipe) | Low | Low | Rate-limited; requests stored with contact. | Review UI + verification for high-traffic recipes. |
| **Cost blow-up** | Low | Medium | Global cache by link; cheap gate before expensive calls; caption-first; daily per-user quota (15) + per-minute limits; cost logged per call; `/admin/costs`. | Alerts on daily spend; per-account caps. |
| **YouTube blocks server-side caption fetch** | Medium | Medium | Falls back to description; Gemini watches the video from its URL (no download). | YouTube Data API for metadata (`YOUTUBE_API_KEY` slot exists). |
| **In-memory cache without a DB** | High (if deployed without `DATABASE_URL`) | Low | Works per instance; documented. | Set `DATABASE_URL` (Neon) in production. |
| **Allergy / diet mislabel** | Low–Med | High | Diet computed from a glossary by code, with a "not medical advice" line under the diet chips, in the footer and in the terms. Vrat/Jain modifiers add deterministic warnings. | Allergen review by a nutritionist; user-reported fixes. |
| **Voice privacy confusion** | Low | Medium | Clear copy on the privacy page: with hands-free on, only the seconds when someone speaks are sent to OpenAI for speech to text (on-device voice detection drops silence, steady noise and nex's own voice); neither audio nor words are stored. Hands-free is off by default. The admin can switch hearing to the browser's speech service. | — |
| **Unmeasured providers** (Claude, Gemini paths not run in the sandbox) | Medium | Medium | Same schema across providers; type-checked; OpenAI fallback. | Run the eval with each key before launch. |
