"use client";
/**
 * Word selling controls inside `WordSheet`: shows current listing status with 1-tap Reprice /
 * Take off sale, or launches the shared Collector's Appraisal modal (`SellWordSheet`).
 */
import { DEFAULT_PARAMS } from "@/lib/params";
import { Button } from "../primitives";
import { fmtWord, useGame, type OwnedWord } from "../state";
import { WordValue, useCostToMake } from "../WordValue";
import { useAmount } from "./bits";

const SALE_FEE = DEFAULT_PARAMS.market.wordSaleFee;

export function SellWord({ word }: { word: OwnedWord }) {
  const g = useGame();
  const amount = useAmount();
  const listing = g.wordBoard.find((l) => l.word === word.word && g.market.isHere(l.maker));
  const cost = useCostToMake(word);

  if (listing) {
    return (
      <div className="mb-3 rounded-xl border-2 border-ink bg-gold/10 px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
          <span className="min-w-0">
            For sale at <strong className="font-display">{amount(listing.price)}</strong>
          </span>
          <span className="flex shrink-0 gap-3 text-xs font-medium">
            <button
              type="button"
              onClick={() => g.openSheet({ kind: "sellWord", word: word.word, fromWord: true })}
              className="text-teal-ink underline"
            >
              Reprice
            </button>
            <button type="button" onClick={() => g.cancelWordListing(listing.orderHash)} className="text-ink/70 underline">
              Take off sale
            </button>
          </span>
        </div>
        <p className="mt-1 text-xs text-ink/70">
          It sells the moment someone buys it. You get {fmtWord(listing.price - Math.ceil(listing.price * SALE_FEE))} $WORD.
        </p>
        <WordValue word={word} cost={cost} compact />
      </div>
    );
  }
  if (word.staked) {
    return (
      <p className="mb-3 text-center text-xs text-ink/70">
        To sell {word.word}, unstake it first.
      </p>
    );
  }
  return (
    <Button
      full
      variant="ghost"
      className="mb-3"
      onClick={() => g.openSheet({ kind: "sellWord", word: word.word, fromWord: true })}
    >
      Sell {word.word}
    </Button>
  );
}
