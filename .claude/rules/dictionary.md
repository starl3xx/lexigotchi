---
paths:
  - "src/components/game/screens/DictionaryScreen.tsx"
  - "src/components/game/screens/ClaimScreen.tsx"
  - "src/components/game/useDictionary.ts"
  - "src/components/game/DictionaryEntry.tsx"
  - "src/components/game/sheets/LookupSheet.tsx"
  - "src/components/game/spellHandoff.ts"
  - "src/components/game/spellList.ts"
  - "src/components/game/SetChips.tsx"
  - "src/components/game/NeedText.tsx"
  - "src/components/game/NextSteps.tsx"
  - "src/lib/wordNeed.ts"
  - "src/lib/dictionaryList.ts"
  - "src/lib/market/deals.ts"
  - "tests/dictionary-*"
  - "tests/word-need*"
  - "tests/spell-*"
  - "tests/set-filters*"
  - "src/components/game/MiniTiles.tsx"
  - "src/components/game/sets.ts"
  - "src/components/game/useWishlist.ts"
  - "src/lib/wishlist.ts"
  - "src/lib/db/wordWishes.ts"
  - "src/app/api/wishes/**/*"
  - "tests/wishlist*"
  - "tests/wishes-*"
---

# The Dictionary, the word view, and how they think like the Market

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- **The Dictionary** (decisions.md #31; `screens/DictionaryScreen.tsx`, `useDictionary.ts`): each
  word is a card (flat `MiniTiles`, never the rig: 80 words a page) showing the word as it would
  be claimed, with a dashed slot for a letter the player lacks, and one line: "You can spell it",
  "Needs a q", or who has it. **That line is a promise** (`lib/wordNeed.ts`, pure, tested against
  Spell's `canSpell` for every word): only the connected wallet's letters count (`mineLower` /
  `mineUpper`, as on Spell), a linked wallet's letter is "away" (move it, don't mint it), doubles
  count, and nothing is counted until the owners are known (`ownersKnown`) or for a player with no
  letters. A word someone else holds and isn't selling is faded; unclaimed and for-sale words are
  not. A tap opens `sheets/LookupSheet` (sheet kind `lookup`): the letter characters, still, with a
  slot per missing letter, what's needed, how to get it, and the word's facts; the player's own
  words open their card. **It claims in place** (decisions.md #31, amended 2026-11-30: "it's more
  important for us to reduce player friction and steps"): "Claim X · fee" calls the store's own
  `g.claim` in Spell's case (UPPERCASE first), closes the sheet, and the word celebrates when it
  lands; short of the fee it is "Need fee", which opens the balance sheet. Never build a claim in
  the sheet (`tests/word-view-claim.test.tsx`). `spellHandoff.ts` still serves the Jackpot page. "Mint a pack" hides when the chain says the
  letter is minted out (`readLetterSupply`, read by the sheet). "Closest first" and the quick
  filters are `lib/dictionaryList.ts` (pure, tested; "Can spell" is exactly Spell's list).
  **The list is the words on offer, never the whole dictionary** (decisions.md #111;
  `useDictionary().words`, passed to `listDictionary` and `spellableNow` as their last argument):
  a word held back for a set is in no list, search, or count, and while the words on offer aren't
  known the screen says "Opening the dictionary…" (`wordsKnown`, `wordsFailed`). A held word's
  view is one line (see `sets.md`).
  **The Market and the Dictionary think alike** (decisions.md #32). (1) *One rule* for "this
  letter finishes this word": `lib/wordNeed` `finishingLetter` (exactly one letter held nowhere,
  nothing to move). The Market's picks (`oneLetterShort`), the Dictionary's "Only needs a q" filter
  (`listDictionary`'s `letter`), and the word view's "would also finish" (`finishedBy`) all read
  it, so the Market's "and 45 more words" is the number of cards its link shows; tests hold them
  equal. Never count the connected wallet alone: a letter in a linked wallet is a move, and the
  Market once offered to sell it. (2) *One wording*: `finishTokens` ("An x finishes UNBOX"; "One
  more o…" only when one is held). (3) *One word view*: any word in a list opens with
  `useOpenWord` (the player's own → its card, any other → `LookupSheet`), and a word for sale is
  bought there (Buy closes the sheet; no Buy without a wallet or on the player's own listing).
  (4) *A listed word has an owner, its seller* (`lib/dictionaryList` `entryStatus`, pure, tested;
  `useDictionary` `statusOf`): the board is live and the world read is a minute old, and the
  practice stall's sellers are in no world read. Spell filters with the same `statusOf`
  (`isTaken`), which is what keeps "Can spell" exactly Spell's list: never test `owners[w]` alone.
  **Both can show one set** (decisions.md #70; `SetChips`, `sets.ts` `filterSets`): Spell
  released sets, the Dictionary revealed ones too, whose words are the ONLY held words its list
  shows (under that set's own chip, never counted as open). A collab set's chip carries its logo
  on the left (the stamp on a small paper disc, only ever scaled; starl3xx, 2026-11-30); a set
  with no stamp has none. A disabled chip fades whole, logo too (open with the owner).
  **Both can show this week's bounty** (starl3xx, 2026-11-29 for Spell, 2026-11-30 for the
  Dictionary: "an ability to search for words that meet the weekly bounty"): one chip with the
  theme's own test (`THEMES[state.bountyTheme]`, the keeper's). In the Dictionary it is
  `listDictionary`'s `bounty`, under every other filter, and the quick filters, the set chips,
  and its own chip count under it. `nav("dictionary", "bounty")` (the bounty card's "See every
  word that fits") turns it on; the Market's `needs:q` link turns it off, as it lets go of a set
  (`tests/dictionary-bounty.test.ts`).
  **The Dictionary's chips and search** (starl3xx, 2026-11-30, his answers to four questions;
  `tests/dictionary-filters.test.tsx`): the rows are `ChipRow`s labelled Show, Rarity, Bounty,
  Sets, one line that scrolls sideways on a phone and wraps from sm (Spell's rows don't scroll);
  EVERY chip counts what tapping it would show under everything else that is on (the rarities
  too, from one extra pass grouped by `tierOf`; Unclaimed and Claimed from `totals`, and no
  count while the owners aren't known); a search with `?` or `_` is letters in place from the
  first letter (`fitsPattern`), said under the box (`patternLetters`); and "No words match."
  offers Clear filters, which keeps the search. Spell's search is `spellList` (pure):
  it narrows the list only, and a whole word it can't find says why.
  Today's next steps and the bought-letters sheet read `useTakenWords`, which counts the board's
  words too. Every list that names "the word a letter finishes" sorts with `rarestFirst`
  (lib/market/deals), or two screens name different words for one letter.
  (5) *Links are state*: `nav(view, section)` with `letter:q` (the Market's Letters shelf, q's
  sellers open), `needs:q` (the Dictionary on the words a q finishes), `words`, `letters`; read
  the letter with `sectionLetter` (state.tsx). Not a take-once handoff like `spellHandoff`: the
  word view can be open on the screen the link points at. A screen that acts on a section keys
  its effect on `state.navSeq` too, or the same link followed twice does nothing. Rarity chips read rarest first on Spell,
  the Dictionary, and the Market. Two chip shapes remain (the Dictionary's and Spell's pill; the
  Bag's and the Market's taller press chip): one chip for all four is its own change.
- **The wishlist** (decisions.md #92; starl3xx, 2026-11-30: a wished word should come first "if it
  became available to spell (instead of other random words)"; his answers: a new table, the first
  two alerts, private, 12 words). `lib/wishlist` is the rule (pure: `WISH_LIMIT`, `wishedFirst`,
  `applyWishOps`, `wishToggle`); `lib/db/wordWishes` the store (table `word_wishes`, migration
  0027, under every key of the profile, the limit counted under the profile's advisory lock;
  `scripts/wishes-db-check.ts` proves it on a throwaway local Postgres); `/api/wishes` the route,
  PRIVATE both ways (the profile's own session; no `?wallets=` form, ever), one word a PUT, never
  the whole list. `components/game/useWishlist` is the game's: kept in the browser first, per
  wallet (practice: "practice"), so a heart never asks for a signature; `useWishlistSync` (mounted
  once in GameApp) reads the profile's list, lays the waiting changes over it, and only THEN sends
  them, never while a read is on its way (a read that predated a send took the sent wish off the
  list in a test); a failed read keeps the list and the queue; a word the player holds comes off.
  **Every list that names "the word" for the player takes `useWordOrder()`** (`rarestFirstBy(tierOf,
  wished)`), never a plain `rarestFirstBy(tierOf)`, or two screens name different words for one
  letter; Today's next steps, Spell's "Rarest first", the Market's `oneLetterShort` and
  `pickDeals`, and `listDictionary` (the `wished` filter, and "Closest first" within words as
  close) take the set. The heart is on the word view's title (`aria-pressed`, ink, not on the
  player's own words, never on a held word: decisions.md #111, and `PUT /api/wishes` refuses one
  with 409 `not_offered`, which the queue drops); the Wishlist chip shows once the list has a word; `DictionaryEntry` takes
  `wished` as a prop (it calls no hook). The alerts (kind `wish`, on by default) are
  `lib/notify/wishes.ts`: see `notify.md`.
