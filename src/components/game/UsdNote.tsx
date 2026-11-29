"use client";
/**
 * The words every dollar figure is read with: "≈$1.00 at current $WORD price" (lib/usdFigure).
 *
 * `UsdNote` is the one line a view shows when its figures are short ("≈$0.25" on a button or in a
 * list): a title on a button never shows on a phone or in a mini-app host, so the words must be on
 * the screen. `UsdLine` is a figure that carries the words itself ("≈$0.25 at current $WORD
 * price"). Both draw nothing while there is no live figure.
 */
import { USD_NOTE } from "@/lib/usdFigure";
import { usdApprox } from "./state";

/** "≈ figures are at current $WORD price.": once per view, under figures shown short. */
export function UsdNote({ className = "" }: { className?: string }) {
  if (usdApprox(1_000_000) === null) return null; // no live price: no figure anywhere, so no note
  return <p className={`text-xs text-ink/70 ${className}`}>Dollar figures (≈) are {USD_NOTE}.</p>;
}

/**
 * "≈$0.62" on its own, under or beside a price shown large (a Market row, a pot), or nothing while
 * there is no live figure. The view shows `UsdNote` once for all of them.
 */
export function UsdFig({ word, inline = false, className = "" }: { word: number | null | undefined; inline?: boolean; className?: string }) {
  const usd = usdApprox(word);
  if (!usd) return null;
  return inline ? <span className={`text-xs text-ink/70 ${className}`}>{usd}</span> : <div className={`text-xs text-ink/70 ${className}`}>{usd}</div>;
}

/**
 * "≈$82 at current $WORD price", just that: no "That’s", no period (starl3xx, 2026-11-29). It
 * stands under the amount or the price it is about. Nothing while there is no live figure.
 */
export function UsdLine({ word, className = "" }: { word: number | null | undefined; className?: string }) {
  const usd = usdApprox(word);
  if (!usd) return null;
  return (
    <p className={`text-xs text-ink/70 ${className}`}>
      {usd} {USD_NOTE}
    </p>
  );
}
