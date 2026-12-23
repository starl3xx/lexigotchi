---
paths:
  - "src/lib/onchain/**/*"
  - "src/components/game/ChainGameProvider.tsx"
  - "src/app/api/roll/**/*"
  - "src/app/api/mint/**/*"
  - "src/app/api/prestige/**/*"
  - "src/app/api/faucet/**/*"
  - "scripts/pack-relay-fork-check.ts"
  - "scripts/round-relay-fork-check.ts"
  - "scripts/word-round-relay-fork-check.ts"
  - "scripts/registry-flag-check.ts"
  - "contracts/src/Letters.sol"
  - "contracts/src/Rolls.sol"
  - "src/components/game/rollRound.ts"
  - "src/components/game/sheets/RollRoundSheet.tsx"
  - "src/components/game/sheets/RollSheet.tsx"
  - "tests/roll-round*"
  - "tests/builder-code*"
  - "tests/no-write-bypass*"
  - "tests/action-gate*"
  - "tests/settle*"
  - "tests/trace-send*"
  - "tests/send-calls*"
  - "tests/relayer*"
  - "tests/relay-outcome*"
  - "tests/roll-relay*"
  - "tests/mint-relay*"
  - "tests/pack-reveal*"
  - "tests/network*"
  - "tests/game-mode*"
---

# Onchain writes: builder code, the action gate, settling, the faucet, and rolls and packs the server finishes

Moved word for word from the root CLAUDE.md on 2026-11-29, when it was split to load less at
launch. Claude Code loads this file only when a session reads or edits a file that matches
`paths` above, so the root's index names it too. **Add new notes about this area here, not to
the root.** Keep the file under 38,000 characters: Claude Code reads only the start of a longer
one (`tests/claude-rules.test.ts`). A "see X" that names no file points to a paragraph in
another rule file or the root: search `.claude/rules/` and `CLAUDE.md` for its bold lead.

