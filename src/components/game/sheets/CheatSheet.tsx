"use client";
/**
 * Cheat sheet: two tabs behind the header's "?" (and desktop rail / sparing contextual CheatLink pills).
 *
 * - Tab 1 ("How to play"): the clean four-step loop (collect, raise, spell, wake every day), free of
 *   cluttered mid-sentence dollar conversions.
 * - Tab 2 ("Prices & odds"): one compact, live-derived reference for USD-pegged prices in $WORD,
 *   daily earning weights by rarity, care decay, roll & ascension odds ladders, Grail letter pull
 *   summary (with a 1-tap jump to Mint's 26-letter tray), and visual fee-split bars. Also the
 *   canonical home for the live $WORD rate and USD_NOTE explanation (starl3xx, 2026-12-03).
 *
 * Every number is derived live from `g.price`, `g.tierClaimFee`, `g.prestigePrice`, `DEFAULT_PARAMS`,
 * `TIERS`, and `letterOdds`, so the sheet can never drift from the contracts.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Button, Segmented, Sheet } from "../primitives";
import { GameIcon } from "../GameIcon";
import { fmtWord, isTestWord, usdApprox, useGame, wordUnit, type CheatSheetFocus, type CheatSheetTab } from "../state";
import { ROUND_MAX } from "../rollRound";
import { UsdNote } from "../UsdNote";
import { useOnboarding } from "../Onboarding";
import { useOpenUrl } from "../useShare";
import { usePublicProfile } from "../useProfile";
import { useLetterSupply } from "../useLetterSupply";
import { DOCS_URL } from "@/lib/site";
import {
  DEFAULT_PARAMS,
  claimFeeUsd,
  expectedRollsToSuccess,
  prestigeStageFeeUsd,
  prestigeSuccessProbability,
  rollSuccessProbability,
} from "@/lib/params";
import { ALPHABET, GRAILS, TIERS, TIER_COUNTS, timesLabel, type Tier } from "@/lib/economy";
import { claimLadderLive, ladderDollars } from "@/lib/claimFee";
import { HOLOGRAPHIC_LEVEL, stageName } from "@/lib/ascension";
import { FREE_DAILIES, FREE_PACK, days } from "@/lib/howItWorks";
import { PACK_DRAWS, fmtOdds, letterOdds, packsPer } from "@/lib/letterOdds";
import { article } from "@/lib/wordNeed";

const TIER_DOT: Record<Tier, string> = {
  Common: "bg-ink/40",
  Uncommon: "bg-teal",
  Rare: "bg-sky-500",
  Legendary: "bg-gold",
  Mythic: "bg-violet-500",
};

/** Roll pity ladder from first try through the pity cap: e.g. [40, 55, 70, 85]. */
function rollLadderPercents(): number[] {
  const out: number[] = [];
  for (let streak = 0; streak < 10; streak++) {
    const pct = Math.round(rollSuccessProbability(streak) * 100);
    out.push(pct);
    if (pct >= Math.round(DEFAULT_PARAMS.roll.pityCap * 100)) break;
  }
  return out;
}

const pctInt = (x: number) => `${Math.round(x * 100)}%`;

