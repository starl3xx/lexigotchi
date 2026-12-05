"use client";
/**
 * A word's three status marks (./stageMarks: Fed, Jackpot, Earns), drawn. In full: an icon, the
 * mark's small label, and its few words, three across (the Today placard, the word's sheet).
 * `compact`: the three icons alone in the colours of their meaning, each with its words for a
 * screen reader and on hover (a card in the Bag).
 */
import { useEffect, useRef, useState } from "react";
import { GameIcon } from "./GameIcon";
import { MomentIcon } from "./MomentIcon";
import type { GameIconName } from "@/lib/gameIcons";
import { marksSentence, type MarkTone, type StageMark } from "./stageMarks";

/** Option 1: Slot 1 shows the living tile face matching the word's state; Slot 2 is the Pot; Slot 3 is the $WORD coin. */
function markIcon(m: StageMark): GameIconName {
  if (m.key === "jackpot") return "pot";
  if (m.key === "earns") return "wordCoin";
  if (m.tone === "teal") return "awake";
  if (m.tone === "gold") return "sleepy";
  // Quiet: not staked, or for sale. Not in play, so it is awake and looking away, never asleep.
  if (m.tone === "quiet") return "idle";
  return "asleep";
}

/** The mark that draws the word's face (the other two are the pot and the coin). */
function isFace(m: StageMark) {
  return m.key !== "jackpot" && m.key !== "earns";
}

/** One meaning per colour (the game's rule): teal care and growth, gold chance, candy "it needs you", quiet nothing yet. */
const TONE: Record<MarkTone, string> = {
  teal: "bg-teal/20 text-teal-ink",
  gold: "bg-gold/30 text-gold-ink",
  candy: "bg-candy/15 text-candy-ink",
  quiet: "bg-ink/[0.07] text-ink/70",
};

export function StatusMarks({
  marks,
  compact = false,
  className = "",
  word,
}: {
  marks: readonly StageMark[];
  compact?: boolean;
  className?: string;
  /** Whose marks these are: another word's marks are new marks, so they don't play (Today's pager). */
  word?: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const hasLoop = !compact && marks.some((m) => markIcon(m) === "asleep");
  const [offscreen, setOffscreen] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const el = listRef.current;
    if (!hasLoop || !el || typeof IntersectionObserver === "undefined") {
      setOffscreen(false);
      return;
    }
    const io = new IntersectionObserver(([e]) => setOffscreen(!e.isIntersecting), { rootMargin: "40px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasLoop]);

  useEffect(() => {
    if (!hasLoop || typeof document === "undefined") {
      setHidden(false);
      return;
    }
    const sync = () => setHidden(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [hasLoop]);

  if (compact) {
    return (
      <ul className={`tm tm-compact ${className}`} aria-label={marksSentence(marks)}>
        {marks.map((m) => (
          <li key={m.key} className={`tm-mark ${TONE[m.tone]}`} title={`${m.about}: ${m.value}`}>
            <GameIcon name={markIcon(m)} size={16} muted={m.tone === "quiet"} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul ref={listRef} data-gi-paused={hasLoop && (offscreen || hidden) ? "" : undefined} className={`tm ${className}`}>
      {marks.map((m) => (
        <li key={isFace(m) ? `${m.key}:${word ?? ""}` : m.key} className={`tm-mark ${TONE[m.tone]}`}>
          {/* A3: the face plays when its tone changes (a word wakes, grows sleepy, falls asleep), and
              an asleep face dozes here, the game's one loop. Muted (quiet) marks stay still. */}
          <MomentIcon
            name={markIcon(m)}
            size={20}
            muted={m.tone === "quiet"}
            className="shrink-0"
            place="row"
            playOn={isFace(m) ? m.tone : undefined}
            loop
          />
          <span>
            <small>{m.about}</small>
            <span className="tm-val">{m.value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