- `src/lib/onchain/builderCode.ts` → **Base Builder Code attribution (ERC-8021)**. Our code
  `bc_bu1cyzms` (base.dev) → `Attribution.toDataSuffix` (the `ox` lib) → a calldata suffix that credits
  our txs on Base. **Every on-chain write the app originates MUST carry it**: ERC-5792 wallets via
  `builderCapabilities()` on `wallet_sendCalls` AND `appendBuilderSuffix` on each call's calldata,
  raw `eth_sendTransaction` via `appendBuilderSuffix(data)`. **Never trust the capability alone:**
  it is optional, and the Farcaster wallet drops it (149 of its Base Sepolia transactions, from 7
  wallets seen in a Farcaster host, carried no code; 2026-12-07). A plain wallet that honours it too
  appends a second copy, and the last one, ours, is what Base reads. A smart account's code can only
  come from the capability (it is read from the end of the UserOperation's callData). To check a
  real send, its calldata (or a UserOperation's callData) ends with `…0b0080218021…8021`, or use
  Base's checker at builder-code-checker.vercel.app. The single write chokepoint that
  injects it is `src/lib/onchain/sendCalls.ts` (`sendCallsAttributed`) — every contract write routes
  through it. **Every player action also runs through the action gate**
  (`src/lib/onchain/actionGate.ts`, `track()` in `ChainGameProvider`): the BusyPill shows it from the
  tap (preparing → confirm in your wallet → waiting for the chain), and a second tap while one is in
  flight sends nothing. Wrap any new action in `track`, or its tap looks ignored during the
  proof/voucher/read work before the wallet opens, and send with the `run` it hands the flow (each
  action's own, so an action abandoned with Hide can't drive a newer one's status). Claim, stake, unstake, and feed then **re-read the words until the change shows** (`sendAndSettle`, `src/lib/onchain/settle.ts`: reads at 0, 2, 5, 10, and 20 s) and announce it with the word; one read right after a send misses it, because a send returns when the wallet accepts and the words are a log scan. The testnet **faucet**
  settles on the mint's OWN result, on the same schedule (`settleSend` in `src/lib/onchain/traceSend.ts`:
  the receipt on Base Sepolia, or `wallet_getCallsStatus` for a batch, whose "failed" beats a
  bundler receipt that succeeded), and names any other outcome: never reached Base Sepolia, another
  network, reverted, or pending. The balance is only the fallback for a send nobody can trace, from a
  fresh read (a cached baseline both missed real mints and passed off earlier ones). Every read is
  capped, since the action gate waits on them. "Sent" proved nothing: a tester's wallet said sent
  and broadcast nothing (2026-11-24). **Rolls (and ascension attempts, see the word ladder below) are
  finished by the server** (decisions.md #14): `revealRoll` posts `{ relay: true }` and
  `/api/roll/reveal` sends `Rolls.reveal` from `RELAYER_PRIVATE_KEY` (`src/lib/onchain/relayer.ts`),
  so the wallet never previews the result; the answer's `relayed` field says what happened, and only
  "nothing broadcast" returns a signature for the wallet to send (or a reveal that WAS broadcast,
  failed, and left its commit open: **a reveal that can't land**, below). **The server opens packs too**
  (decisions.md #49; `revealCommit`, `/api/mint/reveal` with `{ relay: true }`, `relayLettersReveal`):
  a pack, a free pack, and a daily letter whose reveal didn't ride its commit are ONE wallet
  confirmation. What the game does with each answer is `lib/onchain/packReveal.ts` (pure, tested):
  **only an answer with no `relayed` field reaches the wallet**; "mined" and "already" name the
  letters the CHAIN minted (the reveal's own `Revealed` event, `relayOutcome`), never the stored draw
  (which is served again only while it can still mint, so it can name different letters for a pack
  long since opened); "pending" and "reverted" name none, and the game waits for
  `commits(id).revealed`, then asks once more. A lost answer is "ask the chain" (`answerLost`). A
  commit seen revealed goes in `revealedPacks` and is skipped by every search for an open pack
  (`openPacks`): a lagging node would hand the old pack back as the new one. The free daily's bundle
  (commit + reveal in one send) is NOT relayed, and a paid pack can never be bundled: a pre-signed
  reveal would show the letters before the price is paid. Without `relay: true` the route answers
  exactly as before (`tests/mint-relay-route.test.ts`). `scripts/pack-relay-fork-check.ts` proves it
  against the deployed Letters on an Anvil fork (no real keys, no `DATABASE_URL`): rerun it after
  touching the route, the relayer, or `Letters.reveal`. 
- **A round: several loose letters rolled at once** (decisions.md #94; `components/game/rollRound.ts`
  pure + `tests/roll-round.test.tsx`, `sheets/RollRoundSheet.tsx`, sheet kind `rollRound`). The
  owner's condition was "the same relative odds", so a round is ONE ORDINARY ROLL PER LETTER:
  `Rolls.commitLooseRolls(uint8[])` gives each letter the full fee, its own commit, its own pity
  snapshot, and its own reveal, and `/api/roll/reveal` decides each `commitIds` entry exactly as a
  single `commitId` (`tests/roll-relay-route.test.ts` compares them). Never add a discount, a shared
  draw, or a bonus for a bigger round. One copy of each letter (a repeat reverts `RollOpen`), at most
  `params.roll.roundMax` (5) in the game. The relayer finishes a round in ONE transaction through
  Multicall3 (`relayRollReveals`, `aggregate3` with `allowFailure`), and each letter's outcome is
  its own event's (`relayOutcome` `rollRevealOutcomes`). A round's commits have ONE owner (else 400
  `mixed_owners`): a batch never holds another player's reveal. The game offers a round only where the
  registry's `rollRounds` is true (`rollsHaveRounds()`; the practice game always), and a letter
  whose result isn't known is `null`, "Finishing", never a miss: nothing is offered again until it
  is finished. A letter with an open roll is finished first (no new fee), as a single roll does.
  **A reveal that can't land is paid for once at most** (the fourteenth audit pass,
  `relayer-gas-drain`): a reveal mints to the commit's owner, whose holder contract can refuse the
  letter (every reveal of it reverts) or burn gas in its hook. So the relayer estimates each reveal
  ALONE before it sends (`screenRollReveals`; `screenOne` for a single roll or a pack): one that
  reverts, or needs more than `ROLL_REVEAL_GAS_CEILING` (250,000; `LETTERS_REVEAL_GAS_CEILING`
  500,000 for a pack), is never broadcast, and its signature goes to the wallet; `AlreadyRevealed`
  answers "already". Every roll and pack reveal carries a gas limit: half again on the estimate,
  never past the ceiling (a batch: one ceiling a reveal), so with `allowFailure` a reveal that runs
  out fails alone. An ascension's reveal mints nothing to the player, so it is neither screened nor
  capped.
  A commit with no event in a mined batch, a single reveal that reverted, or every commit of a round
  whose WHOLE send reverted (Multicall3 caps no single call, so a hook can burn the batch's gas) is
  read at that block:
  still open is `failed`, struck in `lib/onchain/relaySkip.ts` (Upstash, 30 days) and handed to the
  wallet, and never relayed again; revealed (a lost race) or unreadable stays `reverted`, never
  handed over. `scripts/round-relay-fork-check.ts` proves a round end to end on an Anvil fork (the
  new Rolls code set at the deployed address, five letters, the real route, five outcome events in
  one Multicall3 transaction), then a holder contract that refuses UPPERCASE
  (`contracts/test/mocks/RefusingHolder.sol`): its successes come back as signatures and the
  relayer's nonce does not move however often it is asked. Rerun it after touching
  `commitLooseRolls`, the route's round path, `screenRollReveals`, or `relayRollReveals`. Both round checks swap
  the new code in through `scripts/fork-rolls-swap.ts`, which moves the four storage values they
  need one slot up (the price keeper's band took slot 3, decisions.md #118); a Rolls laid out
  otherwise fails their before-and-after checks by name.
- **Every $WORD payment names its most** (decisions.md #118; `"feeCaps"` in the registry,
  `feeCapsOn()`). Each paid builder in `lib/onchain/actions.ts` (pack, claim, loose and word rolls
  and rounds, wakes, ascension) passes the price the player was SHOWN (`params.wei.*`, the same
  read the button priced from) as the call's last argument: one letter's price for a round, the
  word's own tier fee for a claim, stage fee plus snack for an ascension. Never a padded or maximum
  value: the cap is what stops a keeper move between the quote and the send being charged against
  an unlimited approval. A revert `PriceAboveMax` (`lib/onchain/priceMoved.ts`, by name or selector
  `0x8b8675a5`) toasts "The cost went up since you looked, so nothing was charged…" and refreshes
  the prices. Where the flag is false (Base Sepolia) every builder sends `UNCAPPED_ABI`'s older call
  byte for byte (`tests/fee-caps.test.ts` pins main's selectors); `opts.capped` overrides it for the
  fork checks only.
  **After a word's round, `nextWordRound` (pure) picks what the result offers:** the misses, plus the
  next lowercase copy of each repeated letter the round raised (the starl3xx report on `sCifi`,
  2026-12-23), and never a letter the player left out until nothing they picked is still to do.
  **Several letters inside one word** (`commitWordRollsCalls`): the registry's `wordRollRounds`
  picks ONE `Rolls.commitWordRolls` (one transaction and one $WORD transfer on every wallet) or
  separate `commitWordRoll` calls (Base Sepolia, whose Rolls predates it and can't be replaced in
  place: its Letters has locked its upgraders). `scripts/word-round-relay-fork-check.ts` runs both on an Anvil fork with
  the app's own builder and the real route, under a test word that is NOT a dictionary word (it
  refuses one, so the public file never names a held word): rerun it after touching
  `commitWordRolls`, `commitWordRollsCalls`, the route's round path, or `relayRollReveals`.
- **The registry's flags against the code** (`lib/onchain/registryFlags.ts`, pure;
  `npm run registry:check -- --network <base|base-sepolia>`): the app trusts `wordsGate`,
  `claimTiers`, `rollRounds`, `wordRollRounds`, `feeCaps`, and `repegDayCaps` and never asks the
  chain, so the check reads the deployed code of Letters, Words, Rolls, Staking, and Prestige and
  fails a flag that is true where its functions are missing or false where they are there. Run it on the branch of a redeploy's registry PR before it merges. A
  new boolean flag goes in `FLAG_CHECKS` with the functions it promises (`tests/registry-flags.test.ts`
  fails until it does, and when a named function is renamed).

- `src/lib/onchain/network.ts` → **the chain single-source-of-truth** (id / hex / explorer / EAS indexer / CAIP-2),
  selected by `NEXT_PUBLIC_CHAIN_ID`: Base mainnet (8453) when unset, Base Sepolia (84532) opt-in. An
  unrecognised id **throws at boot** rather than falling back — a silent fallback would point a signed
  tx at a chain nobody chose. Nothing may hardcode a chain id, explorer, or indexer again. The deployment
  registry follows it (`config/deployments.json` / `config/deployments.base-sepolia.json`) and the
  admin's localStorage overrides are namespaced per chain. Deliberate exception: `BalanceSheet.tsx`
  stays pinned to mainnet — it's the buy funnel for the real $WORD token.
- **Which game runs** (`src/lib/onchain/gameMode.ts`): the chain store wherever this
  network's registry has the whole suite, the practice (mock) store otherwise. Mainnet's registry
  (`config/deployments.json`) is populated and live on Base mainnet; `NEXT_PUBLIC_CHAIN_GAME=0` is
  the emergency brake back to practice. In the
  chain game the prototype buttons are gone (no skip-a-day; the faucet only on testnet), and
  ascension hides while `Prestige.maxLevel` is 0. **`docs/web3-runtime-plan.md`** is the launch runbook.
- **Test ETH for gas from the game** (decisions.md #134; the owner, 2026-12-11, "yes!"). The
  Farcaster app's wallet pays its own gas, and the public faucets kept failing testers, so a wallet
  with no Base Sepolia ETH couldn't even take the free test $WORD. `POST /api/faucet/gas
  {wallet}` sends `GAS_DRIP_WEI` (0.0001 ETH) from `RELAYER_PRIVATE_KEY` (`relayGasDrip` in
  `relayer.ts`, with the builder code as its calldata; the suffix test counts `sendTransaction({`
  too). **Never through `broadcast`:** ETH sent twice is paid twice, so its own loop retries only a
  nonce another send took, and any other send error ("already known" is this very transfer) may
  have sent it: no second send, and the hold is kept (`GAS_DRIP_NOTHING_SENT` lists the refusals
  that give it back). **One drip at a time** (a Redis lock, `lockGasDrip`, kept while a drip is
  pending), so two can't pass the reserve check together: the lock holds its own token and only
  that token frees it (a compare-and-delete script), it lives twice the route's `maxDuration`, and
  the reserve check counts each of the relayer's pending sends as a drip's worth (all Bugbot on #605). It needs a Farcaster sign-in, OR (decisions.md #135) a wallet sign-in
  (the profile session) from a wallet that has used Base mainnet (`hasUsedBase` in `mainnet.ts`:
  a transaction sent, ETH held, or a smart wallet deployed; a failed read refuses), sent only to
  that wallet, held per wallet, with its own day's cap (`GAS_DRIP_WALLET_DAILY_CAP`, 25) and a
  higher floor (`GAS_DRIP_WALLET_FLOOR_WEI`, 0.02 ETH) so wallets can never spend what is kept
  for Farcaster; a Farcaster sign-in is used whenever there is one. It gives one drip per Farcaster account a
  week and at most `GAS_DRIP_DAILY_CAP` a day (`lib/onchain/gasDripHold`: SET NX in Upstash BEFORE
  the send, given back only when nothing was broadcast; no Redis refuses, since the rate limits
  fail open), sends only to a wallet READ as below `GAS_DRIP_LOW_WEI` (a failed read refuses), and
  never takes the relayer below `GAS_DRIP_RESERVE_WEI`, which keeps paying the reveals. It need not
  be a wallet the account verified (the Farcaster app's own wallet may not be). Test network only,
  twice: the route answers 404 on mainnet and `relayGasDrip` refuses there too. The game offers
  "Get some from the game" in `TestFaucets` to a Farcaster sign-in, or wherever profiles are on
  (it asks for the wallet sign-in first, busy from the tap), whose wallet reads as out of gas;
  each sign-in sends only its own credential (a Farcaster one through `authedPostJson`, which never
  falls back to a plain request), and a wallet session the route refuses is forgotten (Bugbot on #608) (`lib/onchain/gasDrip`, shared with the route); the privacy policy names the hold and its
  period (`GAS_DRIP_HOLD_DAYS`). The relayer's address can be topped up by anyone with test ETH.
