"use client";
/** Small parts the Market's pages share: amounts, time, a quantity stepper, price ideas, a comparison line. */
import type { ReactNode } from "react";
import { versus, versusLabel, type PriceIdea } from "@/lib/market/deals";
import { fmtWord, useGame, wordAndUsd, wordUnit } from "../state";

/** "test $WORD" on the test network, else "$WORD": the unit beside a price shown large. */
export function useUnit(): string {
  return wordUnit(useGame().state);
}

/**
 * "2.40M $WORD (≈$0.62)": in "test $WORD" on the test network, with a dollar figure once the price
 * is live. The Market page carries the words it is read with (UsdNote).
 */
export function useAmount(): (n: number) => string {
  const { state } = useGame();
  return (n) => wordAndUsd(state, n);
}

/** "just now", "12 min ago", "3 h ago", "2 days ago". */
export function timeAgo(at: number, now = Date.now()): string {
  const min = Math.max(0, Math.floor((now - at) / 60_000));
  if (min < 2) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

/** How many, between 1 and `max`. The buttons are a full 36 px for thumbs. */
export function Qty({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  const step = (by: number) => onChange(Math.min(max, Math.max(1, value + by)));
  const btn = "press grid h-9 w-9 place-items-center rounded-lg border-2 border-ink bg-card font-display text-base font-extrabold disabled:border-ink/25 disabled:text-ink/40";
  return (
    <span className="inline-flex items-center gap-1.5" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={() => step(-1)} disabled={value <= 1} aria-label="One fewer">
        −
      </button>
      <span className="fig min-w-6 text-center text-sm" aria-live="polite">
        {value}
      </span>
      <button type="button" className={btn} onClick={() => step(1)} disabled={value >= max} aria-label="One more">
        +
      </button>
    </span>
  );
}

/**
 * A price beside what the thing costs to make: "12% under what it costs to make". Under is the news
 * (teal, bold); over is only said.
 */
export function Versus({ price, reference, what = "what it costs to make" }: { price: number; reference: number | null | undefined; what?: string }) {
  const v = versus(price, reference);
  const label = versusLabel(v);
  if (v === null || !label) return null;
  return (
    <span className={v <= -0.03 ? "font-medium text-teal-ink" : "text-ink/70"}>
      {label[0].toUpperCase() + label.slice(1)} {what}
    </span>
  );
}

/** Prices to start from, each with its reason. Tapping one fills the price in. */
export function PriceIdeas({ ideas, current, onPick }: { ideas: readonly PriceIdea[]; current: number; onPick: (price: number) => void }) {
  if (ideas.length === 0) return null;
  return (
    <ul className="space-y-1">
      {ideas.map((i) => (
        <li key={i.label}>
          <button
            type="button"
            onClick={() => onPick(i.price)}
            aria-pressed={current === i.price}
            className={`press flex w-full items-center justify-between gap-3 rounded-lg border-2 px-2.5 py-1.5 text-left text-xs ${
              current === i.price ? "border-ink bg-ink text-paper" : "border-ink/25 bg-card text-ink/70"
            }`}
          >
            <span>{i.label}</span>
            <span className="fig shrink-0">{fmtWord(i.price)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The top of a sell form: what is being sold, and a way out. A tester opened the form and found no
 * way to close it: the only one was a faint "Not now" under everything (starl3xx, 2026-11-25).
 */
export function FormHead({ title, onClose }: { title: ReactNode; onClose: () => void }) {
  return (
    <div className="mb-2 flex items-start justify-between gap-3">
      <h3 className="min-w-0 font-display text-sm font-extrabold">{title}</h3>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="hit-44 press -mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-card text-base font-extrabold leading-none"
      >
        ×
      </button>
    </div>
  );
}

/** A whole-number $WORD price, typed as digits (with commas/spaces) or K / M / B shorthand (350K, 2.5M). */
export function PriceInput({ id, value, onChange, placeholder }: { id: string; value: string; onChange: (text: string) => void; placeholder: string }) {
  return (
    <input
      id={id}
      type="text"
      inputMode="text"
      autoComplete="off"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="min-h-10 min-w-0 flex-1 rounded-xl border-2 border-ink bg-card px-3 text-base font-medium tabular-nums text-ink placeholder:text-ink/40 md:text-sm"
    />
  );
}

const SHORTHAND_RE = /^(\d+(?:\.\d+)?)\s*([kmb])$/i;
const SHORTHAND_MULT: Record<string, number> = { k: 1_000, m: 1_000_000, b: 1_000_000_000 };

/** Whether the typed string uses K / M / B shorthand (used to echo the exact expanded whole number). */
export const isPriceShorthand = (text: string): boolean => SHORTHAND_RE.test(text.trim());

/**
 * The price a player typed: whole digits (with commas or spaces), OR K / M / B shorthand such as
 * "350K", "2.5M", "5m", "1.25B" that resolves to an exact whole number of $WORD.
 *
 * Bare decimals without a suffix ("1000.00", "10.50") still return 0 so a player can never list at
 * 100× what they meant (Bugbot on #219).
 */
export function priceOf(text: string): number {
  const t = text.trim();
  const sh = SHORTHAND_RE.exec(t);
  if (sh) {
    const mult = SHORTHAND_MULT[sh[2].toLowerCase()];
    // Exact decimal scaling using string digits so floating point never rounds 2.5M off by 1.
    const [whole, rawFrac = ""] = sh[1].split(".");
    const frac = rawFrac.replace(/0+$/, "");
    const zeros = Math.round(Math.log10(mult));
    if (frac.length > zeros) return 0; // fractional $WORD (e.g. 0.0001K) — not a whole number
    const n = Number(whole + frac.padEnd(zeros, "0"));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  }
  if (!/^\d[\d,\s]*$/.test(t)) return 0;
  const n = Number(t.replace(/[,\s]/g, ""));
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}
/** Something is typed, and it isn't a valid whole number or K/M/B shorthand: say so instead of guessing. */
export const priceUnclear = (text: string) => text.trim() !== "" && priceOf(text) === 0;
export const priceText = (n: number) => n.toLocaleString("en-US");

/** Shown under a price field while what's typed isn't a whole number or K/M/B shorthand. */
export function PriceHint({ text }: { text: string }) {
  if (!priceUnclear(text)) return null;
  return (
    <p role="alert" className="mt-1 text-xs font-medium text-candy-ink">
      Type a whole number or shorthand like 350K, 2.5M, or 5,000,000.
    </p>
  );
}

/** A part of a Market or Collection page: a heading on a ruled line, never a box. */
export function Part({
  title,
  aside,
  action,
  children,
  className = "",
}: {
  title: ReactNode;
  aside?: ReactNode;
  /** An interactive control (such as a cel button) on the right of the header: aligns cleanly and leaves air above the 3px rule for its drop shadow. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      <div
        className={
          action
            ? "mb-3.5 flex flex-wrap items-center justify-between gap-2.5 border-b-[3px] border-ink pb-3 pt-0.5"
            : "mb-2 flex items-baseline justify-between gap-3 border-b-[3px] border-ink pb-1"
        }
      >
        <h2 className="font-display text-base font-extrabold">{title}</h2>
        {action ?? (aside && <span className="text-xs text-ink/70">{aside}</span>)}
      </div>
      {children}
    </section>
  );
}
