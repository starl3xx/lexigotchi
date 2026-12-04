"use client";
/**
 * Letterpress — recurring 48-hour weekend Grail press (Collect group).
 *
 * Three live states, driven by `/api/letterpress/status`:
 *  1. **Pre-launch (`!deployed`)**: explains the 48-hour weekend cadence (Sat 00:00 to Mon 00:00 UTC,
 *     2 presses per profile), $2.00 fee pegged to 2x pack price, and the 875-Grail reserve.
 *  2. **Closed between weekends (`deployed && !open`)**: anticipation & prep view with live countdown,
 *     one-tap reminder setup, Press #1 / Press #2 readiness against the player's free loose lowercase
 *     letters (excluding letters listed for sale), quick Mint/Market jumps, and live reserve odds.
 *  3. **Open weekend (`deployed && open`)**: interactive 5-letter workbench, live `left / max` weekend
 *     counter, inline Heavy Screw Press theater animation during commit -> auto-reveal, living Grail
 *     result celebration, and live Grail reserve & odds.
 */
import { useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ALPHABET, FORGE_MULTIPLE, GRAILS, LETTER_FORGE_CAP, TOTAL_FORGE_CAP } from "@/lib/economy";
import { DEFAULT_PARAMS } from "@/lib/params";
import { fmtWord } from "@/lib/wordAmount";
import {
  LETTERS_PER_PRESS,
  formatCountdown,
  formatShortCountdown,
  type LetterpressPendingCommit,
  type LetterpressPoolEntry,
  type LetterpressStatus,
} from "@/lib/letterpress";
import { GameCtx, spendLower, wordUnit } from "../state";
import { isSignedOut } from "../signedOut";
import { GameIcon } from "../GameIcon";
import { TileCharacter } from "../TileCharacter";
import { Button, Card, Pill } from "../primitives";
import { useLetterpressPress, useLetterpressStatus, type PressPhase } from "../useLetterpress";

/** Target USD fee per press (pegged at 2x pack price, paid in $WORD). */
const PRESS_FEE_USD = DEFAULT_PARAMS.prices.pack * 2;
const PRESS_FEE_TEXT = `$${PRESS_FEE_USD.toFixed(2)}`;

const STATIC_RESERVE: LetterpressPoolEntry[] = GRAILS.map((ch) => {
  const index = ch.charCodeAt(0) - 65;
  const cap = LETTER_FORGE_CAP[ch] ?? 0;
  const oddsPct = TOTAL_FORGE_CAP > 0 ? (cap / TOTAL_FORGE_CAP) * 100 : 0;
  return { letter: ch.toLowerCase(), index, cap, minted: 0, left: cap, oddsPct };
});

function useNowSeconds(active: boolean) {
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    if (!active) return;
    setNowSec(Math.floor(Date.now() / 1000));
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 30_000);
    return () => window.clearInterval(id);
  }, [active]);
  return nowSec;
}

function nextWindowDayLabel(opensAt: number): string {
  if (!opensAt) return "Saturday";
  const d = new Date(opensAt * 1000);
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return days[d.getUTCDay()] ?? "Saturday";
}

