"use client";
/**
 * Interactive word explorer for the collab pitch page (./CollabPage): tap any of the
 * illustration's five words or search any word in the dictionary to preview it live on the
 * partner's branded card.
 */
import { useState, type CSSProperties } from "react";
import { TileWord } from "@/components/game/TileCharacter";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import { isWord } from "@/lib/dictionary";
import type { CollabLook } from "@/lib/collabLook";
import { COLLAB_TIER, NO_COLLAB, tierWith } from "@/lib/rarity";
import type { Pitch } from "./collabPitches";
import { WordSearch } from "./WordSearch";

const RAISED = [true, true, true, true, true];
const LOWER = [false, false, false, false, false];
const SAMPLE_WORDS = ["TOKEN", "CHAIN", "VAULT", "TRADE", "BUILD", "SPARK"].filter(isWord);

export function CollabWordsExplorer({
  pitch,
  look,
  spelledCount,
  approvalRule,
}: {
  pitch: Pitch;
  look: CollabLook;
  spelledCount: string;
  approvalRule: string;
}) {
  const [selected, setSelected] = useState<string>(pitch.words[0]);
  const ownTier = tierWith(selected, NO_COLLAB);
  const setTier = tierWith(selected, new Set([selected]));
  const rarityNote =
    setTier === ownTier
      ? `${ownTier} on its own · keeps ${setTier}`
      : `${ownTier} on its own · ${setTier} in a set`;
  const suggestions = SAMPLE_WORDS.filter((w) => !pitch.words.includes(w));

  return (
    <div className="mt-12 grid items-stretch gap-6 lg:grid-cols-[0.88fr_1.12fr]">
      <div className="cel flex flex-col justify-between rounded-2xl bg-paper p-6">
        <div>
          <h3 className="font-display text-xl font-extrabold">The illustration’s {spelledCount}</h3>
          <p className="mt-1 text-sm text-ink/70">Tap any word to preview it on the card.</p>
          <ul className="mt-4 flex flex-col gap-2.5" aria-label={`Illustration only: ${pitch.words.join(", ")}`}>
            {pitch.words.map((w) => {
              const active = selected === w;
              const naturalTier = tierWith(w, NO_COLLAB);
              return (
                <li key={w}>
                  <button
                    type="button"
                    aria-pressed={active}
                    aria-label={`Preview ${w} (${naturalTier})`}
                    onClick={() => setSelected(w)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border-2 px-3 py-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candy ${
                      active
                        ? "border-ink bg-tileFace shadow-[2px_2px_0_#1b1714]"
                        : "border-transparent hover:border-ink/30 hover:bg-card/70"
                    }`}
                  >
                    <TileWord word={w} upper={LOWER} detail="tile" size={40} tier={COLLAB_TIER} look={look} still />
                    <span className="shrink-0 text-xs font-medium text-ink/70">{naturalTier}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <ul className="mt-6 list-disc space-y-2 border-t-2 border-ink/10 pt-5 pl-5 text-sm leading-relaxed text-ink/70">
          <li>A word is five letters, and it is in the game’s dictionary.</li>
          <li>A word is in one set only, and a word a player already owns stays out.</li>
          <li>{approvalRule}</li>
        </ul>
      </div>

      <div className="flex flex-col gap-6">
        <div className="cel flex flex-col rounded-2xl bg-paper p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-xl font-extrabold">Preview any word</h3>
            <span className="text-xs font-medium text-ink/70">{rarityNote}</span>
          </div>
          <div className="mt-4">
            <div className="card-stand w-full" style={{ "--card-sx": "6px", "--card-sy": "6px" } as CSSProperties}>
              <div className="card-corner overflow-hidden border-[3px] border-ink">
                <div
                  role="img"
                  aria-label={`Illustration only, not a real set. Live preview of ${selected} on a collab card in ${pitch.partner}’s colors, with ${pitch.partner}’s logo in its seal.`}
                >
                  <SceneFrame scene="stock" word={selected} upper={RAISED} tier={setTier} collab={look} watch />
                </div>
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs text-ink/70">
            Illustration only: showing <strong className="font-medium text-ink">{selected}</strong> in {pitch.partner}’s colors.
          </p>
        </div>

        <WordSearch onPick={setSelected} selected={selected} suggestions={suggestions} />
      </div>
    </div>
  );
}
