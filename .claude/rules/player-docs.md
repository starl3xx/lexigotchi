---
paths:
  - "docs-site/**/*"
  - "scripts/docs-art.tsx"
  - "scripts/docs-shots.mjs"
  - "tests/docs-art*"
---

# The player docs (`docs-site/`)

Moved word for word from the root CLAUDE.md on 2026-12-01, when the root was trimmed to what
every change needs. Claude Code loads this file only when a session reads or edits a file that
matches `paths` above, so the root's index names it too. **Add new notes about this area here, not
to the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in another
rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- `docs-site/` → **the player docs** (Mintlify project `lexigotchi`, synced from this folder), served
  at **lexigotchi.fun/docs** by the Mintlify rewrites in `vercel.json` (proxy target
  `lexigotchi.mintlify.site`; `/_mintlify/*`, `/api/request`, and `/mintlify-assets/*` must stay at the
  root). They replace the old in-game FAQ and `FAQ.md`. Keep every number in step with `params.ts`
  and `economy.ts` (prices, odds, hunger days, splits, tier counts); the copy-rules test covers
  the pages, including the rule that a dollar sign in body text is written `\$` (Mintlify reads
  `$…$` as math). Pictures in `docs-site/images/` come from `npm run docs:art` (`tests/docs-art.test.ts` fails when one
  no longer matches what the rig draws: a change to the rig, the rig's keyframes, or the fee splits
  needs the script rerun in the same PR)
  (`scripts/docs-art.tsx`, the real character rig and `params.ts` splits): rerun it after changing
  either. Screenshots (`screen-*.jpg`) come from `npm run docs:shots` against a practice-mode dev
  server: never a wallet, so no real address is pictured. **Its words on offer are the live game's** (decisions.md #111, step 3): a local server with no sets offers every word, so the script answers the page's `/api/dictionary/words` with the deployed site's public list (`DOCS_OFFERED_FROM` to point it elsewhere), and stops when it can't read one; the practice stall and past days then pick only words on offer. Its share shot puts CRANE on a face the practice player HAS (the Bookshelf: the practice game starts at 4 words spelled, so a face that takes 5 is locked there and its radio can't be clicked). Separate from `docs/`, which is internal.
- **No eyebrow above a page's title** (decisions.md #113): Mintlify prints the page's group name
  there, and `docs.json`'s `styling.eyebrows` has no off value, so `docs-site/style.css` hides
  `#header .eyebrow` (`tests/no-eyebrows.test.ts` holds the rule).
- **The launch counts** (decisions.md #97): the docs and the landing page say "Lexigotchi launches
  with 4,071 claimable words" and, where the whole dictionary matters, "a 4,379-word dictionary, with
  307 words held back for themed sets and partner collabs". Those numbers come from
  `src/lib/launchCounts.ts` (counts only, never a word: the held lists live in the database), and
  `tests/launch-counts.test.ts` holds every "N claimable words" and "N held back for themed sets" in
  `docs-site/` to it, with words.mdx's "Claimable at launch" column. The game counts live instead
  (`releasedWordCount`). Change the module only when the launch's sets change, by count. Never quote
  the 4,584-word answer pool as the dictionary's size.
