# Lexigotchi Agent Rules

Read `CLAUDE.md` (and relevant files under `.claude/rules/`) before making changes in this repository.

## Standing Rule: Design Language & Copy Across All Surfaces
- Whenever a design-system rule, icon, control/tag style, or player-facing term changes (e.g., `Bag` → `Collection`, bespoke `GameIcon`s, Option A hairline tags, flat controls, vertical `.press` physics, ink-on-ink shadow law), apply it **everywhere** in the same change:
  - Game UI (`/play`, `src/components/game/`, `src/components/cards/`, `src/components/scenes/`)
  - Landing page (`/` — `src/components/landing/LandingPage.tsx`, `LandingHeroCard.tsx`, `LandingCardPlayground.tsx`, `OnchainSpecs.tsx`, `WakeDemo.tsx`)
  - Collab pitch pages (`/collab/*` — `CollabPage.tsx`, `CollabHeroCard.tsx`, `CollabWordsExplorer.tsx`, `WordSearch.tsx`)
  - Public share & standalone pages (`/s/*`, `/e/*`, `/w/*`, `/l/*`, email unsubscribe, X callback)
  - Emails & notifications (`src/lib/notify/email.ts`, `src/lib/notify/templates.ts`, Telegram bots)
  - Player docs & metadata (`docs-site/*.mdx`, `docs/messaging.md`, ERC-1155/721 metadata)
- Never ship a visual or terminology update only inside `/play` and leave landing pages, collab pages, docs, or emails out of sync.

## Beta Tester Telegram Updates (`@lexigotchi_bot`)
- On every PR that changes something players or beta testers would notice, include a `## Tester note (KIND)` section immediately after `## Summary` so `.github/workflows/beta-updates.yml` posts the update to the beta testers' Telegram group when Vercel deploys `main` to Production.
- Always specify `KIND`: `new` (New feature), `fix` (Bug fix), `qol` (Quality of life), `change` (Change), or `heads-up` (Heads up).
- Write 1–2 plain sentences in player language following house copy rules (curly apostrophes `’`, no em dashes, no developer jargon). Do not open with "New:" or put anything else in that section before the next heading, horizontal rule, or code fence — everything in the section is posted verbatim.
- Only `**bold**`, `` `code` ``, and `[links](https://...)` render as Telegram formatting; dry-run `.github/scripts/tester-note.mjs` when unsure.
- Skip `## Tester note` on internal-only or non-gameplay PRs (e.g., partner pitch pages under `/collab/*`, refactors, or test-only changes).
- Optional: add a `## Tester poll` section (question followed by 2–12 list-item options; anonymous by default, or `(named)` / `(multiple)`) when asking testers a quick question on a PR that has a tester note.

## Promo Videos & Typefully Social (`@lexigotchi`)
- Read `.claude/rules/shares.md` (“Promo & Typefully video design language and X voice”) before building or editing any Lexigotchi promo video, Remotion cutdown, or Typefully draft.
- Non-negotiables across **every** video and cutdown: replace ALL Söhne square dots (`·`, `•`, `...`, `.`) with round SVG circles; generate card fronts from the live repo’s concentric corner geometry (`CARD_CORNER = 26 / 1200`, `outerR = innerR + bw`, full `#1b1714` border — never stale `0.026` vendor snapshots); use beat-locked Option B (`music2-b.mp3` starting on the bass pickup/drop) with zero-choir real `public/sfx/` cues.
- Never publish or promote a `planned` Typefully draft to `scheduled` without the owner’s explicit go-ahead.
