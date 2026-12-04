"use client";
/** The "Do something" tile grid — shared by Home and the More page so the two can't drift. */
import type { ComponentType } from "react";
import { GameIcon } from "./GameIcon";
import type { GameIconName } from "@/lib/gameIcons";
import { LhawMark } from "../brand/LhawMark";
import { Lock } from "./ui/icons";
import { isSignedOut, isWalletOnlyView } from "./signedOut";
import { useGame, type View } from "./state";
import { DICTIONARY_SIZE } from "@/lib/dictionaryStats";
import { useSets } from "./useSets";

type GridIcon = ComponentType<{ size?: number; weight?: "bold"; className?: string }>;
type GridTile = { Icon?: GridIcon; gameIcon?: GameIconName; label: string; sub: string; to: View };

const TILES: GridTile[] = [
  { gameIcon: "pack", label: "Mint letters", sub: "packs & daily", to: "mint" },
  { gameIcon: "spell", label: "Spell a word", sub: "claim it forever", to: "claim" },
  { gameIcon: "dictionary", label: "Dictionary", sub: `${DICTIONARY_SIZE.toLocaleString("en-US")} words`, to: "dictionary" },
  { gameIcon: "market", label: "Market", sub: "words & letters", to: "swap" },
  { gameIcon: "collection", label: "Collection", sub: "words & letters", to: "bag" },
  { gameIcon: "leaderboard", label: "Leaderboard", sub: "top players", to: "leaderboard" },
];

/** Extra rows the More page adds beyond Home's six. */
const MORE_TILES: GridTile[] = [
  { gameIcon: "pot", label: "Jackpot", sub: "daily word & bounty", to: "jackpot" },
  { gameIcon: "wordCoin", label: "$WORD", sub: "price, supply, burns", to: "word" },
  { Icon: LhawMark, label: "Let’s Have A Word!", sub: "the $WORD word hunt", to: "lhaw" },
];

export function QuickGrid({ extended = false }: { extended?: boolean }) {
  const { nav, state } = useGame();
  const signedOut = isSignedOut(state);
  // The Dictionary's count is the words the game offers now: the dictionary less those held back
  // in sets that haven't unlocked (decisions.md, "Reserved word sets"). Until that is known, all of it.
  const { released } = useSets();
  const tiles = (extended ? [...TILES, ...MORE_TILES] : TILES).map((t) =>
    t.to === "dictionary" && released !== undefined ? { ...t, sub: `${released.toLocaleString("en-US")} words` } : t,
  );
  return (
    <div className={`grid grid-cols-2 gap-3 md:grid-cols-3 ${extended ? "lg:grid-cols-4" : "xl:grid-cols-6"}`}>
      {tiles.map((t) => {
        const locked = signedOut && isWalletOnlyView(t.to);
        return (
          <button
            key={t.label}
            onClick={() => nav(t.to)}
            className="cel-sm flex flex-col gap-1 rounded-2xl bg-card p-3 text-left press"
          >
            <span className="flex w-full items-start justify-between gap-2">
              {t.gameIcon ? (
                // The tile's hover tilt is the wrapper's, so the icon's own moment can run inside it.
                <span className="press-icon inline-flex">
                  <GameIcon name={t.gameIcon} size={26} place="tile" />
                </span>
              ) : (
                t.Icon && <t.Icon size={26} weight="bold" className="press-icon text-ink" />
              )}
              {locked && <Lock size={13} weight="bold" aria-hidden className="shrink-0 text-ink/40" />}
            </span>
            <span className="font-display text-sm font-extrabold leading-tight">{t.label}</span>
            <span className="text-xs text-ink/70">{t.sub}</span>
          </button>
        );
      })}
    </div>
  );
}
