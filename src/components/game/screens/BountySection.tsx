"use client";
/**
 * The weekly bounty, the second half of the Jackpot page (screens/JackpotScreen): this week's
 * theme and pool, the player's matching words, and when the week pays. Hold matching words,
 * staked & fed, to share the pool. It had its own page until the two were combined (starl3xx,
 * 2026-11-25); Today's bounty card links here with `nav("jackpot", "bounty")`, which scrolls to
 * this section's `data-section`.
 */
import { TIER_WEIGHT } from "@/lib/economy";
import { Button, Card, EmptyState, SectionTitle } from "../primitives";
import { WordCard } from "../WordCard";
import { MagnifyingGlass } from "../ui/icons";
import { GameIcon } from "../GameIcon";
import { THEMES, fmtWord, hunger, useGame, wordUnit } from "../state";
import { UsdLine } from "../UsdNote";
import { DEFAULT_PARAMS } from "@/lib/params";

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

// Mock-flavor leaderboard — hidden on chain, where no such feed exists yet (absent beats fake).
const LEADERBOARD = [
  { who: "wordsmith.eth", n: 11 },
  { who: "@gridlock", n: 8 },
  { who: "vowelhoarder", n: 6 },
];

export function BountySection() {
  const g = useGame();
  const { state } = g;
  const theme = THEMES[state.bountyTheme];
  const matching = state.words.filter((w) => theme.test(w.word));
  const eligible = matching.filter((w) => w.staked && hunger(w) !== "hungry");

  // The pot is real on chain (FeeRouter.bountyBalance); the share preview needs the whole field's
  // weight, which only the mock invents — so the projection renders mock-only.
  const POOL = state.bountyPool;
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
            <div className="text-sm font-medium text-teal-ink">This week’s bounty</div>
            <div className="font-display text-xl font-extrabold">{theme.name}</div>
          </div>
          <GameIcon name="bounty" size={40} />
        </div>
        <div className="mt-2 flex items-end justify-between">
          <div>
            <div className="fig text-2xl text-teal-ink">{fmtWord(POOL)}</div>
            <div className="text-xs text-ink/70">{wordUnit(state)} pool · fresh theme each week</div>
            {/* the pool at the current $WORD price, in its own words (starl3xx, 2026-11-29; decisions.md #80) */}
            {state.potsKnown && <UsdLine word={POOL} className="mt-0.5" />}
          </div>
          {!state.chainBacked && (
            <div className="text-right">
              <div className="fig text-lg">~{fmtWord(POOL * share)}</div>
              <div className="text-xs text-ink/70">your projected cut</div>
            </div>
          )}
        </div>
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

      <Card>
        <SectionTitle action={<span className="text-xs text-ink/70">{eligible.length}/{matching.length} eligible</span>}>
          Your matching words
        </SectionTitle>
        <p className="mb-2 text-xs text-ink/70">
          Pays when the week ends, {paysIn(Date.now())}, to every matching word that is{" "}
          <strong>staked and not asleep</strong> at that moment. Rarer matches earn a bigger slice
          (tier-weighted).
        </p>
        {matching.length === 0 ? (
          <EmptyState Icon={MagnifyingGlass} title="No matches yet" sub="Claim or raise words that fit the theme to get in." />
        ) : (
          <div className="space-y-2">
            {matching.map((w) => <WordCard key={w.word} word={w} />)}
          </div>
        )}
        <Button full variant="teal" className="mt-3" onClick={() => g.nav("claim")}>
          Spell a matching word →
        </Button>
      </Card>

      {!state.chainBacked && (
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
      )}
    </section>
  );
}
