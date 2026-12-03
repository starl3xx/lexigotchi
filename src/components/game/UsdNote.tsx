"use client";
/**
 * Quiet dollar figures beside $WORD amounts ("≈$1.00") plus the canonical explanation note
 * ("Dollar figures (≈) are at current $WORD price.", lib/usdFigure).
 *
 * Strategy (U1, starl3xx 2026-12-03):
 * - `UsdNote` lives in the Cheat sheet ("Prices & odds" tab) and `UsdLine withNote` in the Balance
 *   sheet, rather than repeating the disclaimer on every screen and button footer.
 * - `UsdLine` renders a quiet "≈$0.25" by default under decision-point CTAs and pots, or includes
 *   `USD_NOTE` when `withNote` is set.
 * - `UsdFig` renders "≈$0.62" beside or under variable amounts (Market listings, appraisals).
 * - All three render nothing while there is no live price (or a stale one).
 */
import { USD_NOTE } from "@/lib/usdFigure";
import { usdApprox } from "./state";

/** "Dollar figures (≈) are at current $WORD price." Shown in the Cheat sheet's Prices & odds tab. */
export function UsdNote({ className = "" }: { className?: string }) {
  if (usdApprox(1_000_000) === null) return null; // no live price: no figure anywhere, so no note
  return <p className={`text-xs text-ink/70 ${className}`}>Dollar figures (≈) are {USD_NOTE}.</p>;
}

/**
 * "≈$0.62" on its own, under or beside a price shown large (a Market row, appraisal), or nothing
 * while there is no live figure.
 */
export function UsdFig({ word, inline = false, className = "" }: { word: number | null | undefined; inline?: boolean; className?: string }) {
  const usd = usdApprox(word);
  if (!usd) return null;
  return inline ? <span className={`text-xs text-ink/70 ${className}`}>{usd}</span> : <div className={`text-xs text-ink/70 ${className}`}>{usd}</div>;
}

/**
 * Quiet "≈$0.25" under a spend CTA or pot, or "≈$82 at current $WORD price" when `withNote` is set
 * (used in the Balance sheet). Nothing while there is no live figure.
 */
export function UsdLine({
  word,
  withNote = false,
  className = "",
}: {
  word: number | null | undefined;
  withNote?: boolean;
  className?: string;
}) {
  const usd = usdApprox(word);
  if (!usd) return null;
  return (
    <p className={`text-xs text-ink/70 ${className}`}>
      {withNote ? `${usd} ${USD_NOTE}` : usd}
    </p>
  );
}