function ReserveGrid({
  entries,
  totalLeft,
  totalCap,
  highlightIndex,
  subtitle,
}: {
  entries: readonly LetterpressPoolEntry[];
  totalLeft: number;
  totalCap: number;
  highlightIndex?: number | null;
  subtitle: ReactNode;
}) {
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-extrabold">Reserved Grail pool</h3>
          <p className="mt-0.5 text-xs text-ink/70">{subtitle}</p>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="fig text-lg">{totalLeft.toLocaleString("en-US")}</span>
          <span className="text-xs text-ink/70">
            {totalLeft === totalCap ? "letters reserved" : `/ ${totalCap.toLocaleString("en-US")} left`}
          </span>
        </div>
      </div>

      <ul className="grid grid-cols-5 gap-2">
        {entries.map((entry) => {
          const pct = entry.oddsPct.toFixed(1);
          const barPct = entry.cap > 0 ? Math.round((entry.left / entry.cap) * 100) : 0;
          const lit = highlightIndex === entry.index;
          return (
            <li
              key={entry.letter}
              data-grail={entry.letter}
              className={`flex flex-col items-center gap-1 rounded-xl border-[1.5px] px-1.5 py-2.5 text-center ${
                lit ? "border-gold-ink/40 bg-gold/20" : "border-ink/15 bg-paper"
              }`}
            >
              <span className="sr-only">{entry.letter}:</span>
              <span aria-hidden="true">
                <TileCharacter char={entry.letter} size={36} detail="tile" still />
              </span>
              <span className="fig text-sm">{entry.left}</span>
              <span className="h-1.5 w-full max-w-[48px] overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
                <span className="block h-full rounded-full bg-gold" style={{ width: `${barPct}%` }} />
              </span>
              <span className="fact text-xs text-ink/70">{pct}%</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function RecipeStrip({ compact = false }: { compact?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border-2 border-ink/20 bg-card p-3.5">
        <Pill className="mb-2">Step 1</Pill>
        <h3 className="font-display text-sm font-extrabold">
          {compact ? "Save 5 to 10 spare letters" : "Pick 5 lowercase letters"}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-ink/70">
          Any loose lowercase letters not listed for sale. Spelled words and UPPERCASE letters stay untouched.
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
          <span className="fact">2 per profile per 48h weekend</span>.
        </p>
      </div>
    </div>
  );
}

function ScrewPressTheater({
  inputs,
  phase,
  mintedLetter,
}: {
  inputs: readonly string[];
  phase: PressPhase;
  mintedLetter: string | null;
}) {
  const down = phase === "signing" || phase === "pressing";
  const revealed = phase === "done" && mintedLetter;
  const caption =
    phase === "voucher"
      ? "Checking weekend allowance…"
      : phase === "signing"
        ? "Confirm in your wallet to lock 5 letters in the chase…"
        : phase === "pressing"
          ? "Pressing 5 letters into 1 Grail…"
          : revealed
            ? `Freshly pressed: ${mintedLetter}`
            : "Ready in the chase";

  return (
    <div className="char-stage relative mb-3 flex flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-ink bg-paper px-4 py-5 text-center">
      {/* Screw press platen bar */}
      <div
        className={`flex flex-col items-center transition-transform duration-500 ${
          down ? "translate-y-4" : revealed ? "-translate-y-2" : "translate-y-0"
        }`}
        aria-hidden="true"
      >
        <div className="h-2 w-24 rounded-full border-2 border-ink bg-gold" />
        <div className="h-4 w-3 border-x-2 border-ink bg-ink/30" />
        <div className="h-3.5 w-44 rounded-md border-2 border-ink bg-ink/80" />
      </div>

      {/* Type blocks or revealed Grail */}
      <div className="mt-4 flex min-h-[76px] items-center justify-center">
        {revealed ? (
          <TileCharacter char={mintedLetter} size={74} state="celebrate" detail="full" />
        ) : (
          <div className={`flex items-center gap-2 transition-all duration-300 ${down ? "scale-y-75 opacity-75" : ""}`}>
            {inputs.map((ch, i) => (
              <span
                key={`${ch}-${i}`}
                className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-ink bg-card font-display text-lg font-extrabold text-ink"
              >
                {ch}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Iron chase bed */}
      <div className="mt-2 h-2 w-52 rounded-full border-2 border-ink bg-ink/20" aria-hidden="true" />
      <p className="mt-2 text-xs font-medium text-ink/70">{caption}</p>
    </div>
  );
}

/** Pre-launch view (mainnet before Letterpress deploys, and unit test default). */
function PrelaunchView() {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 md:hidden">
        <h1 className="font-display text-2xl font-extrabold">Letterpress</h1>
        <Pill tone="gold">Coming soon</Pill>
      </div>

      <Card tint="gold">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex max-w-[56ch] items-start gap-3">
            <GameIcon name="letterpress" size={36} className="mt-0.5 shrink-0" place="picture" />
            <div>
              <h2 className="font-display text-lg font-extrabold leading-snug">
                Press five extra letters into a Grail
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-ink/70">
                Letterpress opens on weekends for 48 hours (Sat 00:00 to Mon 00:00 UTC). Burn any 5 loose
                lowercase letters plus a {PRESS_FEE_TEXT} fee (paid in $WORD) to press 1 guaranteed rare
                Grail letter from a separate reserve. Never a miss. Up to 2 presses per profile each weekend.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Pill>2 presses / weekend</Pill>
            <Pill tone="gold">Coming soon</Pill>
          </div>
        </div>
      </Card>

      <RecipeStrip />

      <ReserveGrid
        entries={STATIC_RESERVE}
        totalLeft={TOTAL_FORGE_CAP}
        totalCap={TOTAL_FORGE_CAP}
        subtitle={
          <>
            Set aside in the Letters contract at deploy (
            <span className="fact">{FORGE_MULTIPLE}× dictionary slots on the 5 Grails</span>). Separate from
            primary packs.
          </>
        }
      />

      <p className="text-xs leading-relaxed text-ink/70">
        Nothing can be pressed yet: the Letterpress hook in the Letters contract starts disabled at deploy
        and switches on only when the Letterpress opens.
      </p>
    </div>
  );
}

/** Banner shown whenever the connected wallet has an unrevealed Letterpress commit onchain. */
function PendingPressBanner({
  pending,
  nowSec,
  busy,
  onResume,
  onRecover,
}: {
  pending: LetterpressPendingCommit;
  nowSec: number;
  busy: boolean;
  onResume?: (commitId: string) => Promise<void> | void;
  onRecover?: (commitId: string) => Promise<void> | void;
}) {
  const canRecover = nowSec >= pending.canRecoverAt;
  const recoverIn = !canRecover ? formatCountdown(pending.canRecoverAt, nowSec) : null;
  return (
    <Card tint="gold" className="border-gold-ink/40">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-extrabold text-ink">Unfinished press waiting</h2>
          <p className="mt-0.5 text-xs text-ink/70">
            Your 5 letters are held onchain for commit #{pending.commitId}. Finish the reveal to claim your Grail
            {canRecover
              ? ", or return your 5 escrowed letters."
              : recoverIn
                ? `. If it still won’t finish, you can return your 5 letters in ${recoverIn}.`
                : "."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onResume && (
            <Button size="sm" variant="teal" disabled={busy} onClick={() => void onResume(pending.commitId)}>
              {busy ? "Finishing…" : "Finish press"}
            </Button>
          )}
          {onRecover && canRecover && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void onRecover(pending.commitId)}>
              Return 5 letters
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

/** Closed between weekends — anticipation & prep view. */
export function LetterpressClosedView({
  status,
  nowSec,
  freeLower,
  unit,
  signedOut,
  busy = false,
  onRemind,
  onNavMint,
  onNavMarket,
  onResume,
  onRecover,
}: {
  status: LetterpressStatus;
  nowSec: number;
  freeLower: number;
  unit: string;
  signedOut: boolean;
  busy?: boolean;
  onRemind?: () => void;
  onNavMint?: () => void;
  onNavMarket?: () => void;
  onResume?: (commitId: string) => Promise<void> | void;
  onRecover?: (commitId: string) => Promise<void> | void;
}) {
  const opensAt = status.window.opensAt;
  const countdown = opensAt > nowSec ? formatCountdown(opensAt, nowSec) : null;
  const shortCd = opensAt > nowSec ? formatShortCountdown(opensAt, nowSec) : null;
  const dayLabel = nextWindowDayLabel(opensAt);
  const slot1Ready = freeLower >= LETTERS_PER_PRESS;
  const slot2Ready = freeLower >= LETTERS_PER_PRESS * 2;
  const readyCount = slot2Ready ? 2 : slot1Ready ? 1 : 0;
  const feeOne = status.priceWord > 0 ? `${fmtWord(status.priceWord)} ${unit}` : `${PRESS_FEE_TEXT} in ${unit}`;
  const feeTwo = status.priceWord > 0 ? `${fmtWord(status.priceWord * 2)} ${unit}` : `$${(PRESS_FEE_USD * 2).toFixed(2)} in ${unit}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 md:hidden">
        <h1 className="font-display text-2xl font-extrabold">Letterpress</h1>
        <Pill tone="gold">{status.paused ? "Paused" : shortCd ? `Opens in ${shortCd}` : "Closed"}</Pill>
      </div>

      {status.pendingCommit && (
        <PendingPressBanner
          pending={status.pendingCommit}
          nowSec={nowSec}
          busy={busy}
          onResume={onResume}
          onRecover={onRecover}
        />
      )}

      {/* Hero anticipation card */}
      <Card tint="gold">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex max-w-[54ch] items-start gap-3">
            <GameIcon name="letterpress" size={36} className="mt-0.5 shrink-0" place="picture" />
            <div>
              <h2 className="font-display text-lg font-extrabold leading-snug">
                {status.paused
                  ? "Weekend Letterpress is paused"
                  : `Next Weekend Press opens ${dayLabel}`}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-ink/70">
                Open every weekend for 48 hours (<span className="fact">Sat 00:00 to Mon 00:00 UTC</span>).
                Burn 5 loose lowercase letters plus {PRESS_FEE_TEXT} in {unit} to press 1 guaranteed Grail.
                Up to {status.maxPerProfile} presses per profile each weekend.
              </p>
            </div>
          </div>

          <div className="flex flex-col items-start gap-2 sm:items-end">
            {countdown && !status.paused && (
              <div className="cel-sm inline-flex items-center gap-2 rounded-xl bg-card px-3 py-1.5">
                <span className="text-xs text-ink/70">Opens in</span>
                <span className="fig text-sm">{countdown}</span>
              </div>
            )}
            {onRemind && (
              <Button size="sm" variant="ghost" onClick={onRemind}>
                Set weekend reminder
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Your Weekend Readiness */}
      <Card>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-extrabold">Your weekend readiness</h3>
            <p className="mt-0.5 text-xs text-ink/70">
              {signedOut ? (
                "Connect a wallet to check how many spare lowercase letters you have ready."
              ) : readyCount === 2 ? (
                <>
                  You have <span className="fig text-ink">{freeLower}</span> free loose lowercase letters, enough for both weekend presses.
                </>
              ) : readyCount === 1 ? (
                <>
                  You have <span className="fig text-ink">{freeLower}</span> free loose lowercase letters: ready for Press #1 ({LETTERS_PER_PRESS * 2 - freeLower} more for Press #2).
                </>
              ) : (
                <>
                  You have <span className="fig text-ink">{freeLower}</span> free loose lowercase {freeLower === 1 ? "letter" : "letters"}: need {LETTERS_PER_PRESS - freeLower} more for Press #1.
                </>
              )}
            </p>
          </div>
          {!signedOut && (
            <Pill tone={readyCount === 2 ? "teal" : readyCount === 1 ? "gold" : "neutral"}>
              {readyCount} / {status.maxPerProfile} ready
            </Pill>
          )}
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5 ${
              !signedOut && slot1Ready ? "border-teal bg-teal/10" : "border-dashed border-ink/20 bg-paper"
            }`}
          >
            <div>
              <div className="font-display text-sm font-extrabold">Press #1</div>
              <div className="text-xs text-ink/70">
                {signedOut
                  ? "5 loose lowercase letters"
                  : slot1Ready
                    ? "5 loose letters ready"
                    : `${Math.min(freeLower, LETTERS_PER_PRESS)} / ${LETTERS_PER_PRESS} loose letters`}
              </div>
            </div>
            {!signedOut && (
              <Pill tone={slot1Ready ? "teal" : "neutral"}>
                {slot1Ready ? "Ready" : `${LETTERS_PER_PRESS - freeLower} short`}
              </Pill>
            )}
          </div>

          {status.maxPerProfile >= 2 && (
            <div
              className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5 ${
                !signedOut && slot2Ready ? "border-teal bg-teal/10" : "border-dashed border-ink/20 bg-paper"
              }`}
            >
              <div>
                <div className="font-display text-sm font-extrabold">Press #2</div>
                <div className="text-xs text-ink/70">
                  {signedOut
                    ? "5 more loose lowercase letters"
                    : slot2Ready
                      ? "5 more loose letters ready"
                      : `${Math.max(0, freeLower - LETTERS_PER_PRESS)} / ${LETTERS_PER_PRESS} more letters`}
                </div>
              </div>
              {!signedOut && (
                <Pill tone={slot2Ready ? "teal" : "neutral"}>
                  {slot2Ready ? "Ready" : `${LETTERS_PER_PRESS * 2 - freeLower} short`}
                </Pill>
              )}
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-ink/15 pt-2.5">
          <span className="text-xs text-ink/70">
            Fee: <span className="fig text-ink">{feeOne}</span> per press (
            <span className="fact">≈{PRESS_FEE_TEXT} each · {feeTwo} for both</span>)
          </span>
          {(onNavMint || onNavMarket) && (
            <div className="flex items-center gap-3">
              {onNavMint && (
                <button
                  type="button"
                  onClick={onNavMint}
                  className="text-xs font-medium text-teal-ink underline underline-offset-2"
                >
                  Rip a pack
                </button>
              )}
              {onNavMarket && (
                <button
                  type="button"
                  onClick={onNavMarket}
                  className="text-xs font-medium text-teal-ink underline underline-offset-2"
                >
                  Browse Market
                </button>
              )}
            </div>
          )}
        </div>
      </Card>

      <ReserveGrid
        entries={status.pool}
        totalLeft={status.remainingPool}
        totalCap={TOTAL_FORGE_CAP}
        subtitle="Every press pulls proportionally from what’s left in the 875-Grail reserve. Never a miss."
      />

      <RecipeStrip compact />
    </div>
  );
}

/** Open 48-hour weekend press — interactive workbench. */
export function LetterpressOpenView({
  status,
  nowSec,
  availableByIndex,
  balance,
  unit,
  signedOut,
  phase,
  onPress,
  onResume,
  onRecover,
  onResetPhase,
  onOpenBalance,
  onNavMint,
  onToast,
}: {
  status: LetterpressStatus;
  nowSec: number;
  availableByIndex: readonly number[];
  balance: number;
  unit: string;
  signedOut: boolean;
  phase: PressPhase;
  onPress: (burnIndexes: readonly [number, number, number, number, number]) => Promise<{ ok: boolean; mintIndex?: number; error?: string }>;
  onResume?: (commitId: string) => Promise<{ ok: boolean; mintIndex?: number; error?: string }>;
  onRecover?: (commitId: string) => Promise<{ ok: boolean; error?: string }>;
  onResetPhase: () => void;
  onOpenBalance?: (need: number) => void;
  onNavMint?: () => void;
  onToast?: (msg: string, tone?: "good" | "bad" | "info") => void;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [lastInputs, setLastInputs] = useState<string[]>([]);
  const [lastMinted, setLastMinted] = useState<number | null>(null);

  const isBusy = phase === "voucher" || phase === "signing" || phase === "pressing";
  const pressesLeft = Math.max(0, status.maxPerProfile - status.used);
  const windowSoldOut = status.windowCap > 0 && status.windowCount >= status.windowCap;
  const poolEmpty = status.remainingPool <= 0;
  const outOfPresses = pressesLeft <= 0;
  const closesIn = status.window.closesAt > nowSec ? formatShortCountdown(status.window.closesAt, nowSec) : null;
  const nextPressNumber = Math.min(status.maxPerProfile, status.used + 1);
  const shortWord = !signedOut && status.priceWord > 0 && balance < status.priceWord;

  const selectedCounts = useMemo(() => {
    const counts = new Array<number>(26).fill(0);
    for (const idx of selected) counts[idx] = (counts[idx] ?? 0) + 1;
    return counts;
  }, [selected]);

  const bagItems = useMemo(() => {
    const out: { idx: number; ch: string; avail: number }[] = [];
    for (let i = 0; i < 26; i++) {
      const total = availableByIndex[i] ?? 0;
      if (total <= 0) continue;
      out.push({ idx: i, ch: ALPHABET[i].toLowerCase(), avail: Math.max(0, total - (selectedCounts[i] ?? 0)) });
    }
    return out.sort((a, b) => b.avail - a.avail || a.idx - b.idx);
  }, [availableByIndex, selectedCounts]);

  const totalFree = availableByIndex.reduce((a, b) => a + b, 0);

  const addSlot = (idx: number) => {
    if (selected.length >= LETTERS_PER_PRESS || isBusy || outOfPresses) return;
    if ((availableByIndex[idx] ?? 0) - (selectedCounts[idx] ?? 0) <= 0) return;
    setSelected((prev) => [...prev, idx]);
  };

  const removeSlot = (pos: number) => {
    if (isBusy) return;
    setSelected((prev) => prev.filter((_, i) => i !== pos));
  };

  const autoPickFive = () => {
    if (isBusy || outOfPresses) return;
    const picks: number[] = [];
    const sorted = availableByIndex
      .map((cnt, idx) => ({ idx, cnt }))
      .filter((x) => x.cnt > 0)
      // Prefer common non-grails first so players don't accidentally burn a Grail
      .sort((a, b) => {
        const aGrail = GRAILS.includes(ALPHABET[a.idx]) ? 1 : 0;
        const bGrail = GRAILS.includes(ALPHABET[b.idx]) ? 1 : 0;
        if (aGrail !== bGrail) return aGrail - bGrail;
        return b.cnt - a.cnt;
      });
    for (const item of sorted) {
      let n = item.cnt;
      while (n > 0 && picks.length < LETTERS_PER_PRESS) {
        picks.push(item.idx);
        n--;
      }
      if (picks.length === LETTERS_PER_PRESS) break;
    }
    setSelected(picks);
  };

  const handlePress = async () => {
    if (selected.length !== LETTERS_PER_PRESS || isBusy || outOfPresses || poolEmpty || windowSoldOut) return;
    if (shortWord && onOpenBalance) {
      onOpenBalance(status.priceWord);
      return;
    }
    const tuple = [selected[0], selected[1], selected[2], selected[3], selected[4]] as const;
    setLastInputs(tuple.map((i) => ALPHABET[i].toLowerCase()));
    setLastMinted(null);
    const res = await onPress(tuple);
    if (res.ok && typeof res.mintIndex === "number") {
      setSelected([]);
      setLastMinted(res.mintIndex);
      const ch = ALPHABET[res.mintIndex]?.toLowerCase() ?? "grail";
      onToast?.(`You pressed a ${ch}! It’s in your Collection.`, "good");
    } else if (!res.ok && res.error) {
      onToast?.(res.error, "bad");
    }
  };

  const handleResume = async (commitId: string) => {
    if (!onResume || isBusy) return;
    setLastMinted(null);
    const res = await onResume(commitId);
    if (res.ok && typeof res.mintIndex === "number") {
      setLastMinted(res.mintIndex);
      const ch = ALPHABET[res.mintIndex]?.toLowerCase() ?? "grail";
      onToast?.(`You pressed a ${ch}! It’s in your Collection.`, "good");
    } else if (!res.ok && res.error) {
      onToast?.(res.error, "bad");
    }
  };

  const handleRecover = async (commitId: string) => {
    if (!onRecover || isBusy) return;
    const res = await onRecover(commitId);
    if (res.ok) {
      onToast?.("Your 5 escrowed letters are back in your Collection.", "good");
    } else if (res.error) {
      onToast?.(res.error, "bad");
    }
  };

  const mintedChar = lastMinted !== null ? (ALPHABET[lastMinted]?.toLowerCase() ?? null) : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 md:hidden">
        <h1 className="font-display text-2xl font-extrabold">Letterpress</h1>
        <Pill tone="teal">{closesIn ? `Open · ${closesIn} left` : "Open"}</Pill>
      </div>

      {status.pendingCommit && (
        <PendingPressBanner
          pending={status.pendingCommit}
          nowSec={nowSec}
          busy={isBusy}
          onResume={onResume ? handleResume : undefined}
          onRecover={onRecover ? handleRecover : undefined}
        />
      )}

      {/* Result celebration banner */}
      {mintedChar && phase === "done" && (
        <Card tint="gold">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <TileCharacter char={mintedChar} size={62} state="celebrate" detail="full" />
              <div>
                <h2 className="font-display text-lg font-extrabold">You pressed a {mintedChar}!</h2>
                <p className="mt-0.5 text-xs text-ink/70">
                  {pressesLeft > 0
                    ? `Added to your Collection. You still have ${pressesLeft} press left this weekend (Press #${nextPressNumber}).`
                    : "Added to your Collection. That’s all your presses for this weekend. Next window opens Saturday 00:00 UTC."}
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setLastMinted(null);
                onResetPhase();
              }}
            >
              Done
            </Button>
          </div>
        </Card>
      )}

      {/* Interactive Workbench */}
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-extrabold">Press 5 lowercase letters into 1 Grail</h2>
              <Pill tone={outOfPresses ? "neutral" : "teal"}>
                {outOfPresses
                  ? `This weekend: 0 / ${status.maxPerProfile} left`
                  : `This weekend: ${pressesLeft} / ${status.maxPerProfile} left`}
              </Pill>
            </div>
            <p className="mt-0.5 text-xs text-ink/70">
              {closesIn ? `Open for ${closesIn} more (closes Monday 00:00 UTC). ` : ""}
              Every press mints 1 guaranteed v, z, x, j, or q from the remaining reserve.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="ghost" disabled={isBusy || outOfPresses || totalFree < LETTERS_PER_PRESS} onClick={autoPickFive}>
              Pick 5 extras
            </Button>
            {selected.length > 0 && (
              <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => setSelected([])}>
                Clear
              </Button>
            )}
          </div>
        </div>

        {(isBusy || (phase === "done" && mintedChar)) && (
          <ScrewPressTheater inputs={lastInputs} phase={phase} mintedLetter={mintedChar} />
        )}

        {/* Selected 5 slots -> ? Grail + primary CTA */}
        <div className="rounded-2xl border-2 border-ink/15 bg-paper p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[0, 1, 2, 3, 4].map((pos) => {
                const idx = selected[pos];
                if (idx === undefined) {
                  return (
                    <span
                      key={pos}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-dashed border-ink/25 bg-card text-xs font-medium text-ink/70"
                    >
                      {pos + 1}
                    </span>
                  );
                }
                const ch = ALPHABET[idx].toLowerCase();
                return (
                  <button
                    key={`${pos}-${idx}`}
                    type="button"
                    disabled={isBusy}
                    onClick={() => removeSlot(pos)}
                    title={`Remove ${ch}`}
                    className="cel-sm press flex h-11 w-11 items-center justify-center rounded-xl bg-card font-display text-lg font-extrabold text-ink"
                  >
                    {ch}
                  </button>
                );
              })}
              <span className="px-1 text-base font-extrabold text-ink/70" aria-hidden="true">
                →
              </span>
              <span
                className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-gold-ink/40 bg-gold/25 font-display text-lg font-extrabold text-gold-ink"
                title="Guaranteed Grail letter"
              >
                ?
              </span>
            </div>

            <div className="flex flex-col items-start gap-1 sm:items-end">
              {signedOut ? (
                <Button variant="gold" disabled>
                  Connect wallet to press
                </Button>
              ) : shortWord ? (
                <Button variant="gold" onClick={() => onOpenBalance?.(status.priceWord)}>
                  Get {unit} to press
                </Button>
              ) : (
                <Button
                  variant="gold"
                  disabled={
                    isBusy ||
                    Boolean(status.pendingCommit) ||
                    outOfPresses ||
                    poolEmpty ||
                    windowSoldOut ||
                    selected.length < LETTERS_PER_PRESS
                  }
                  onClick={() => void handlePress()}
                >
                  {isBusy
                    ? "Pressing…"
                    : status.pendingCommit
                      ? "Finish waiting press first"
                      : outOfPresses
                      ? "Used all weekend presses"
                      : windowSoldOut
                        ? "Weekend batch full"
                        : poolEmpty
                          ? "Grail reserve empty"
                          : selected.length < LETTERS_PER_PRESS
                            ? `Pick ${LETTERS_PER_PRESS - selected.length} more ${LETTERS_PER_PRESS - selected.length === 1 ? "letter" : "letters"}`
                            : `Press #${nextPressNumber} · 1 rare letter`}
                </Button>
              )}
              <span className="text-xs text-ink/70">
                Fee: <span className="fig text-ink">{status.priceWord > 0 ? `${fmtWord(status.priceWord)} ${unit}` : PRESS_FEE_TEXT}</span>{" "}
                · <span className="fact">≈{PRESS_FEE_TEXT} at current {unit} price</span>
              </span>
            </div>
          </div>
        </div>

        {/* Loose lowercase bag picker */}
        <div className="mt-4">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-ink">Your free loose lowercase letters</span>
            <span className="text-xs text-ink/70">
              <span className="fig text-ink">{selected.length}</span> / <span className="fig text-ink">{LETTERS_PER_PRESS}</span> selected
            </span>
          </div>

          {signedOut ? (
            <p className="rounded-xl border border-dashed border-ink/20 bg-paper p-3 text-xs text-ink/70">
              Connect your wallet to pick 5 loose lowercase letters from your Collection.
            </p>
          ) : bagItems.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-ink/20 bg-paper p-3 text-xs text-ink/70">
              <span>You don’t have any free loose lowercase letters right now (letters listed for sale stay out of play).</span>
              {onNavMint && (
                <button type="button" onClick={onNavMint} className="font-medium text-teal-ink underline underline-offset-2">
                  Rip a pack
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {bagItems.map((item) => {
                const disabled = item.avail <= 0 || selected.length >= LETTERS_PER_PRESS || outOfPresses || isBusy;
                return (
                  <button
                    key={item.idx}
                    type="button"
                    disabled={disabled}
                    onClick={() => addSlot(item.idx)}
                    className={`cel-sm press relative flex h-11 w-11 items-center justify-center rounded-xl bg-card font-display text-lg font-extrabold text-ink ${
                      disabled ? "opacity-40" : ""
                    }`}
                  >
                    {item.ch}
                    <span className="fig absolute -right-1.5 -top-1.5 rounded-full border-[1.5px] border-ink bg-paper px-1 text-xs leading-tight text-ink">
                      {item.avail}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Compact rules ledger */}
        <dl className="mt-4 space-y-1.5 border-t border-dashed border-ink/15 pt-3 text-xs">
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-ink/70">Weekend schedule</dt>
            <dd className="fact text-ink">Sat 00:00 to Mon 00:00 UTC (48h)</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-ink/70">Allowance</dt>
            <dd className="fact text-ink">
              {status.maxPerProfile} presses per profile per weekend (linked wallets share the limit)
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-ink/70">Fee split</dt>
            <dd className="fact text-ink">75% Rewards Pool · 10% Jackpot · 10% Burn · 5% Treasury</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-ink/70">Eligible letters</dt>
            <dd className="fact text-ink">Loose lowercase not listed for sale (words &amp; UPPERCASE stay safe)</dd>
          </div>
        </dl>
      </Card>

      <ReserveGrid
        entries={status.pool}
        totalLeft={status.remainingPool}
        totalCap={TOTAL_FORGE_CAP}
        highlightIndex={lastMinted}
        subtitle="Odds match each Grail’s share of what’s left in the Letterpress pool."
      />
    </div>
  );
}

export function LetterpressScreen({ previewStatus }: { previewStatus?: LetterpressStatus } = {}) {
  const g = useContext(GameCtx);
  const live = useLetterpressStatus();
  const { press, resumeReveal, recoverPress, phase, resetPhase } = useLetterpressPress();

  const status = previewStatus ?? live.status;
  const deployed = previewStatus ? previewStatus.deployed : live.deployed;
  const nowSec = useNowSeconds(Boolean(status?.deployed));

  if (!deployed || (status && !status.deployed)) {
    return <PrelaunchView />;
  }

  if (!status) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <GameIcon name="letterpress" size={30} place="picture" />
          <h1 className="font-display text-2xl font-extrabold text-ink">Letterpress</h1>
          <Pill tone="gold">Weekends</Pill>
        </div>
        <Card className="p-5 space-y-3">
          <p className="font-display text-base font-extrabold text-ink">
            {live.error ? "Couldn’t check the Letterpress right now" : "Checking the weekend press…"}
          </p>
          <p className="text-sm text-ink/70">
            {live.error
              ? "The Letterpress status didn’t respond in time. Try again in a moment."
              : "Reading this weekend’s window, allowance, and Grail reserve."}
          </p>
          {live.error && (
            <div>
              <Button variant="teal" onClick={() => void live.refetch()}>
                Try again
              </Button>
            </div>
          )}
        </Card>
      </div>
    );
  }

  const signedOut = g ? isSignedOut(g.state) : true;
  const availableByIndex = g ? spendLower(g.state) : new Array<number>(26).fill(0);
  const freeLower = availableByIndex.reduce((a, b) => a + b, 0);
  const unit = g ? wordUnit(g.state) : "$WORD";
  const balance = g?.state.balance ?? 0;

  const isBusy = phase === "voucher" || phase === "signing" || phase === "pressing";
  const handleClosedResume = async (commitId: string) => {
    const res = await resumeReveal(commitId);
    if (res.ok && typeof res.mintIndex === "number") {
      const ch = ALPHABET[res.mintIndex]?.toLowerCase() ?? "grail";
      g?.toast(`You pressed a ${ch}! It’s in your Collection.`, "good");
    } else if (!res.ok && res.error) {
      g?.toast(res.error, "bad");
    }
  };
  const handleClosedRecover = async (commitId: string) => {
    const res = await recoverPress(commitId);
    if (res.ok) {
      g?.toast("Your 5 escrowed letters are back in your Collection.", "good");
    } else if (res.error) {
      g?.toast(res.error, "bad");
    }
  };

  if (!status.window.open || status.paused) {
    return (
      <LetterpressClosedView
        status={status}
        nowSec={nowSec}
        freeLower={freeLower}
        unit={unit}
        signedOut={signedOut}
        busy={isBusy}
        onRemind={g ? () => g.openSheet({ kind: "profile", focus: "reminders" }) : undefined}
        onNavMint={g ? () => g.nav("mint") : undefined}
        onNavMarket={g ? () => g.nav("swap") : undefined}
        onResume={handleClosedResume}
        onRecover={handleClosedRecover}
      />
    );
  }

  return (
    <LetterpressOpenView
      status={status}
      nowSec={nowSec}
      availableByIndex={availableByIndex}
      balance={balance}
      unit={unit}
      signedOut={signedOut}
      phase={phase}
      onPress={press}
      onResume={resumeReveal}
      onRecover={recoverPress}
      onResetPhase={resetPhase}
      onOpenBalance={
        g
          ? (need) => g.openSheet({ kind: "balance", need: { amount: need, action: "a Letterpress press" } })
          : undefined
      }
      onNavMint={g ? () => g.nav("mint") : undefined}
      onToast={g ? g.toast : undefined}
    />
  );
}
