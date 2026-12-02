"use client";
/**
 * Letterpress — post-launch Grail press (Collect group).
 *
 * Pre-launch state ("Coming soon"): explains the locked mechanics, daily allowance, fee split,
 * and reserved Grail pool derived directly from `@/lib/economy` (`GRAILS`, `LETTER_FORGE_CAP`,
 * `TOTAL_FORGE_CAP`, `FORGE_MULTIPLE`). Nothing can be pressed until `Letterpress.sol` deploys
 * and wires into `Letters.setForger`.
 */
import { FORGE_MULTIPLE, GRAILS, LETTER_FORGE_CAP, TOTAL_FORGE_CAP } from "@/lib/economy";
import { DEFAULT_PARAMS } from "@/lib/params";
import { GameIcon } from "../GameIcon";
import { TileCharacter } from "../TileCharacter";
import { Card, Pill } from "../primitives";

/** Target USD fee per press (pegged at 2× pack price, paid in $WORD). */
const PRESS_FEE_USD = DEFAULT_PARAMS.prices.pack * 2;
const PRESS_FEE_TEXT = `$${PRESS_FEE_USD.toFixed(2)}`;

const GRAIL_RESERVE = GRAILS.map((ch) => {
  const cap = LETTER_FORGE_CAP[ch] ?? 0;
  const pct = TOTAL_FORGE_CAP > 0 ? ((cap / TOTAL_FORGE_CAP) * 100).toFixed(1) : "0.0";
  return { ch, cap, pct };
});

export function LetterpressScreen() {
  return (
    <div className="space-y-3">
      {/* Mobile title row (desktop shows the page title in TopBar) */}
      <div className="flex flex-wrap items-center gap-2 md:hidden">
        <h1 className="font-display text-2xl font-extrabold">Letterpress</h1>
        <Pill tone="gold">Coming soon</Pill>
      </div>

      {/* Hero card */}
      <Card tint="gold">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex max-w-[56ch] items-start gap-3">
            <GameIcon name="letterpress" size={36} className="mt-0.5 shrink-0" />
            <div>
              <h2 className="font-display text-lg font-extrabold leading-snug">
                Press five extra letters into a Grail
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-ink/70">
                Letterpress opens after launch once primary letter packs mature. Burn any 5 loose lowercase
                letters plus a {PRESS_FEE_TEXT} fee (paid in $WORD) to press 1 guaranteed rare Grail letter
                from a separate reserve. Never a miss. Up to 1 press per profile each day.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Pill>1 press / day</Pill>
            <Pill tone="gold">Coming soon</Pill>
          </div>
        </div>
      </Card>

      {/* 3-step recipe overview */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border-2 border-ink/20 bg-card p-3.5">
          <Pill className="mb-2">Step 1</Pill>
          <h3 className="font-display text-sm font-extrabold">Pick 5 lowercase letters</h3>
          <p className="mt-1 text-xs leading-relaxed text-ink/70">
            Any loose lowercase letters from your Collection. Spelled words and UPPERCASE letters stay
            untouched.
          </p>
        </div>

        <div className="rounded-2xl border-2 border-ink/20 bg-card p-3.5">
          <Pill className="mb-2">Step 2</Pill>
          <h3 className="font-display text-sm font-extrabold">Pay {PRESS_FEE_TEXT} in $WORD</h3>
          <p className="mt-1 text-xs leading-relaxed text-ink/70">
            Pegged at <span className="fact">2× pack price</span>. Standard split:{" "}
            <span className="fact">75% Pool · 10% Jackpot · 10% Burn · 5% Treasury</span>. One tap with smart
            wallets.
          </p>
        </div>

        <div className="rounded-2xl border-2 border-ink/20 bg-card p-3.5">
          <Pill tone="gold" className="mb-2">
            Step 3
          </Pill>
          <h3 className="font-display text-sm font-extrabold">Receive 1 guaranteed Grail</h3>
          <p className="mt-1 text-xs leading-relaxed text-ink/70">
            Always presses a v, z, x, j, or q pulled proportionally from the reserve. Limit{" "}
            <span className="fact">1 per profile per UTC day</span>.
          </p>
        </div>
      </div>

      {/* Reserved Grail pool */}
      <Card>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-extrabold">Reserved Grail pool</h3>
            <p className="mt-0.5 text-xs text-ink/70">
              Set aside in the Letters contract at deploy (
              <span className="fact">{FORGE_MULTIPLE}× dictionary slots on the 5 Grails</span>). Separate from
              primary packs.
            </p>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="fig text-lg">{TOTAL_FORGE_CAP.toLocaleString("en-US")}</span>
            <span className="text-xs text-ink/70">letters reserved</span>
          </div>
        </div>

        <ul className="grid grid-cols-5 gap-2">
          {GRAIL_RESERVE.map((entry) => (
            <li
              key={entry.ch}
              data-grail={entry.ch.toLowerCase()}
              className="flex flex-col items-center gap-1 rounded-xl border-[1.5px] border-ink/15 bg-paper px-1.5 py-2.5 text-center"
            >
              <span className="sr-only">{entry.ch.toLowerCase()}:</span>
              <span aria-hidden="true">
                <TileCharacter char={entry.ch.toLowerCase()} size={36} detail="tile" still />
              </span>
              <span className="fig text-sm">{entry.cap}</span>
              <span className="fact text-xs text-ink/70">{entry.pct}%</span>
            </li>
          ))}
        </ul>
      </Card>

      <p className="text-xs leading-relaxed text-ink/70">
        Nothing can be pressed yet: the Letterpress hook in the Letters contract starts disabled at deploy and
        switches on only when Letterpress opens.
      </p>
    </div>
  );
}
