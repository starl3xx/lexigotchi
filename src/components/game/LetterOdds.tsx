"use client";
/**
 * Every letter's odds in a pull, the whole alphabet, A to Z (decisions.md #33, #101).
 *
 * Printer's Specimen Tray: open on the tabletop (never a boxed card), arranged as a 28-cell
 * engraved type-case grid (26 letters + 2-slot Rarest Pull colophon = 7x4 on desktop, 4x7 on
 * phone, zero orphan row).
 *
 * - **The numbers are the draw's own** (lib/letterOdds.ts, the weights `drawLetters` uses), so the
 *   screen can't drift from what a pack does.
 * - **Actual, not nominal:** with the chain's supply (`available`, `caps`), a sold-out letter says
 *   so and shows no odds, and every other letter's odds are what they are WITHOUT it. A letter with
 *   a tenth of its supply or less left says how many (`isLow`); a plentiful one says nothing about
 *   supply (the owner: "only for the low ones").
 * - **Interactive collector's details (M1-M5, decisions.md #101):**
 *   - M1: Per pull / Per pack (5) basis switch (`packOdds`, `packsPer`).
 *   - M2: A-Z (default) / Rarest sort switch.
 *   - M3: Subtle Grail diamond & warm gold wash on the 5 Grails (`GRAILS`: v, z, x, j, q).
 *   - M4: Tap-a-letter Specimen Inspector with per-pull, per-pack, dictionary slots, bag count,
 *         and 1-tap Market / Dictionary / Letterpress jumps.
 *   - M5: Quiet bag indicator (`xN` / `need`) when `held` has at least one letter.
 * - **The copy says "pull", never "draw"** (docs/messaging.md). Still tiles only, never scaled.
 */
import { useState } from "react";
import { ALPHABET, GRAILS, LETTER_SLOTS, TOTAL_SLOTS } from "@/lib/economy";
import { PACK_DRAWS, fmtOdds, isLow, letterOdds, packOdds, packsPer } from "@/lib/letterOdds";
import { article } from "@/lib/wordNeed";
import { TileCharacter } from "./TileCharacter";
import { Part } from "./market/bits";
import { Pill, Segmented } from "./primitives";

const GRAIL_SET: ReadonlySet<string> = new Set(GRAILS);

