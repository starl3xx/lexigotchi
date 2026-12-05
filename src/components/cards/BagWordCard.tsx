"use client";
/**
 * A word in the Bag, as its card (starl3xx, 2026-11-25: "the bag's words should now show these
 * scene/cards instead of just the raw words"): the word standing in its scene, and under the card
 * its rarity's mark, its name, and its three status marks as small icons (game/stageMarks: Fed,
 * Jackpot, Earns, the same marks the Today placard spells out; decisions.md #39). Turn it over in place, or tap it to open the word.
 * Nothing sits on the card's art: the frame is printed in the rarity's ink and carries its mark in
 * the corners, and the mark is repeated by the name, where it is large enough to read.
 *
 * Still, always (a grid of moving scenes is the cost the GPU rules forbid): no scene motion, no
 * bounce, no light. Only the card in focus moves (the Today stage, an opened word).
 */
import { memo, useEffect, useRef, useState, type RefObject } from "react";
import { SceneFrame, toneOf } from "../scenes/SceneFrame";
import { useWakeAct } from "../game/wake/useWakeAct";
import { useWordScene } from "../scenes/useWordScene";
import type { SceneId } from "@/lib/scenes";
import type { Gild } from "../game/TileCharacter";
import { careState, PrestigeStars } from "../game/LetterTile";
import { Pill } from "../game/primitives";
import { GameIcon } from "../game/GameIcon";
import { fmtWord, hunger, jackpotEligible, useGame, type OwnedWord } from "../game/state";
import { payoutWhen } from "../game/earnings";
import { StatusMarks } from "../game/StatusMarks";
import { markInput, moodOfWord, stageMarks } from "../game/stageMarks";
import { SceneCard } from "./SceneCard";
import { TierMark } from "../game/TierMark";

/**
 * One shared IntersectionObserver per scroll container (`<main>` or viewport) so rendering dozens
 * of BagWordCards allocates a single observer instead of N separate observers.
 */
interface SharedObserver {
  io: IntersectionObserver;
  cbs: Map<Element, () => void>;
}
const rootObservers = new WeakMap<Element, SharedObserver>();
let viewportObserver: SharedObserver | null = null;

function getObserver(root: Element | null): SharedObserver {
  if (root) {
    const existing = rootObservers.get(root);
    if (existing) return existing;
  } else if (viewportObserver) {
    return viewportObserver;
  }
  const cbs = new Map<Element, () => void>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const cb = cbs.get(e.target);
        if (cb) {
          cbs.delete(e.target);
          io.unobserve(e.target);
          cb();
        }
      }
    },
    { root, rootMargin: "100% 0px" },
  );
  const shared: SharedObserver = { io, cbs };
  if (root) rootObservers.set(root, shared);
  else viewportObserver = shared;
  return shared;
}

/**
 * Whether the element has come near the screen (within a screen's height), once: then it stays true.
 * A card's art is two pictures now, not a thousand shapes, but its letters are still full
 * characters (four layers each), so a long Bag draws each card only as it comes near.
 */
function useNear(ref: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    if (typeof IntersectionObserver === "undefined") return void setNear(true);
    // The game scrolls inside <main>, not the window: a margin on the window would never reach a
    // card below the fold (the scroller clips it first), so the scroller is the root.
    const shared = getObserver(el.closest("main"));
    shared.cbs.set(el, () => setNear(true));
    shared.io.observe(el);
    return () => {
      shared.cbs.delete(el);
      shared.io.unobserve(el);
    };
  }, [ref, near]);
  return near;
}

interface BagWordCardProps {
  word: OwnedWord;
  /** Pre-resolved scene from `BagScreen`'s single `useWordSceneLookup()`, avoiding N per-card hooks. */
  scene?: SceneId;
  price?: number;
  /** In a case (decisions.md #42): the thumbnail wears the plastic's rim and light. */
  cased?: boolean;
  /** Below-the-fold cards defer off-screen layout/paint with content-visibility: auto. */
  deferred?: boolean;
}

const BagWordCardInner = memo(function BagWordCardInner({
  word,
  scene,
  price,
  cased = false,
  deferred = false,
}: BagWordCardProps & { scene: SceneId }) {
  const g = useGame();
  const { state } = g;
  const box = useRef<HTMLDivElement>(null);
  const near = useNear(box);
  const face = careState(word);
  // A small part in a wake (game/wake): the card keeps its look until its turn, then its letters hop once.
  const act = useWakeAct(word.word, false);
  const gild = Math.max(0, Math.min(5, Math.round(word.prestigeLevel))) as Gild;
  const h = hunger(word);
  const latest = g.earnings?.byWord[word.word]?.latest ?? 0;
  const earned = latest > 0 && g.earnings?.latestAt ? { amount: fmtWord(latest), when: payoutWhen(g.earnings.latestAt) } : undefined;
  const marks = stageMarks(markInput(word, moodOfWord(word, h, price !== undefined), { earned }));
  const isAnswer = state.jackpotWord === word.word && !state.jackpotRevealed;
  const answerReady = isAnswer && jackpotEligible(word);

  return (
    <div ref={box} className={`bag-card min-w-0 space-y-1.5 ${deferred ? "cv-bag-card" : ""} ${answerReady ? "rounded-[14px] ring-2 ring-candy ring-offset-2 ring-offset-paper" : ""}`}>
      <SceneCard
        word={word}
        small
        framed
        className={cased ? "sc-cased" : ""}
        onOpen={() => g.openSheet({ kind: "word", word: word.word })}
        front={
          near ? (
            <SceneFrame scene={scene} word={word.word} upper={word.upper} state={face} states={act.states} tone={act.tone ?? toneOf(face)} gild={gild} tier={word.tier} animated={false} small className={act.hop ? "wk-hop" : ""} />
          ) : (
            <div className="aspect-[16/9] w-full bg-[#fcf7ea]" />
          )
        }
      />
      <div className="flex min-w-0 flex-wrap items-center gap-1 px-0.5">
        <span title={word.tier} className="inline-flex">
          <TierMark tier={word.tier} size={14} />
          <span className="sr-only">{word.tier}</span>
        </span>
        <span className="font-display text-sm font-extrabold">{word.word}</span>
        {cased && (
          <Pill tone="teal">
            <GameIcon name="cardCase" size={12} /> Cased
          </Pill>
        )}
        <PrestigeStars level={word.prestigeLevel} />
        {/* a listed word's price is the one thing the marks can't say */}
        {price !== undefined && (
          <Pill tone="gold">
            <GameIcon name="market" size={13} /> {fmtWord(price)}
          </Pill>
        )}
        <StatusMarks marks={marks} compact />
        {answerReady && (
          <Pill tone="candy">
            <GameIcon name="pot" size={14} /> today’s word?
          </Pill>
        )}
      </div>
    </div>
  );
});

function BagWordCardWithLookup(props: BagWordCardProps) {
  const { scene } = useWordScene(props.word.word);
  return <BagWordCardInner {...props} scene={scene} />;
}

export const BagWordCard = memo(function BagWordCard(props: BagWordCardProps) {
  if (props.scene !== undefined) {
    return <BagWordCardInner {...props} scene={props.scene} />;
  }
  return <BagWordCardWithLookup {...props} />;
});
