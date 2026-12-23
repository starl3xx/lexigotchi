"use client";
/**
 * Your Stall — Sell & Manage Active Listings (Locked 4A + 5A):
 * - Left: visual card picker for your words (unstaked ready to list + dimmed staked words with a
 *   1-tap "Unstake to list" button and a "Show staked" toggle) and a loose-letters tray showing
 *   each letter's live market floor. Tapping any word or letter opens the shared Collector's
 *   Appraisal modal (`sellWord` / `sellLetter`).
 * - Right: your active word & letter listings with direct 1-tap `Reprice` / `Change` (also
 *   opening the shared Appraisal modal) and `Take off sale`, plus sale notifications.
 */
import { useState } from "react";
import { costToMake } from "@/lib/wordCost";
import { isUpperId, letterLabel, lowestOtherAsk } from "@/lib/market/deals";
import { demandLabel } from "@/lib/market/demand";
import { SceneFrame } from "../../scenes/SceneFrame";
import type { Gild } from "../TileCharacter";
import { Button, Pill, Segmented } from "../primitives";
import { FilterChip } from "../controls";
import { LetterTile } from "../LetterTile";
import { TierMark } from "../TierMark";
import { isSignedOut } from "../signedOut";
import { fmtWord, idxToChar, mineLower, mineUpper, useGame, wordUnit } from "../state";
import { UsdFig } from "../UsdNote";
import { shortAddress } from "../useWorld";
import { byBest } from "../stagePick";
import { ReminderToggle } from "../ReminderToggle";
import { useCostPrices } from "./WordsBoard";
import { useTierOf } from "../useRarity";
import { useLetterDemand } from "../useLetterDemand";

export type SellKind = "words" | "letters";

