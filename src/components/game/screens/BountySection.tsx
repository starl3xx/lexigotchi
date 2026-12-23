"use client";
/**
 * The weekly bounty, the second half of the Jackpot page (screens/JackpotScreen): this week's
 * theme and pool, the player's matching words, and when the week pays. Hold matching words,
 * staked & awake, to share the pool. It had its own page until the two were combined (starl3xx,
 * 2026-11-25); Today's bounty card links here with `nav("jackpot", "bounty")`, which scrolls to
 * this section's `data-section`.
 *
 * The matching words are shown as the jackpot's words are (RunningWords; starl3xx, 2026-11-29:
 * "the matching words for the bounty don't really need all the info they currently display --
 * couldn't they just be presented like the 'Your words in the running'?"), since the bounty counts
 * the same words: staked, and not asleep. Under them, the words the player could spell for it
 * (`ToSpell`).
 */
import { useMemo } from "react";
import { TIER_WEIGHT } from "@/lib/economy";
import { Button, Card, SectionTitle } from "../primitives";
import { MomentIcon } from "../MomentIcon";
import { useRise } from "@/lib/useIconMoment";
import { TierMark } from "../TierMark";
import { THEMES, fmtWord, jackpotEligible, spendLower, spendUpper, spellableNow, useGame, wordUnit } from "../state";
import { UsdLine } from "../UsdNote";
import { RunningWords } from "../RunningWords";
import { useTakenWords, useWordPool } from "../useTodayPlan";
import { useSets } from "../useSets";
import { useMyWallets, useWorld } from "../useWorld";
import { useTierOf } from "../useRarity";
import { useWordOrder } from "../useWishlist";
import { useOpenWord } from "../useDictionary";
import { DEFAULT_PARAMS } from "@/lib/params";
import { bountyFieldText, currentField } from "@/lib/bountyField";
import { currentBountyPeriod } from "@/lib/bountyThemes";

/** Words to spell shown before "and N more". */
const TO_SPELL_SHOWN = 6;

/**
 * The words the player could spell for this week's theme: the connected wallet's letters spell
 * them now (`spellableNow`, as Spell and Today's next steps count), and nobody holds them, none is
 * for sale, and none is held back in a set (`useTakenWords`). Rarest first, since a rarer word takes
 * a bigger slice (decisions.md #67). A tap opens the word's view (`useOpenWord` -> LookupSheet),
 * where the player sees its rarity rank, cost to make, daily earnings, and can claim it in place.
 * Spell opens with its bounty filter on (`nav("claim", "bounty")`), so "and N more" lands on
 * exactly these words.
 *
 * Nothing is offered until the owners and the sets are known: a word someone holds would be a
 * claim that reverts.
 */
