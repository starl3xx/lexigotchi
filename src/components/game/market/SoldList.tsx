"use client";
/**
 * Recent Market activity (decisions.md #30 + Activity filters): newest first, filterable by
 * All, Words, Letters, or My trades.
 */
import { useState } from "react";
import type { Tier } from "@/lib/economy";
import { explorerTx } from "@/lib/onchain/network";
import { isUpperId, letterLabel } from "@/lib/market/deals";
import type { MarketSale } from "@/lib/market/types";
import { TierBadge } from "../primitives";
import { ChipCount, FilterChip } from "../controls";
import { LetterTile } from "../LetterTile";
import { PlayerChip } from "../PlayerChip";
import { fmtWord, useGame, wordUnit } from "../state";
import { UsdFig } from "../UsdNote";
import { useOpenUrl } from "../useShare";
import { useOpenWord } from "../useDictionary";
import { timeAgo } from "./bits";

type ActivityFilter = "all" | "word" | "letter" | "mine";

export function SoldList() {
  const g = useGame();
  const openUrl = useOpenUrl();
  const openWord = useOpenWord();
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const sales = g.market.sales;

  if (sales.length === 0) {
    return <p className="py-6 text-center text-sm text-ink/70">Nothing has sold yet. The first sale shows here.</p>;
  }

  const isMineSale = (s: MarketSale) => g.market.isMine(s.seller) || g.market.isMine(s.buyer);
  const wordCount = sales.filter((s) => s.kind === "word").length;
  const letterCount = sales.filter((s) => s.kind === "letter").length;
  const mineCount = sales.filter(isMineSale).length;
  const shown = sales.filter((s) => {
    if (filter === "word") return s.kind === "word";
    if (filter === "letter") return s.kind === "letter";
    if (filter === "mine") return isMineSale(s);
    return true;
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter activity">
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
          All <ChipCount n={sales.length} active={filter === "all"} />
        </FilterChip>
        <FilterChip active={filter === "word"} onClick={() => setFilter("word")}>
          Words <ChipCount n={wordCount} active={filter === "word"} />
        </FilterChip>
        <FilterChip active={filter === "letter"} onClick={() => setFilter("letter")}>
          Letters <ChipCount n={letterCount} active={filter === "letter"} />
        </FilterChip>
        {mineCount > 0 && (
          <FilterChip active={filter === "mine"} onClick={() => setFilter("mine")}>
            My trades <ChipCount n={mineCount} active={filter === "mine"} />
          </FilterChip>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink/70">No recent sales in that category.</p>
      ) : (
        <ul className="rounded-2xl border-2 border-ink bg-card px-3.5 py-1 lg:grid lg:grid-cols-2 lg:gap-x-8">
          {shown.map((s) => (
            <li key={`${s.tx}:${s.kind}:${s.word ?? s.letterId}`} className="flex items-center justify-between gap-3 border-b-2 border-dashed border-ink/15 py-2.5 last:border-b-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {s.kind === "word" && s.word && (g.state.chainBacked || g.state.words.some((w) => w.word === s.word)) ? (
                    <button type="button" className="word-press" onClick={() => openWord(s.word!)}>
                      <SoldThing sale={s} />
                    </button>
                  ) : (
                    <SoldThing sale={s} />
                  )}
                  {s.kind === "letter" && s.qty > 1 && <span className="text-sm text-ink/70">×{s.qty}</span>}
                  {s.kind === "word" && s.tier && <TierBadge tier={s.tier as Tier} />}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-ink/70">
                  <PlayerChip address={s.seller} profile={g.market.faces[s.seller]} you={g.state.chainBacked && g.market.isMine(s.seller)} size={16} />
                  <span>sold to</span>
                  <PlayerChip address={s.buyer} profile={g.market.faces[s.buyer]} you={g.state.chainBacked && g.market.isMine(s.buyer)} size={16} />
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="fig text-base leading-none">{fmtWord(s.price)}</div>
                <div className="text-xs text-ink/70">
                  {s.kind === "letter" && s.qty > 1 ? `${fmtWord(s.unitPrice)} each` : wordUnit(g.state)}
                </div>
                <UsdFig word={s.price} />
                {/^0x[0-9a-f]{64}$/.test(s.tx) ? (
                  <button type="button" onClick={() => openUrl(explorerTx(s.tx))} className="text-xs text-ink/70 underline">
                    {timeAgo(s.at)}
                  </button>
                ) : (
                  <div className="text-xs text-ink/70">{timeAgo(s.at)}</div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The word, or the letter and how many. */
export function SoldThing({ sale: s, size = 30 }: { sale: MarketSale; size?: number }) {
  if (s.kind === "word" && s.word) return <span className="font-display text-base font-extrabold tracking-wide">{s.word}</span>;
  if (s.letterId === undefined) return null;
  return <LetterTile char={letterLabel(s.letterId)} upper={isUpperId(s.letterId)} size={size} />;
}