export function SellDesk({
  kind,
  setKind,
}: {
  /** Which of the player's things the picker shows to list. */
  kind: SellKind;
  setKind: (kind: SellKind) => void;
}) {
  const tierOf = useTierOf();
  const g = useGame();
  const { state } = g;
  const prices = useCostPrices();
  const demand = useLetterDemand();
  const [showStaked, setShowStaked] = useState(true);

  if (isSignedOut(state)) {
    return (
      <section className="rounded-2xl border-2 border-ink bg-card p-6 text-center shadow-[0_3px_0_var(--shadow-ink)]">
        <h2 className="font-display text-lg font-extrabold text-ink">Your Stall</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink/70">
          Connect a wallet to appraise and list your words and letters for sale.
        </p>
        <Button size="sm" variant="primary" className="mt-4" onClick={() => g.nav("home")}>
          Connect wallet
        </Button>
      </section>
    );
  }

  const myWordListings = g.wordBoard.filter((l) => g.market.isMine(l.maker));
  const listed = new Set(myWordListings.map((l) => l.word));
  const readyWords = state.words.filter((w) => w.mine && !w.staked && !listed.has(w.word)).sort(byBest);
  const stakedWords = state.words.filter((w) => w.mine && w.staked && !listed.has(w.word)).sort(byBest);
  const shownWords = showStaked ? [...readyWords, ...stakedWords] : readyWords;

  const tray = [
    ...mineUpper(state).map((c, i) => ({ id: i + 26, c })),
    ...mineLower(state).map((c, i) => ({ id: i, c })),
  ].filter((x) => x.c > 0);
  const here = tray.reduce((n, t) => n + t.c, 0);
  const elsewhere = state.lower.reduce((a, b) => a + b, 0) + state.upper.reduce((a, b) => a + b, 0) - here;
  const nothingListed = myWordListings.length === 0 && g.market.myLetters.length === 0 && g.market.oldSwaps.length === 0;
  const liveCount = myWordListings.length + g.market.myLetters.filter((l) => l.state === "live").length;

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-[1.35fr_1fr] lg:items-start lg:gap-5 lg:space-y-0">
      {/* Left: Ready to List Picker */}
      <section data-section="sellLetters" className="rounded-2xl border-2 border-ink bg-card p-3.5 shadow-[0_3px_0_var(--shadow-ink)]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-ink/15 pb-2.5">
          <div>
            <h2 className="font-display text-base font-extrabold text-ink">Ready to list</h2>
            <p className="text-xs text-ink/70">Pick a word or letter to appraise &amp; list with a free signature.</p>
          </div>
          <Segmented
            className="w-full sm:w-auto"
            value={kind}
            onChange={setKind}
            options={[
              { value: "words", label: `Your words · ${readyWords.length}` },
              { value: "letters", label: `Your letters · ${here}` },
            ]}
          />
        </div>

        {kind === "words" && (
          <div>
            {stakedWords.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-ink/70">
                  {readyWords.length} ready · {stakedWords.length} staked
                </span>
                <FilterChip active={showStaked} onClick={() => setShowStaked((v) => !v)}>
                  Show staked ({stakedWords.length})
                </FilterChip>
              </div>
            )}

            {shownWords.length === 0 ? (
              <p className="py-4 text-sm text-ink/70">
                {stakedWords.length > 0
                  ? "Your remaining words are staked. Turn on Show staked above to unstake one to list."
                  : "No words in this wallet to sell."}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {shownWords.map((w) => {
                  const gild = Math.max(0, Math.min(5, Math.round(w.prestigeLevel))) as Gild;
                  const make = costToMake({ word: w.word, upper: w.upper, prestigeLevel: w.prestigeLevel }, prices).total;
                  return (
                    <div
                      key={w.word}
                      className={`flex flex-col gap-2 rounded-xl border-2 p-2.5 ${
                        w.staked ? "border-dashed border-ink/25 bg-paper-dark/30 opacity-80" : "border-ink/20 bg-paper-dark/40"
                      }`}
                    >
                      <div className="card-corner overflow-hidden border-2 border-ink">
                        <SceneFrame scene="stock" word={w.word} upper={w.upper} gild={gild} tier={w.tier} animated={false} small />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-display text-sm font-extrabold text-ink">
                              <span title={w.tier} className="inline-flex">
                                <TierMark tier={w.tier} size={14} />
                                <span className="sr-only">{w.tier}</span>
                              </span>
                              {w.word}
                            </span>
                            {w.staked && <Pill tone="neutral">Staked</Pill>}
                          </div>
                          {Number.isFinite(make) && make > 0 && (
                            <div className="text-xs text-ink/70">Make ~{fmtWord(make)}</div>
                          )}
                        </div>
                        {w.staked ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => g.openSheet({ kind: "sellWord", word: w.word })}
                          >
                            Unstake to list
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="teal"
                            onClick={() => g.openSheet({ kind: "sellWord", word: w.word })}
                          >
                            List
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {kind === "letters" && (
          <div>
            {g.market.lettersClosed ? (
              <p className="text-sm text-ink/70">Letters open for sale here shortly.</p>
            ) : tray.length === 0 ? (
              <p className="text-sm text-ink/70">
                {elsewhere > 0 ? "No loose letters in this wallet." : "No loose letters to sell. Letters inside a word go with the word."}
              </p>
            ) : (
              <>
                <p className="mb-2.5 text-xs text-ink/70">
                  Tap a letter to sell one or several at a price each. Live market floor is shown below each tile.
                </p>
                <div className="flex flex-wrap gap-2">
                  {tray.map(({ id, c }) => {
                    const floor = lowestOtherAsk(g.market.letterBook, id, g.market.isMine);
                    const looking = demandLabel(demand[id % 26]);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => g.openSheet({ kind: "sellLetter", letterId: id })}
                        className="press tile-press flex flex-col items-center gap-1 rounded-xl border-2 border-ink/20 bg-paper-dark/40 px-2 py-2 hover:border-ink"
                      >
                        <LetterTile char={letterLabel(id)} upper={isUpperId(id)} count={c} size={40} />
                        <span className="text-xs text-ink/70">
                          {floor !== undefined ? (
                            <>
                              Floor <strong className="fig text-ink">{fmtWord(floor)}</strong>
                            </>
                          ) : (
                            "No asks"
                          )}
                        </span>
                        {looking && (
                          <span className="rounded-full bg-teal/20 px-1.5 py-0.5 text-[10px] font-medium leading-none text-teal-ink">
                            {looking}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            {elsewhere > 0 && !g.market.lettersClosed && (
              <p className="mt-3 text-xs text-ink/70">
                {elsewhere} more {elsewhere === 1 ? "is" : "are"} in your other wallets. Only the wallet that holds a letter can list it: switch to that
                wallet, or{" "}
                <button type="button" className="font-medium text-teal-ink underline" onClick={() => g.openSheet({ kind: "profile", focus: "move" })}>
                  move them here
                </button>
                .
              </p>
            )}
          </div>
        )}
      </section>

      {/* Right: Your Active Listings */}
      <section className="rounded-2xl border-2 border-ink bg-card p-3.5 shadow-[0_3px_0_var(--shadow-ink)]">
        <div className="mb-3 border-b-2 border-dashed border-ink/15 pb-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-extrabold text-ink">For sale by you</h2>
            {liveCount > 0 && (
              <Pill tone="gold" className="whitespace-nowrap">
                {liveCount} live
              </Pill>
            )}
          </div>
          <p className="text-xs text-ink/70">90% to you · 10% Rewards Pool · instant sale</p>
          {/* Letters on sale are out of play (decisions.md #115). */}
          {g.market.myLetters.length > 0 && (
            <p className="mt-0.5 text-xs text-ink/70">Letters for sale stay in your Collection, but you can’t spell or roll with them until you take them off sale.</p>
          )}
        </div>

        {nothingListed ? (
          <p className="py-3 text-sm text-ink/70">Nothing of yours is for sale yet.</p>
        ) : (
          <ul className="divide-y-2 divide-dashed divide-ink/15">
            {myWordListings.map((l) => {
              const gild = Math.max(0, Math.min(5, Math.round(l.prestigeLevel))) as Gild;
              const tier = tierOf(l.word);
              return (
                <li key={l.orderHash} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="card-corner w-[78px] shrink-0 overflow-hidden border border-ink">
                      <SceneFrame scene="stock" word={l.word} upper={l.upper} gild={gild} tier={tier} animated={false} small />
                    </div>
                    <div className="min-w-0">
                      <div className="inline-flex items-center gap-1 font-display text-sm font-extrabold text-ink">
                        <span title={tier} className="inline-flex">
                          <TierMark tier={tier} size={14} />
                          <span className="sr-only">{tier}</span>
                        </span>
                        {l.word}
                      </div>
                      <div className="text-xs">
                        <span className="fig text-sm text-ink">{fmtWord(l.price)}</span>{" "}
                        <span className="text-ink/70">{wordUnit(g.state)}</span> <UsdFig word={l.price} inline />
                      </div>
                    </div>
                  </div>
                  {g.market.isHere(l.maker) ? (
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => g.openSheet({ kind: "sellWord", word: l.word })}>
                        Reprice
                      </Button>
                      <button
                        type="button"
                        onClick={() => g.cancelWordListing(l.orderHash)}
                        className="text-xs font-medium text-ink/70 underline"
                      >
                        Take off sale
                      </button>
                    </div>
                  ) : (
                    <span className="shrink-0 text-right text-xs leading-tight text-ink/70">
                      From {shortAddress(l.maker)}. Switch to it to change it.
                    </span>
                  )}
                </li>
              );
            })}

            {g.market.myLetters.map((l) => (
              <li key={l.orderHash} className="flex items-center justify-between gap-3 py-2.5">
                <span className="flex min-w-0 items-center gap-2.5">
                  <LetterTile char={letterLabel(l.letterId)} upper={isUpperId(l.letterId)} size={34} count={l.unsold} dim={l.state === "paused"} />
                  <span className="min-w-0 text-sm">
                    <span className="fig">{fmtWord(l.unitPrice)}</span> <span className="text-xs text-ink/70">{wordUnit(g.state)} each</span>{" "}
                    <UsdFig word={l.unitPrice} inline />
                    <span className="block text-xs text-ink/70">
                      {l.state === "live"
                        ? l.available < l.unsold
                          ? `${l.available} of ${l.unsold} can sell now: the wallet holds ${l.available}.`
                          : `${l.unsold} of ${l.qty} left to sell.`
                        : // A paused listing claims the next letter that comes in (decisions.md #115): say so.
                          "Paused: the wallet holds none now. The next one it gets goes on sale at this price by itself. To keep that one for your words, take this off sale."}
                    </span>
                  </span>
                </span>
                {g.market.isHere(l.maker) ? (
                  <span className="flex shrink-0 flex-col items-end gap-1 text-xs font-medium">
                    {l.state === "live" && (
                      <button
                        type="button"
                        onClick={() => g.openSheet({ kind: "sellLetter", letterId: l.letterId })}
                        className="text-teal-ink underline"
                      >
                        Reprice
                      </button>
                    )}
                    <button type="button" onClick={() => g.market.cancelLetterListing(l.orderHash)} className="text-ink/70 underline">
                      Take off sale
                    </button>
                  </span>
                ) : (
                  <span className="shrink-0 text-right text-xs leading-tight text-ink/70">
                    From {shortAddress(l.maker)}. Switch to it to change it.
                  </span>
                )}
              </li>
            ))}

            {g.market.oldSwaps.map((o) => (
              <li key={o.orderHash} className="flex items-center justify-between gap-3 py-2.5">
                <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                  <LetterTile char={idxToChar(o.giveId % 26)} upper={o.giveId >= 26} size={30} />
                  <span className="text-ink/70">for</span>
                  <LetterTile char={idxToChar(o.wantId % 26)} upper={o.wantId >= 26} size={30} />
                  <span className="text-xs text-ink/70">An old letter swap. Swaps are closed, but this one can still be taken until you cancel it.</span>
                </span>
                {g.market.isHere(o.maker) ? (
                  <button type="button" onClick={() => g.market.cancelOldSwap(o.orderHash)} className="shrink-0 text-xs font-medium text-ink/70 underline">
                    Cancel
                  </button>
                ) : (
                  <span className="shrink-0 text-right text-xs leading-tight text-ink/70">From {shortAddress(o.maker)}. Switch to it to cancel.</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {!nothingListed && <ReminderToggle compact label="Tell me when something sells" />}
      </section>
    </div>
  );
}