export function CheatSheet({
  tab: initialTab,
  focus,
}: {
  tab?: CheatSheetTab;
  focus?: CheatSheetFocus;
}) {
  const g = useGame();
  const openUrl = useOpenUrl();
  const { replay } = useOnboarding();
  const { xEnabled, emailEnabled, telegramEnabled, profilesEnabled } = usePublicProfile();
  const supply = useLetterSupply(true, true);

  const resolvedInitialTab: CheatSheetTab = initialTab ?? (focus ? "rates" : "how");
  const [activeTab, setActiveTab] = useState<CheatSheetTab>(resolvedInitialTab);
  const [highlight, setHighlight] = useState<CheatSheetFocus | null>(focus ?? null);

  useEffect(() => {
    if (focus) {
      setActiveTab("rates");
      setHighlight(focus);
    } else if (initialTab) {
      setActiveTab(initialTab);
      setHighlight(null);
    }
  }, [initialTab, focus]);

  useEffect(() => {
    if (activeTab !== "rates" || !highlight) return;
    const el = document.getElementById(`cheat-${highlight}`);
    el?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, [activeTab, highlight]);

  const ladder = claimLadderLive();
  const unit = wordUnit(g.state);
  const testnet = isTestWord(g.state);
  const oneMillionUsd = usdApprox(1_000_000);
  const { peckishAfterDays, hungryAfterDays, peckishYieldFactor } = DEFAULT_PARAMS.care;
  const { splits, roll, prestige, staking, bounty, market, prices } = DEFAULT_PARAMS;

  const packWord = g.price("pack");
  const rollWord = g.price("roll");
  const snackWord = g.price("snack");
  const prestigeSnackWord = g.price("prestigeSnack");
  const commonClaimWord = g.tierClaimFee("Common");
  const mythicClaimWord = g.tierClaimFee("Mythic");
  const stage1TotalWord = g.prestigePrice(0) + prestigeSnackWord;
  const topStageTotalWord = g.prestigePrice(HOLOGRAPHIC_LEVEL - 1) + prestigeSnackWord;

  const rollSteps = rollLadderPercents();
  const avgRolls = expectedRollsToSuccess().toFixed(2);
  const holoMult = prestige.yieldMultPerLevel ** HOLOGRAPHIC_LEVEL;
  const holoMythicMult = TIERS[TIERS.length - 1].weight * holoMult;

  const odds = letterOdds(supply.data?.available);
  let rarestIdx = -1;
  odds.forEach((p, i) => {
    if (p > 0 && (rarestIdx < 0 || p < odds[rarestIdx])) rarestIdx = i;
  });

  const coreSplit = splits.packMint;
  const marketFeePct = Math.round(market.wordSaleFee * 100);
  const sellerPct = 100 - marketFeePct;

  const openMintOdds = () => {
    g.closeSheet();
    g.nav("mint");
  };

  return (
    <Sheet open onClose={g.closeSheet} title="Cheat sheet">
      <Segmented
        className="mb-4 w-full"
        value={activeTab}
        onChange={(next) => {
          setActiveTab(next);
          if (next === "how") setHighlight(null);
        }}
        options={[
          { value: "how" as const, label: "How to play" },
          { value: "rates" as const, label: "Prices & odds" },
        ]}
      />

      {activeTab === "how" ? (
        <>
          <p className="mb-4 text-sm text-ink/70">
            The whole game in four steps: collect letters, raise them, spell words only you can own, and wake them every day.
          </p>

          <div className="space-y-3">
            <Step n={1} icon={<GameIcon name="pack" size={18} />} title="Collect letters">
              <li>
                <strong>
                  Free to start: a pack of {FREE_PACK} plus {FREE_DAILIES} free daily letters.
                </strong>{" "}
                To unlock them, tap your picture and link Farcaster{xEnabled ? " or X," : ""} or verify your wallet with
                Coinbase. Take one daily letter a day until you’ve had {FREE_DAILIES}.
              </li>
              <li>
                <strong>Or grab a pack of {FREE_PACK}</strong> anytime in Mint. Every letter is a little character and arrives lowercase.
              </li>
              {profilesEnabled && (
                <li>
                  <strong>Play with more than one wallet?</strong> Link them in your profile: one collection and one set of
                  free letters between them. Your letters live onchain in each wallet, so choose one game wallet and
                  keep everything there.
                </li>
              )}
            </Step>

            <Step n={2} icon={<GameIcon name="roll" size={18} />} title="Raise them">
              <li>
                <strong>Roll any lowercase letter</strong> to raise it to UPPERCASE. A miss never hurts the letter, and every miss raises your odds on the next roll.
              </li>
              <li>Roll loose letters, or the letters inside a word you own: whichever you like first.</li>
              {g.rollRounds && (
                <li>
                  <strong>Roll several at once</strong> from your Collection or right inside a word card: up to {ROUND_MAX}{" "}
                  different letters in one go, each on its own odds. Get lucky and they all come up UPPERCASE.
                </li>
              )}
            </Step>

            <Step n={3} icon={<GameIcon name="spell" size={18} />} title="Spell words">
              <li>
                <strong>Five letters make a word:</strong> any five that spell a dictionary word, in any mix of lowercase and UPPERCASE. Each word has one owner.
              </li>
              {ladder && (
                <li>
                  <strong>Rarer words cost more to claim</strong> and earn bigger daily shares once all five letters are UPPERCASE.
                </li>
              )}
              <li>Some words are held back in sets that unlock later, and aren’t listed until then. The Dictionary shows which sets are coming.</li>
              <li>A collab set is five words made with a partner, on their own style of card. They count as Legendary.</li>
            </Step>

            <Step n={4} icon={<GameIcon name="wake" size={18} />} title="Wake them every day">
              <li>
                <strong>Stake your words and wake each one once a day.</strong> The first word you wake each day is free
                for verified profiles; after that it takes a small waking fee. A word you haven’t woken for {days(peckishAfterDays)} gets
                sleepy and earns half. After {days(hungryAfterDays)} it’s asleep: it sits out the jackpot and earns no $WORD until you wake it.
              </li>
              <li>
                <strong>Every staked, awake word is in the running for the daily jackpot.</strong> Each day one secret word
                is drawn. If you hold it, staked and awake, the pot is yours.
              </li>
              <li>
                <strong>All-UPPERCASE words earn $WORD</strong> every day while staked and awake, paid automatically straight
                to the wallet that holds each word.
              </li>
              <li>Each week, staked, awake words that match the week’s theme also share the bounty.</li>
              <li>
                <strong>Sell a word or letter</strong> on the Market for $WORD you choose. You get {sellerPct}%; {marketFeePct}% goes to the Rewards Pool.
              </li>
              {(emailEnabled || telegramEnabled) && (
                <li>
                  <strong>Want a nudge?</strong>{" "}
                  {emailEnabled && telegramEnabled ? "Add your email or link Telegram" : emailEnabled ? "Add your email" : "Link Telegram"} in
                  your profile, and the game tells you before a word falls asleep.
                </li>
              )}
            </Step>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          {/* Live peg & USD legend strip — canonical home of USD_NOTE */}
          <div className="rounded-xl border border-ink/15 bg-gold/15 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              {oneMillionUsd ? (
                <span>
                  <strong className="text-ink">Live rate:</strong>{" "}
                  <span className="fig text-ink">1M $WORD {oneMillionUsd}</span>
                </span>
              ) : (
                <strong className="text-ink">Prices paid in {unit}</strong>
              )}
              <span className="text-ink/70">Game fees stay pegged to USD targets</span>
            </div>
            <UsdNote className="mt-0.5" />
            {testnet && (
              <p className="mt-0.5 text-ink/70">
                Test $WORD has no dollar value; its amounts mirror real $WORD prices.
              </p>
            )}
          </div>

          {/* 1. Live prices */}
          <RefBlock id="cheat-prices" title="Live prices" aside={`Paid in ${unit}`} focused={highlight === "prices"}>
            <div className="divide-y divide-dashed divide-ink/10 text-xs">
              <KvRow
                label={<><strong>Free start</strong> (verified profile)</>}
                value={<span className="fig text-teal-ink">{FREE_PACK} pack + {FREE_DAILIES} daily</span>}
              />
              <KvRow
                label={<><strong>Pack of {FREE_PACK} letters</strong></>}
                value={
                  <>
                    <span className="fig">{fmtWord(packWord)}</span>
                    <span className="ml-1.5 text-ink/70">({ladderDollars(prices.pack)})</span>
                  </>
                }
              />
              <KvRow
                label={<><strong>Upgrade roll</strong> (per letter)</>}
                value={
                  <>
                    <span className="fig">{fmtWord(rollWord)}</span>
                    <span className="ml-1.5 text-ink/70">({ladderDollars(prices.roll)})</span>
                  </>
                }
              />
              <KvRow
                label={<><strong>Wake a word</strong> (after 1st free/day)</>}
                value={
                  <>
                    <span className="fig">{fmtWord(snackWord)}</span>
                    <span className="ml-1.5 text-ink/70">({ladderDollars(prices.snack)})</span>
                  </>
                }
              />
              <KvRow
                label={<><strong>Claim word</strong> {ladder ? "(Common to Mythic)" : "(any word)"}</>}
                value={
                  ladder ? (
                    <>
                      <span className="fig">{fmtWord(commonClaimWord)}–{fmtWord(mythicClaimWord)}</span>
                      <span className="ml-1.5 text-ink/70">
                        ({ladderDollars(claimFeeUsd("Common"))}–{ladderDollars(claimFeeUsd("Mythic"))})
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="fig">{fmtWord(commonClaimWord)}</span>
                      <span className="ml-1.5 text-ink/70">({ladderDollars(prices.claim)})</span>
                    </>
                  )
                }
              />
              <KvRow
                label={<><strong>Ascension try</strong> (Gilded 1 to Holo)</>}
                value={
                  <>
                    <span className="fig">{fmtWord(stage1TotalWord)}–{fmtWord(topStageTotalWord)}</span>
                    <span className="ml-1.5 text-ink/70">
                      ({ladderDollars(prestigeStageFeeUsd(0) + prices.snack)}–{ladderDollars(prestigeStageFeeUsd(HOLOGRAPHIC_LEVEL - 1) + prices.snack)})
                    </span>
                  </>
                }
              />
              <KvRow
                label={<><strong>Market sale fee</strong></>}
                value={
                  <>
                    <span className="fig">{marketFeePct}%</span>
                    <span className="ml-1.5 text-ink/70">(you keep {sellerPct}%)</span>
                  </>
                }
              />
              <KvRow
                label={<><strong>Shop</strong> (card faces &amp; cases)</>}
                value={
                  <>
                    <span className="fig">USDC</span>
                    <span className="ml-1.5 text-ink/70">fixed price</span>
                  </>
                }
              />
            </div>
          </RefBlock>

          {/* 2. Daily earnings & rarity rates */}
          <RefBlock
            id="cheat-rates"
            title="Daily earnings & rarity"
            aside={`${pctInt(staking.dailyDistributionRate)} of Rewards Pool / day`}
            focused={highlight === "rates"}
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-ink/15 text-left text-xs text-ink/70">
                    <th className="pb-1.5 pr-2 font-medium">Rarity</th>
                    <th className="pb-1.5 pr-2 font-medium">Claim fee</th>
                    <th className="pb-1.5 pr-2 font-medium">Earn share</th>
                    <th className="pb-1.5 text-right font-medium">Words</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dashed divide-ink/10">
                  {TIERS.map((t) => {
                    const feeW = g.tierClaimFee(t.name);
                    const feeUsd = ladder ? claimFeeUsd(t.name) : prices.claim;
                    const tierTotal = TIER_COUNTS[t.name].toLocaleString("en-US");
                    return (
                      <tr key={t.name}>
                        <td className="py-1.5 pr-2 font-medium text-ink">
                          <span aria-hidden className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${TIER_DOT[t.name]}`} />
                          {t.name === "Legendary" ? "Legendary / Collab" : t.name}
                        </td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">
                          <span className="fig text-ink">{ladderDollars(feeUsd)}</span>
                          <span className="ml-1 text-xs text-ink/70">{fmtWord(feeW)}</span>
                        </td>
                        <td className={`py-1.5 pr-2 fig ${t.name === "Mythic" ? "text-gold-ink" : "text-ink"}`}>
                          {timesLabel(t.weight)}
                        </td>
                        <td className="py-1.5 text-right fig text-ink/70">{tierTotal}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-2.5 space-y-1 border-t border-dashed border-ink/15 pt-2 text-xs text-ink/70">
              <p>
                <strong className="text-ink">Care state:</strong> Awake <span className="fig text-ink">100%</span> · Sleepy ({days(peckishAfterDays)}){" "}
                <span className="fig text-ink">{pctInt(peckishYieldFactor)}</span> · Asleep ({days(hungryAfterDays)}){" "}
                <span className="fig text-ink">0%</span> &amp; out of jackpot.
              </p>
              <p>
                <strong className="text-ink">Weekly bounty:</strong> <span className="fig text-ink">{pctInt(bounty.carveFraction)}</span> of daily pool inflow split by staked, awake matching words (same rarity &amp; ascension weights).
              </p>
            </div>
          </RefBlock>

          {/* 3. Odds & pity ladders */}
          <RefBlock id="cheat-odds" title="Odds & pity ladders" aside="Misses never burn letters" focused={highlight === "odds"}>
            <div className="mb-2.5 border-b border-dashed border-ink/15 pb-2.5 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong className="text-ink">Raise roll (lower to UPPER)</strong>
                <span className="fig text-teal-ink">{rollSteps.map((p) => `${p}%`).join(" → ")}</span>
              </div>
              <p className="mt-0.5 text-ink/70">
                +{pctInt(roll.pityStep)} per miss, {pctInt(roll.pityCap)} cap, resets on hit (~{avgRolls} rolls avg).
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-ink/15 text-left text-xs text-ink/70">
                    <th className="pb-1.5 pr-2 font-medium">Ascension stage</th>
                    <th className="pb-1.5 pr-2 font-medium">Cost (incl. burn)</th>
                    <th className="pb-1.5 pr-2 font-medium">Start odds</th>
                    <th className="pb-1.5 text-right font-medium">Share mult</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dashed divide-ink/10">
                  {Array.from({ length: HOLOGRAPHIC_LEVEL }, (_, lvl) => {
                    const nextStage = lvl + 1;
                    const totalUsd = prestigeStageFeeUsd(lvl) + prices.snack;
                    const totalW = g.prestigePrice(lvl) + prestigeSnackWord;
                    const startOdds = prestigeSuccessProbability(0, lvl);
                    const mult = prestige.yieldMultPerLevel ** nextStage;
                    return (
                      <tr key={nextStage}>
                        <td className="py-1.5 pr-2 font-medium text-ink">
                          {nextStage === HOLOGRAPHIC_LEVEL ? <strong>{stageName(nextStage)}</strong> : stageName(nextStage)}
                        </td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">
                          <span className="fig text-ink">{ladderDollars(totalUsd)}</span>
                          <span className="ml-1 text-xs text-ink/70">{fmtWord(totalW)}</span>
                        </td>
                        <td className="py-1.5 pr-2 fig text-ink">{pctInt(startOdds)}</td>
                        <td className={`py-1.5 text-right fig ${nextStage === HOLOGRAPHIC_LEVEL ? "text-gold-ink" : "text-ink"}`}>
                          {mult.toFixed(2)}×
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-1.5 text-xs text-ink/70">
              +{pctInt(prestige.pityStep)} per miss on that word, {pctInt(prestige.pityCap)} cap. A Holographic Mythic earns{" "}
              <strong className="fig text-ink">{holoMythicMult.toFixed(2)}×</strong> a base Common.
            </p>

            {/* Grail letter pull summary + 1-tap jump to Mint's 26-letter Specimen Tray */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-ink/15 pt-2.5 text-xs">
              <p className="min-w-0 flex-1 text-ink/70">
                <strong className="text-ink">Letter pulls:</strong> 5 Grails ({GRAILS.map((c) => c.toLowerCase()).join(", ")}).{" "}
                {rarestIdx >= 0 ? (
                  <>
                    Rarest <strong className="text-ink">{ALPHABET[rarestIdx].toLowerCase()}</strong> is{" "}
                    <span className="fig text-ink">{fmtOdds(odds[rarestIdx])}</span> (~1 in{" "}
                    {Math.round(packsPer(odds[rarestIdx], PACK_DRAWS)).toLocaleString("en-US")} packs for {article(ALPHABET[rarestIdx])}{" "}
                    {ALPHABET[rarestIdx].toLowerCase()}).
                  </>
                ) : (
                  "Every pack letter is sold out."
                )}
              </p>
              <button
                type="button"
                onClick={openMintOdds}
                className="press shrink-0 rounded-full border-2 border-ink bg-paper px-2.5 py-1 text-xs font-medium text-teal-ink"
              >
                All 26 on Mint →
              </button>
            </div>
          </RefBlock>

          {/* 4. Where fees go */}
          <RefBlock id="cheat-fees" title="Where fees go" aside="Split onchain" focused={highlight === "fees"}>
            <div className="space-y-2.5 text-xs">
              <SplitRow
                label="Packs, rolls, claims & ascension"
                summary={`${pctInt(coreSplit.pool)} / ${pctInt(coreSplit.jackpot)} / ${pctInt(coreSplit.burn)} / ${pctInt(coreSplit.treasury)}`}
                segments={[
                  { pct: coreSplit.pool * 100, cls: "bg-teal", label: "Rewards Pool" },
                  { pct: coreSplit.jackpot * 100, cls: "bg-gold", label: "Jackpot" },
                  { pct: coreSplit.burn * 100, cls: "bg-candy", label: "Burned" },
                  { pct: coreSplit.treasury * 100, cls: "bg-ink/45", label: "Treasury" },
                ]}
              />
              <SplitRow
                label="Waking a word"
                summary={`${pctInt(splits.snack.burn)} Burned`}
                segments={[{ pct: splits.snack.burn * 100, cls: "bg-candy", label: "Burned" }]}
              />
              <SplitRow
                label="Market sales (words & letters)"
                summary={`${sellerPct}% Seller · ${marketFeePct}% Pool`}
                segments={[
                  { pct: sellerPct, cls: "bg-sky-500", label: "Seller" },
                  { pct: marketFeePct, cls: "bg-teal", label: "Rewards Pool" },
                ]}
              />
              <SplitRow
                label="Shop items (USDC)"
                summary="80% Studio · 20% Pool buy"
                segments={[
                  { pct: 80, cls: "bg-violet-500", label: "Studio" },
                  { pct: 20, cls: "bg-teal", label: "Rewards Pool buy" },
                ]}
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink/70">
              <LegendSwatch cls="bg-teal" label="Rewards Pool" />
              <LegendSwatch cls="bg-gold" label="Jackpot" />
              <LegendSwatch cls="bg-candy" label="Burned" />
              <LegendSwatch cls="bg-ink/45" label="Treasury" />
              <LegendSwatch cls="bg-sky-500" label="Seller" />
              <LegendSwatch cls="bg-violet-500" label="Studio" />
            </div>
          </RefBlock>
        </div>
      )}

      <Button full size="lg" variant="primary" className="mt-5" onClick={g.closeSheet}>
        Got it
      </Button>
      <div className="mt-3 flex items-center justify-center gap-4 text-xs font-medium text-ink/70">
        <button
          onClick={() => {
            g.closeSheet();
            replay();
          }}
          className="underline"
        >
          Replay the intro
        </button>
        <span aria-hidden>·</span>
        <button onClick={() => void openUrl(`${DOCS_URL}/faq`)} className="underline">
          All questions (docs) ↗
        </button>
      </div>
    </Sheet>
  );
}

function Step({ n, icon, title, children }: { n: number; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="cel-sm rounded-2xl bg-card p-3.5">
      <h3 className="mb-2 flex items-center gap-2 font-display text-base font-extrabold">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-gold text-sm">
          {n}
        </span>
        <span className="text-ink/70" aria-hidden>
          {icon}
        </span>
        {title}
      </h3>
      <ul className="ml-1 list-disc space-y-1.5 pl-4 text-sm leading-snug text-ink/70 marker:text-ink/40">{children}</ul>
    </section>
  );
}

function RefBlock({
  id,
  title,
  aside,
  focused,
  children,
}: {
  id: string;
  title: string;
  aside: string;
  focused: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      data-focused={focused ? "true" : undefined}
      className={`cel-sm rounded-2xl bg-card p-3.5 transition-shadow ${focused ? "ring-2 ring-teal" : ""}`}
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-sm font-extrabold text-ink">{title}</h3>
        <span className="text-xs text-ink/70">{aside}</span>
      </div>
      {children}
    </section>
  );
}

function KvRow({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 py-1.5 first:pt-0 last:pb-0">
      <span className="text-ink/70">{label}</span>
      <span className="shrink-0 text-right text-ink">{value}</span>
    </div>
  );
}

function SplitRow({
  label,
  summary,
  segments,
}: {
  label: string;
  summary: string;
  segments: { pct: number; cls: string; label: string }[];
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-medium text-ink">{label}</span>
        <span className="fig text-xs text-ink/70">{summary}</span>
      </div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full border border-ink bg-paper-dark" aria-hidden>
        {segments.map((s) => (
          <div key={s.label} className={s.cls} style={{ width: `${s.pct}%` }} title={`${s.label}: ${Math.round(s.pct)}%`} />
        ))}
      </div>
    </div>
  );
}

function LegendSwatch({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span aria-hidden className={`inline-block h-2.5 w-2.5 rounded-sm border border-ink ${cls}`} />
      <span>{label}</span>
    </span>
  );
}
