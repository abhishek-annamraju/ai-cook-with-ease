# Not built (yet), and why

| Item | Why not in v0.1 | What it would take |
|---|---|---|
| **Real-video eval scores** | The build sandbox can't reach YouTube, so the 8 video slots in `eval/cases.json` are empty. Text cases (7) run and score. | Pick 8 real videos, write gold labels (~15 min each), run `npm run eval` against the deployed URL. |
| **Instagram Reels** | Needs a logged-in scraper (ToS risk) or Meta Graph API approval. | Graph API app review, or a "share caption" flow from the Instagram app. |
| **Accounts / sync (Supabase auth)** | Device-local storage keeps personal data off our servers and was faster to ship. | Supabase/Neon auth, server library table, merge-on-login. |
| **Social: friends, shared ratings, "what my family cooks"** | Needs accounts first. | After auth. |
| **Server-side TTS / Whisper voice** | The Web Speech API is free and on-device for TTS. Server STT would store or transmit user audio, which the brief says to ask about first. | Ask, then add a consent screen if needed. |
| **Rasoi 302-recipe starter library** | Repo unreachable from the build sandbox; data licence not checked. | Verify licence, import as `platform: "library"` with attribution. |
| **Offline cook mode (service worker)** | The PWA manifest + share target are done, but there's no SW cache yet. The rescue API already has offline first-aid answers. | Cache the recipe JSON + app shell with a small SW. |
| **Correction moderation UI** | Corrections are stored as votes and auto-promote at 3 matching votes; there's no admin review screen. | Admin list with approve/reject. |
| **Takedown review UI** | Takedowns hide immediately and are stored; there's no screen to review or un-hide. | Admin list. |
| **Per-user cost caps by account** | Quota is per IP-ish client key (no accounts). | After auth. |
| **Gemini path measured** | No Gemini key in the sandbox; code path is written and type-checked but not run. | Add key, run eval video cases. |
| **Claude path measured** | No Anthropic key in the sandbox; adapter written to the documented SDK shapes and type-checked, not run end-to-end. | Add key, run `npm run eval`. |
