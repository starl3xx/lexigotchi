"use client";
/**
 * Mint — Collector's Counter + Printer's Specimen Tray (decisions.md #21, #33, #101):
 * pull lowercase letters via paid packs of 5 (focal cel-bordered counter) or free daily/welcome
 * letters (open-tabletop companion desk), above the interactive 26-letter Specimen Tray.
 */
import { useState } from "react";
import { Button, Card, Countdown, Pill } from "../primitives";
import { LetterTile } from "../LetterTile";
import { Check } from "../ui/icons";
import { MomentIcon } from "../MomentIcon";
import { idxToChar, mineLower, mineUpper, useGame, wordAndUsd } from "../state";
import { CheatLink } from "../CheatLink";
import { DailyUnlock, useDailyEligibility } from "../DailyUnlock";
import { PendingReveal } from "../PendingReveal";
import { LetterOdds, supplyStatus } from "../LetterOdds";
import { useLetterSupply } from "../useLetterSupply";

export function MintScreen() {
  const g = useGame();
  const { state } = g;
  const daily = useDailyEligibility();
  // The player's free letters (daily-status): how many daily letters are left, whether the pack is
  // taken, and whether free letters have stopped. Null in practice and while it loads.
  const free = g.freeLetters;
  /** A paid chain pack is in flight (commit sent or about to be): hold the button. */
  const [buying, setBuying] = useState(false);
  /** Packs ripped open here: A4's pack opens as the button is pressed, before the mail sheet rises. */
  const [rips, setRips] = useState(0);
  const packPrice = g.price("pack");
  // Every letter in the game is minted or promised to an open pack: the contract would refuse.
  const soldOut = g.lettersLeft !== null && g.lettersLeft < 5;
  // Each letter's supply (chain game only): a sold-out letter leaves packs, and the odds say so.
  const supply = useLetterSupply(true, true);
  const totalAvailable = supply.data ? supply.data.available.reduce((a, b) => a + b, 0) : null;
  const totalCap = supply.data ? supply.data.caps.reduce((a, b) => a + b, 0) : null;

  const dailyBadge = !daily.eligible
    ? "Free"
    : free?.dailyLeft != null
      ? `Free · ${free.dailyLeft} of ${free.dailyLimit} left`
      : "Free · 1 a day";

  const showFreePack = Boolean(state.chainBacked && daily.eligible && free && !free.packTaken && !free.packStop);

  return (
    <div className="space-y-4">
      {/* Top rule strip */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-dashed border-ink/15 pb-2.5">
        <div>
          <h1 className="font-display text-2xl font-extrabold md:hidden">Mint letters</h1>
          <p className="text-sm text-ink/70">
            Every pull is <strong>lowercase</strong>. Capitals are <em>raised</em> in the Roll, never pulled.
          </p>
        </div>
        {totalAvailable !== null && totalCap !== null && totalCap > 0 && (
          <span className="fact text-xs text-ink/70">
            {totalAvailable.toLocaleString("en-US")} of {totalCap.toLocaleString("en-US")} letters left in packs
          </span>
        )}
      </div>

      {/* A paid pull whose reveal never landed — recover it before offering anything new */}
      <div className="empty:hidden">
        <PendingReveal />
      </div>

      {/* Collector's Counter: focal cel-bordered Pack desk (left) + open-tabletop Daily desk (right) */}
      <div className="grid gap-4 lg:grid-cols-[1.25fr_0.95fr] lg:items-stretch">
        {/* Pack of 5: paid, for every wallet */}
        <Card tint="candy" className="flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-extrabold leading-tight">Pack of 5</h2>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="fig text-base">{wordAndUsd(state, packPrice)}</span>
                <CheatLink focus="prices" label="All prices" />
              </div>
            </div>
            <MomentIcon name="pack" size={44} className="shrink-0" place="picture" playOn={rips} />
          </div>

          <div>
            <Button
              full
              size="lg"
              variant="primary"
              disabled={buying || soldOut}
              onClick={() => {
                // broke ≠ blocked: route the intent to the Buy sheet with the exact shortfall.
                if (!g.canAfford(packPrice)) {
                  g.openSheet({ kind: "balance", need: { amount: packPrice, action: "a pack" } });
                  return;
                }
                // The pack comes by mail (decisions.md #49): either store opens the mail sheet itself and
                // fills it as the pack arrives. The practice store is done with its part at the tap.
                setRips((r) => r + 1);
                const result = g.buyPack();
                if (Array.isArray(result)) return;
                // Chain store: one wallet prompt, then the server opens the pack. Hold the button the
                // whole time so a second tap can't buy a second pack by accident.
                setBuying(true);
                void result.finally(() => setBuying(false));
              }}
            >
              {soldOut ? "Sold out" : buying ? "On its way…" : g.canAfford(packPrice) ? "Rip a pack open" : "Get $WORD to rip a pack"}
            </Button>
            {free?.dictionaryFull && (
              // About 95% of the words have owners (decisions.md #21): letters still sell, but a new word is
              // more likely to come from the Market than from a pack.
              <p className="mt-2 text-center text-xs text-ink/70">
                The dictionary is nearly full: most words already have an owner. Packs still sell, and the Market has words and
                letters for sale.{" "}
                <button type="button" onClick={() => g.nav("swap")} className="font-medium text-teal-ink underline">
                  See the Market
                </button>
              </p>
            )}
          </div>
        </Card>

        {/* Open-tabletop Daily Desk (+ Free Pack when available) */}
        <div className="mint-desk">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold">{daily.eligible ? "Daily letter" : "Free letters"}</h2>
              <Pill tone="teal">{dailyBadge}</Pill>
            </div>

            {state.dailyMinted ? (
              <div className="flex items-center gap-3 rounded-xl border border-ink/15 bg-card px-3 py-2.5">
                {state.dailyLetter != null && (
                  <LetterTile
                    char={idxToChar(state.dailyLetter)}
                    size={34}
                    title={`Today’s letter: ${idxToChar(state.dailyLetter).toLowerCase()}`}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="inline-flex items-center gap-1 text-sm font-medium">
                    Pulled today <Check weight="bold" size={13} className="text-teal-ink" />
                  </div>
                  {/* the 10th was the last: no countdown to a letter that isn't coming */}
                  <div className="fact text-xs text-ink/70">
                    {free?.done ? "Your last free one" : <>Resets in <Countdown /></>}
                  </div>
                </div>
              </div>
            ) : daily.eligible && free && (free.done || free.stop) ? (
              <p className="text-sm text-ink/70">
                {free.done
                  ? `You’ve had all ${free.dailyLimit} free daily letters. Packs of 5 are always for sale beside this.`
                  : free.stop === "dictionary"
                    ? "The dictionary is nearly full, so free letters have ended. Packs are still for sale."
                    : "All the free letters have been given out. Packs are still for sale."}
              </p>
            ) : !daily.eligible ? (
              // Locked. Farcaster, an old-enough X account (while X is on), or a Coinbase-verified wallet
              // opens it, and the shared DailyUnlock is the one place that offers them, so Home and Mint
              // can't drift.
              <DailyUnlock />
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-ink/70">
                  One free letter a day, on the house, until you’ve had {free?.dailyLimit ?? 10}.
                </span>
                <Button size="sm" onClick={() => g.dailyMint()}>
                  Pull free
                </Button>
              </div>
            )}

            {/* The free pack: once per verified profile (decisions.md #21). */}
            {showFreePack && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-ink/15 bg-card px-3 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-sm font-extrabold">Your free pack</span>
                    <Pill tone="teal">Free · once</Pill>
                  </div>
                  <p className="mt-0.5 text-xs text-ink/70">Five letters, on the house, for proving you’re one person.</p>
                </div>
                <Button size="sm" onClick={() => g.openPack()}>
                  Open free
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-dashed border-ink/15 pt-2.5 text-xs">
            <span className="text-ink/70">Looking for one specific letter?</span>
            <button type="button" onClick={() => g.nav("swap", "letters")} className="font-medium text-teal-ink hover:underline">
              Browse the Market
            </button>
          </div>
        </div>
      </div>

      {/* Printer's Specimen Tray: every letter's odds, open on the tabletop */}
      <LetterOdds
        className="pt-1"
        available={supply.data?.available}
        caps={supply.data?.caps}
        status={supplyStatus(state.chainBacked, !!supply.data, supply.isPending)}
        held={mineLower(state)}
        heldUpper={mineUpper(state)}
        onFindMarket={(ch) => g.nav("swap", `letter:${ch}`)}
        onNeedsDictionary={(ch) => g.nav("dictionary", `needs:${ch}`)}
        onOpenLetterpress={() => g.nav("letterpress")}
      />
    </div>
  );
}
