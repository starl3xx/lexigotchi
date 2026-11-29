"use client";
/** The "Do something" tile grid — shared by Home and the More page so the two can't drift. */
import type { ComponentType } from "react";
import { Backpack, BookOpen, Coins, Ranking, Sparkle, Storefront, TextAa, Trophy } from "./ui/icons";
import { LhawMark } from "../brand/LhawMark";
import { useGame, type View } from "./state";
import { WORD_COUNT } from "@/lib/dictionary";
import { useSets } from "./useSets";

type GridIcon = ComponentType<{ size?: number; weight?: "bold"; className?: string }>;

const TILES: { Icon: GridIcon; label: string; sub: string; to: View }[] = [
  { Icon: Sparkle, label: "Mint letters", sub: "packs & daily", to: "mint" },
  { Icon: TextAa, label: "Spell a word", sub: "claim it forever", to: "claim" },
  { Icon: BookOpen, label: "Dictionary", sub: `${WORD_COUNT.toLocaleString("en-US")} words`, to: "dictionary" },
  { Icon: Storefront, label: "Market", sub: "words & letters", to: "swap" },
  { Icon: Backpack, label: "My bag", sub: "words & letters", to: "bag" },
  { Icon: Ranking, label: "Leaderboard", sub: "top players", to: "leaderboard" },
];

/** Extra rows the More page adds beyond Home's six. */
const MORE_TILES: typeof TILES = [
  { Icon: Trophy, label: "Jackpot", sub: "daily word & bounty", to: "jackpot" },
  { Icon: Coins, label: "$WORD", sub: "price, supply, burns", to: "word" },
  { Icon: LhawMark, label: "Let’s Have A Word!", sub: "the $WORD word hunt", to: "lhaw" },
];

export function QuickGrid({ extended = false }: { extended?: boolean }) {
  const { nav } = useGame();
  // The Dictionary's count is the words the game offers now: the dictionary less those held back
  // in sets that haven't unlocked (decisions.md, "Reserved word sets"). Until that is known, all of it.
  const { released } = useSets();
  const tiles = (extended ? [...TILES, ...MORE_TILES] : TILES).map((t) =>
    t.to === "dictionary" && released !== undefined ? { ...t, sub: `${released.toLocaleString("en-US")} words` } : t,
  );
  return (
    <div className={`grid grid-cols-2 gap-3 md:grid-cols-3 ${extended ? "lg:grid-cols-4" : "xl:grid-cols-6"}`}>
      {tiles.map((t) => (
        <button
          key={t.label}
          onClick={() => nav(t.to)}
          className="cel-sm flex flex-col gap-1 rounded-2xl bg-card p-3 text-left press"
        >
          <t.Icon size={26} weight="bold" className="press-icon text-candy-ink" />
          <span className="font-display text-sm font-extrabold leading-tight">{t.label}</span>
          <span className="text-xs text-ink/70">{t.sub}</span>
        </button>
      ))}
    </div>
  );
}