/** "q", "q and x", "q, x, and z": every name, with the Oxford comma. */
function allOf(names: readonly string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

/**
 * What the list says about the chain's supply read while it has no answer. The practice game has no
 * supply (and its disabled query reads as pending forever), so it is asked first.
 */
export function supplyStatus(chainBacked: boolean, hasData: boolean, isPending: boolean): "checking" | "failed" | undefined {
  if (!chainBacked || hasData) return undefined;
  return isPending ? "checking" : "failed";
}

type OddsBasis = "pull" | "pack";
type OddsSort = "az" | "rare";

export function LetterOdds({
  available,
  caps,
  status,
  held,
  heldUpper,
  onFindMarket,
  onNeedsDictionary,
  onOpenLetterpress,
  className = "",
}: {
  /** Per letter, A to Z: how many can still be minted. Absent = every letter is open. */
  available?: readonly number[];
  /** Per letter, A to Z: how many can ever exist, from the chain. Needed to call a letter low. */
  caps?: readonly number[];
  /** The chain game's supply read, while it has no answer: still loading, or failed. */
  status?: "checking" | "failed";
  /** Optional player lowercase letter counts (A to Z) for quiet bag indicators & inspector. */
  held?: readonly number[];
  /** Optional player uppercase letter counts (A to Z) shown in the inspector if > 0. */
  heldUpper?: readonly number[];
  /** Optional jump to the Market's Letters shelf opened on this letter. */
  onFindMarket?: (letter: string) => void;
  /** Optional jump to the Dictionary filtered to words needing this letter. */
  onNeedsDictionary?: (letter: string) => void;
  /** Optional jump to the Letterpress tab for the 5 Grails. */
  onOpenLetterpress?: () => void;
  className?: string;
}) {
  const [basis, setBasis] = useState<OddsBasis>("pull");
  const [sort, setSort] = useState<OddsSort>("az");
  const [selected, setSelected] = useState<string | null>(null);

  const odds = letterOdds(available);
  const soldOut = available ? ALPHABET.filter((_, i) => (available[i] ?? 0) <= 0).map((ch) => ch.toLowerCase()) : [];
  // Only show per-compartment bag counts when the player actually holds at least one letter, so
  // an unconnected visitor or brand-new wallet never sees 26 "need" badges.
  const showBag = Boolean((held && held.some((n) => n > 0)) || (heldUpper && heldUpper.some((n) => n > 0)));

  // The rarest letter still available to pull: the one a player asks "how often?" about.
  let rarest = -1;
  odds.forEach((p, i) => {
    if (p > 0 && (rarest < 0 || p < odds[rarest])) rarest = i;
  });

  const entries = ALPHABET.map((upper, i) => {
    const ch = upper.toLowerCase();
    const p = odds[i];
    const pPack = packOdds(p, PACK_DRAWS);
    const left = available?.[i];
    const gone = left !== undefined && left <= 0;
    const low = left !== undefined && caps?.[i] !== undefined && isLow(left, caps[i]);
    const grail = GRAIL_SET.has(upper);
    return {
      ch,
      upper,
      p,
      pPack,
      packs: packsPer(p, PACK_DRAWS),
      slots: LETTER_SLOTS[upper] ?? 0,
      left,
      gone,
      low,
      grail,
      heldLower: held?.[i] ?? 0,
      heldUpper: heldUpper?.[i] ?? 0,
    };
  });

  const maxMetric = Math.max(...entries.map((e) => (basis === "pack" ? e.pPack : e.p)));
  const ordered =
    sort === "rare"
      ? [...entries].sort((a, b) => {
          if (a.gone !== b.gone) return a.gone ? 1 : -1;
          return a.p - b.p || a.ch.localeCompare(b.ch);
        })
      : entries;

  const inspected = selected ? entries.find((e) => e.ch === selected) ?? null : null;

  return (
    <Part title="Letter odds" aside={`A pack is ${PACK_DRAWS} pulls`} className={className}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <p className="min-w-0 flex-1 text-sm text-ink/70">
          Every pull gets one letter, at these odds: each letter’s share of the {TOTAL_SLOTS.toLocaleString("en-US")} letters in the
          dictionary’s words. Tap a letter for details.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            className="text-xs"
            value={basis}
            onChange={setBasis}
            options={[
              { value: "pull", label: "Per pull" },
              { value: "pack", label: "Per pack" },
            ]}
          />
          <Segmented
            className="text-xs"
            value={sort}
            onChange={setSort}
            options={[
              { value: "az", label: "A–Z" },
              { value: "rare", label: "Rarest" },
            ]}
          />
        </div>
      </div>

      {/* 26 engraved compartments + 2-slot colophon = 28 cells (7x4 on desktop, 4x7 on phone). */}
      <ul className="mint-tray">
        {ordered.map((e) => {
          const val = basis === "pack" ? e.pPack : e.p;
          const pctW = maxMetric > 0 ? Math.max(4, (val / maxMetric) * 100) : 0;
          const isSelected = selected === e.ch;
          const packsRounded = Number.isFinite(e.packs) ? Math.round(e.packs) : 0;
          return (
            <li key={e.upper} data-letter={e.ch} data-grail={e.grail ? "true" : undefined} className="mint-slot">
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelected((cur) => (cur === e.ch ? null : e.ch))}
                className={`mint-cell ${e.grail ? "is-grail" : ""} ${e.gone ? "is-gone" : ""}`}
              >
                <span className="sr-only">{e.ch}:</span>
                {(e.grail || showBag) && (
                  <span className="flex min-h-[12px] w-full items-center justify-between text-[11px] leading-none">
                    <span aria-hidden className={e.grail ? "mint-grail-pip" : ""} />
                    {showBag ? (
                      <span className={`fact ${e.heldLower === 0 ? "text-teal-ink" : "text-ink/50"}`}>
                        {e.heldLower === 0 ? "need" : `×${e.heldLower}`}
                      </span>
                    ) : null}
                  </span>
                )}
                <span aria-hidden className={`shrink-0 ${e.gone ? "opacity-35" : ""}`}>
                  <TileCharacter char={e.ch} size={30} detail="tile" still />
                </span>
                <span className="fig text-sm leading-tight">{e.gone ? "–" : fmtOdds(val)}</span>
                {e.gone ? (
                  <span className="text-xs font-medium leading-tight text-ink/70">Sold out</span>
                ) : e.low ? (
                  <span className="text-xs font-medium leading-tight text-candy-ink">{e.left!.toLocaleString("en-US")} left</span>
                ) : basis === "pack" && packsRounded > 0 ? (
                  <span className="fact text-[11px] leading-tight text-ink/60">1 in {packsRounded.toLocaleString("en-US")}</span>
                ) : null}
                <span aria-hidden className="mint-gauge">
                  <span className="mint-gauge-fill" style={{ width: e.gone ? "0%" : `${pctW}%` }} />
                </span>
              </button>
            </li>
          );
        })}

        <li className="mint-colophon">
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink/50">
            {rarest >= 0 ? "Rarest pull" : "Supply"}
          </span>
          {rarest >= 0 ? (
            <p className="text-xs leading-snug text-ink/85">
              About 1 pack in {Math.round(packsPer(odds[rarest])).toLocaleString("en-US")} has {article(ALPHABET[rarest])}{" "}
              {ALPHABET[rarest].toLowerCase()}.
            </p>
          ) : (
            <p className="text-xs leading-snug text-ink/70">No letters left in packs.</p>
          )}
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink/65">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="mint-grail-pip" />5 Grails
            </span>
            {showBag && (
              <span>
                <strong className="font-semibold text-teal-ink">need</strong> = 0 in bag
              </span>
            )}
          </div>
        </li>
      </ul>

      {/* M4: Tap-a-letter Specimen Inspector */}
      {inspected && (
        <div role="region" aria-label={`Letter ${inspected.ch} details`} className="mint-inspector">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span aria-hidden className={`shrink-0 ${inspected.gone ? "opacity-35" : ""}`}>
                <TileCharacter char={inspected.ch} size={38} detail="tile" still />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="font-display text-sm font-extrabold">Letter “{inspected.ch}”</h3>
                  {inspected.grail && <Pill tone="gold">Grail</Pill>}
                  {inspected.low && <Pill tone="candy">{inspected.left!.toLocaleString("en-US")} left</Pill>}
                  {inspected.gone && <Pill>Sold out</Pill>}
                </div>
                <dl className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5">
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-ink/60">Per pull</dt>
                    <dd className="fig text-sm">{inspected.gone ? "–" : fmtOdds(inspected.p)}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-ink/60">In a pack of {PACK_DRAWS}</dt>
                    <dd className="fig text-sm">
                      {inspected.gone
                        ? "–"
                        : `${fmtOdds(inspected.pPack)} (1 in ${Math.round(inspected.packs).toLocaleString("en-US")})`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-ink/60">Dictionary slots</dt>
                    <dd className="fig text-sm">{inspected.slots.toLocaleString("en-US")}</dd>
                  </div>
                  {held && (
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-ink/60">In your bag</dt>
                      <dd className={`fig text-sm ${inspected.heldLower === 0 ? "text-teal-ink" : ""}`}>
                        {inspected.heldLower}
                        {inspected.heldUpper > 0 && (
                          <span className="fact ml-1 text-xs text-ink/65">(+{inspected.heldUpper} CAPS)</span>
                        )}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onFindMarket && (
                <button
                  type="button"
                  onClick={() => onFindMarket(inspected.ch)}
                  className="press rounded-lg border-2 border-ink bg-card px-2.5 py-1.5 text-xs font-bold text-teal-ink"
                >
                  Find {inspected.ch} in Market
                </button>
              )}
              {onNeedsDictionary && (
                <button
                  type="button"
                  onClick={() => onNeedsDictionary(inspected.ch)}
                  className="press rounded-lg border-2 border-ink bg-card px-2.5 py-1.5 text-xs font-bold text-ink"
                >
                  Words needing {inspected.ch}
                </button>
              )}
              {inspected.grail && onOpenLetterpress && (
                <button
                  type="button"
                  onClick={onOpenLetterpress}
                  className="press rounded-lg border-2 border-ink bg-gold/25 px-2.5 py-1.5 text-xs font-bold text-ink"
                >
                  Letterpress
                </button>
              )}
              <button
                type="button"
                aria-label="Close letter details"
                onClick={() => setSelected(null)}
                className="press grid h-7 w-7 place-items-center rounded-full border-2 border-ink bg-card text-sm font-extrabold leading-none"
              >
                ×
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-2.5 space-y-1 text-xs text-ink/70">
        {soldOut.length === ALPHABET.length ? (
          // Nothing is left to pull, so nothing "comes up more often" (Bugbot on #228).
          <p>Every letter is sold out, so nothing is left to pull. Letters still change hands in the Market.</p>
        ) : (
          soldOut.length > 0 && (
            <p>
              {soldOut.length > 4 ? `${soldOut.length} letters` : allOf(soldOut)} {soldOut.length === 1 ? "is" : "are"} sold out and can’t be pulled,
              so every other letter comes up more often. The odds above already count that.
            </p>
          )
        )}
        {status === "checking" && <p aria-live="polite">Checking which letters can still be pulled…</p>}
        {status === "failed" && <p>Couldn’t check which letters have sold out. These are the odds with none sold out; a sold-out letter is never pulled.</p>}
      </div>
    </Part>
  );
}