function ToSpell({ test }: { test: (word: string) => boolean }) {
  const g = useGame();
  const { state } = g;
  const openWord = useOpenWord();
  const taken = useTakenWords();
  const world = useWorld();
  // the words the game offers (decisions.md #111): none named until they are known
  const { offeredWords } = useSets();
  const pool = useWordPool();
  const tierOf = useTierOf();
  // wished first, then rarest (../useWishlist)
  const wordOrder = useWordOrder();
  // letters on sale are out of play (decisions.md #115)
  const lower = spendLower(state);
  const upper = spendUpper(state);
  const known = offeredWords != null && (!state.chainBacked || !!world.data?.owners);
  const words = useMemo(
    () => (known ? spellableNow(lower, upper, taken, Infinity, pool).filter(test).sort(wordOrder) : []),
    [known, lower, upper, taken, test, wordOrder, pool],
  );
  if (!known) return null;
  if (words.length === 0)
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <p className="min-w-0 flex-[1_1_12rem] text-sm leading-snug">Your letters don’t spell a matching word yet.</p>
        <Button size="sm" variant="ghost" onClick={() => g.nav("mint")}>
          Get letters
        </Button>
      </div>
    );
  return (
    <div>
      <div className="text-sm font-medium">You could spell</div>
      <p className="text-xs text-ink/70">They fit the theme, nobody holds them, and your letters spell them now.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {words.slice(0, TO_SPELL_SHOWN).map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => openWord(w)}
            title={`See details and claim ${w}`}
            className="cel-sm press inline-flex items-center gap-1.5 rounded-lg bg-card px-2 py-1 text-sm font-extrabold"
          >
            {w}
            <TierMark tier={tierOf(w)} size={12} />
          </button>
        ))}
        {words.length > TO_SPELL_SHOWN && (
          <button onClick={() => g.nav("claim", "bounty")} className="self-center text-xs font-medium text-ink/70 underline">
            and {words.length - TO_SPELL_SHOWN} more
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * When the current week's bounty pays: the keeper settles a week on the first day of the next, from
 * the words as the week closed (lib/keeper/jobs `bountyPeriodToSettle`). Periods are UTC days
 * grouped by `periodDays`, the same grouping the theme rotates on.
 */
function paysIn(nowMs: number, periodDays = DEFAULT_PARAMS.bounty.periodDays): string {
  const day = Math.floor(nowMs / 86_400_000);
  const endMs = (day + periodDays - (day % periodDays)) * 86_400_000;
  const hours = (endMs - nowMs) / 3_600_000;
  if (hours < 24) return `in ${Math.max(1, Math.ceil(hours))} hour${Math.ceil(hours) <= 1 ? "" : "s"}`;
  const days = Math.round(hours / 24);
  return `in ${days} day${days === 1 ? "" : "s"}`;
}

/**
 * Who is in this week's bounty, and about what the player's words would get of it, or what one more
 * Common word would (lib/bountyField: the bot's `/bounty` says the same). From the shared world, so
 * a word staked a moment ago takes a minute or two to count. Nothing while the world, or its
 * count for this week and theme, isn't known: that is never "nobody".
 */
function InSoFar() {
  const { state } = useGame();
  const world = useWorld().data;
  const wallets = useMyWallets();
  if (!state.chainBacked || state.bountyThemeKnown === false) return null;
  const field = currentField(world?.bounty, currentBountyPeriod(Date.now()), state.bountyTheme);
  if (!field) return null;
  const mine = Object.keys(field.weights).filter((w) => wallets.has(world?.owners?.[w] ?? ""));
  const [who, share] = bountyFieldText(field, state.potsKnown ? state.bountyPool : null, mine, wordUnit(state));
  return (
    <div data-bounty-field className="mt-2 border-t-2 border-ink/10 pt-2 text-sm leading-snug">
      <p className="font-medium">{who}</p>
      {share && <p className="text-ink/70">{share}</p>}
    </div>
  );
}

// Mock-flavor leaderboard — hidden on chain, where no such feed exists yet (absent beats fake).
const LEADERBOARD = [
  { who: "wordsmith.eth", n: 11 },
  { who: "@gridlock", n: 8 },
  { who: "vowelhoarder", n: 6 },
];

export function BountySection() {
  const g = useGame();
  const { state } = g;
  const theme = state.bountyThemeKnown === false ? null : THEMES[state.bountyTheme];
  const matching = useMemo(() => (theme ? state.words.filter((w) => theme.test(w.word)) : []), [state.words, theme]);
  // the jackpot's rule: staked, and not asleep (the keeper's bounty leaves count the same words)
  const eligible = matching.filter(jackpotEligible);

  // The pot is real on chain (FeeRouter.bountyBalance), and so is the field: `InSoFar` shows it. The
  // "projected cut" below is the practice game's own, whose field is invented.
  const POOL = state.bountyPool;
  const bountyRise = useRise(state.potsKnown ? POOL : undefined);
  const myWeight = eligible.reduce((a, w) => a + TIER_WEIGHT[w.tier], 0);
  // Mock total field weight: about 130 matching words in the dictionary's mix of tiers (avg weight
  // ≈ 1.28 since decisions.md #67; it was 240 at the old 1/2/3/5/8 weights, the same field).
  const fieldWeight = 168;
  const share = state.chainBacked ? 0 : myWeight / (fieldWeight + myWeight);
  const claimTotal = g.claimables.reduce((a, c) => a + c.amount, 0);

  return (
    <section data-section="bounty" aria-label="Weekly bounty" className="space-y-3 lg:space-y-4">
      <Card tint="teal">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-display text-xl font-extrabold">This week’s bounty: {theme ? theme.name : "–"}</h3>
            {/* every word that fits, in the Dictionary, with its bounty chip on (starl3xx, 2026-11-30) */}
            {theme && (
              <button onClick={() => g.nav("dictionary", "bounty")} className="mt-0.5 text-xs font-medium text-ink/70 underline">
                See every word that fits
              </button>
            )}
          </div>
          {/* B5: the rosette swings when the bounty pot grows while the page is open. */}
          <MomentIcon name="bounty" size={40} place="picture" playOn={bountyRise} />
        </div>
        <div className="mt-2 flex items-end justify-between">
          <div>
            <div className="fig text-2xl text-teal-ink">{state.potsKnown ? fmtWord(POOL) : "–"}</div>
            <div className="text-xs text-ink/70">{wordUnit(state)} pool · fresh theme each week</div>
            {/* the pool at the current $WORD price, in its own words (starl3xx, 2026-11-29; decisions.md #80) */}
            {state.potsKnown && <UsdLine word={POOL} className="mt-0.5" />}
          </div>
          {!state.chainBacked && (
            <div data-practice-only className="text-right">
              <div className="fig text-lg">~{fmtWord(POOL * share)}</div>
              <div className="text-xs text-ink/70">your projected cut</div>
            </div>
          )}
        </div>
        <InSoFar />
      </Card>

      {/* Earnings not paid out yet (yield + bounty), union-bag wide. The keeper pays them every
          morning (decisions.md #16), so this shows only when a payout failed or is late. */}
      {state.chainBacked && g.claimables.length > 0 && (
        <Card className="border-teal bg-teal/10">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-display font-extrabold">{fmtWord(claimTotal)} $WORD not paid out yet</div>
              <div className="text-xs text-ink/70">
                It goes out by itself with the next payout. Each share pays the wallet that holds its word.
              </div>
            </div>
            <Button variant="teal" onClick={() => g.claimEarnings()}>
              Collect
            </Button>
          </div>
        </Card>
      )}

      {theme ? (
        <RunningWords
          words={matching}
          heading={(n) => (n === null || n === 0 ? "Your matching words" : n === 1 ? "Your word in the bounty" : `Your ${n} words in the bounty`)}
          intro={
            <>
              Pays when the week ends, {paysIn(Date.now())}, to every matching word that is staked and not asleep then. Rarer
              words take a bigger slice.
            </>
          }
          sitsOut="this week’s bounty"
          putIn="in the bounty"
          empty={<p className="text-sm text-ink/70">None of your words fits this week’s theme yet.</p>}
        >
          <ToSpell test={theme.test} />
        </RunningWords>
      ) : (
        <Card>
          <p className="text-sm text-ink/70">Loading this week’s bounty theme…</p>
        </Card>
      )}

      {!state.chainBacked && (
      <div data-practice-only>
      <Card>
        <SectionTitle>Bounty leaderboard</SectionTitle>
        <div className="space-y-1.5">
          {[{ who: "you", n: eligible.length }, ...LEADERBOARD]
            .sort((a, b) => b.n - a.n)
            .map((r, i) => (
              <div
                key={r.who}
                className={`flex items-center justify-between rounded-lg border-2 border-ink px-3 py-1.5 text-sm ${r.who === "you" ? "bg-ink/10 font-medium" : "bg-card"}`}
              >
                <span className="flex items-center gap-2">
                  <span className="font-display text-ink/70">#{i + 1}</span>
                  {r.who}
                </span>
                <span className="font-medium">{r.n} {r.n === 1 ? "word" : "words"}</span>
              </div>
            ))}
        </div>
      </Card>
      </div>
      )}
    </section>
  );
}
