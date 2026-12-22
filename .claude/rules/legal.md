---
paths:
  - "src/app/terms/**/*"
  - "src/app/privacy/**/*"
  - "src/components/legal/**/*"
  - "src/lib/legal.ts"
  - "src/lib/analytics.ts"
  - "src/lib/db/schema.ts"
  - "src/lib/db/cleanup.ts"
  - "contracts/src/*.sol"
  - "tests/legal-pages*"
---

# The Terms of Service and the Privacy Policy

Claude Code loads this file when a session reads or edits a file that `paths` names: the two pages,
and the two places whose changes most often make them untrue (the database's tables and the
contracts' owner powers). **Add new notes about this area here, not to the root.**

- **The pages** (decisions.md #96; the owner, 2026-12-01): `/terms` and `/privacy`, server pages in
  `src/components/legal/LegalPage.tsx`'s frame, operated by **Starl3xx Labs LLC** (Wyoming), every
  request to **help@lexigotchi.fun** (`lib/legal.ts` holds both; the inbox must receive mail).
  Linked from the landing footer, More, the connect panel (one notice line under the buttons; it
  records nothing), and the docs' footer (`docs.json`). In the game they open with `useOpenUrl` and
  `TERMS_URL` / `PRIVACY_URL` (`lib/site.ts`), never a plain link, or a Farcaster host leaves the game.
- **Written against the code, never from a template** (walletlink's two rules, `lib/legal.ts`):
  every period and figure is imported from the code that enforces it; a number that lives only in a
  contract is in `lib/legal.ts` and `tests/legal-pages.test.tsx` reads it back out of the Solidity.
  The pages claim no check the game doesn't make: it screens no age, place, or sanctions list, so
  each is the player's own promise. Where nothing deletes a thing on a schedule, the policy says
  "until you ask us", never a period.
- **A change that makes a page untrue changes the page in the same PR, and its date**
  (`TERMS_UPDATED`, `PRIVACY_UPDATED`): a new table or column that holds something about a player,
  a new outside service that receives player data (a processor), a new browser storage key of a
  new kind, a new public surface that shows a player, a new owner power, a new price or split, a new
  retention period. `tests/legal-pages.test.tsx` catches some of it: **every `onlyOwner` function in
  `contracts/src` must be covered on /terms** (`OWNER_POWERS` maps it to the words that cover it),
  the contracts' numbers, the cleanup's period, the longest rate-limit window, "no cookies", and an
  analytics or error-tracking package in `package.json`. The rest rests on this rule. **The map
  proves a phrase is on the page, never that it is true of the function:** a sentence that states
  a limit ("once", "locked", "ahead") covers only the functions the limit binds, so check each one
  in the Solidity before mapping it there (Bugbot on #482: `Words.setRolls`, `Words.setPrestige`,
  and `Rolls.setStaking` had been mapped onto Letters' lock, and the Shop's swap limits onto its
  delayed route). **Never write "never a wallet" for a role:** the contracts' checks are
  `code.length > 0` and "not the owner", and a wallet with an EIP-7702 delegation has code. Words'
  raisers and Rolls' Staking lock only when the owner calls `lockRaisers` / `lockStaking`; /terms
  says "It has not locked them yet", so the day he does, /terms changes too. A change that
  matters to players also needs the mailbox note the pages promise (Terms: `TERMS_NOTICE_DAYS`
  ahead).
- **The owner's answers** (decisions.md #96 has them in full): the owner key's powers are listed
  plainly; since decisions.md #95 the payers are set once, the upgraders lock, a forge is named
  once, and the keeper's epochs are capped, and /terms says so and lists what is left (a test
  maps every `onlyOwner` function, `lockUpgraders` included); the jackpot's seed is disclosed and the team is NOT barred from playing ("disclose
  only"); a jackpot rules section, a sanctions clause, and a your-own-law clause; one set of Terms
  for both games, the beta section shown while `isRealEconomy()` is false; $WORD was launched by
  Starl3xx Labs, which runs Let's Have A Word and holds the team's $WORD; Neynar's analytics inside
  hosts (`analyticsEnabled`, Amplitude) stay on and are named; disputes as walletlink's (Wyoming
  courts, no arbitration, class waiver, 30 days first); players 18 or over.
- **Visit counts** (`lib/analytics.ts`, decisions.md #140): TelemetryDeck, by our own request and
  never its script. /privacy lists every page kind, step, and field, so a new one changes the page in
  the same PR (`tests/analytics.test.tsx` holds the exact fields). Never send a wallet, an FID, a name,
  a word, or a collab page's name. A step is counted with `countStep`, which never throws and is never
  awaited. Only lexigotchi.fun sends: a preview, a local server, and a test send nothing.
- **Vocabulary:** a legal page must say "not an investment", so `tests/copy-rules.test.ts` allows
  "invest" on `src/app/terms/page.tsx` (its `VOCAB_ALLOW`), and nothing else. Say "token
  (ERC-721)" rather than "NFT", and "a game with a prize that depends on chance" rather than the
  banned word. The pages are in the copy test's `ROOTS` (curly quotes, no em dashes).
- **Not counsel-reviewed.** The owner knows. Before mainnet his own pricing review asks for counsel
  on the jackpot (no free way in), and the game still has no age, place, or sanctions check and no
  self-serve deletion.
