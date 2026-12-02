"use client";
/**
 * The background a shared card lies on, light or dark (decisions.md #83 and #84; the owner's
 * "C1"): two small pictures of the player's own card on each, with the game's radio button. One
 * choice for what the player keeps: the picture Save image saves and the video. Kept on the
 * device; a new player starts on Light ("light is the right default"). A link's picture has no
 * choice: it lies on the dark background (lib/cardArt/videoGround, LINK_GROUND).
 */
import { memo, useId, type CSSProperties } from "react";
import { Radio } from "../game/controls";
import { useStoredChoice } from "../game/useStoredChoice";
import type { Gild } from "../game/TileCharacter";
import type { OwnedWord } from "../game/state";
import { SceneFrame } from "../scenes/SceneFrame";
import type { SceneId } from "@/lib/scenes";
import { svgDataUri } from "@/lib/cardArt/engrave";
import { CARD_LOOKS } from "@/lib/cardArt/looks";
import { CASE_VIDEO } from "@/lib/cardArt/caseArt";
import { collabCardLook } from "@/lib/collabLook";
import { useCollabLook } from "@/components/game/collabLooksContext";
import { GROUND_INK, GROUNDS, videoGroundDoc, type Ground } from "@/lib/cardArt/videoGround";
import { restingCardWidth } from "./loop/camera";

/**
 * Where the player's choice is kept (per browser, as every look choice is). It was the video's
 * alone when it was named; a kept key never changes, or every player's choice would be forgotten.
 */
export const GROUND_KEY = "lexigotchi:video-ground";

/** The player's background: kept on the device, Light first. */
export function useGround(): [Ground, (g: Ground) => void] {
  return useStoredChoice<Ground>(GROUND_KEY, GROUNDS, "light");
}

const GROUND_NAME: Record<Ground, string> = { light: "Light", dark: "Dark" };
/** How wide the video's card (or cased slab) is at rest, as a share of the frame: the thumbnails place it the same. */
const CARD_SHARE = `${((restingCardWidth(720) / 1280) * 100).toFixed(1)}%`;
const CASE_SHARE = `${((CASE_VIDEO.width / 1920) * 100).toFixed(1)}%`;
/** Each background as a picture for its thumbnail: the video's own, made once a page. */
const thumbs: Partial<Record<Ground, string>> = {};
function groundThumb(ground: Ground): string {
  return (thumbs[ground] ??= `url("${svgDataUri(videoGroundDoc(ground, 1280, 720, restingCardWidth(720)))}")`);
}

/**
 * The two pictures, each a still thumbnail of this card on its background (in its Collector's case
 * when cased, so the preview matches the saved image and video). Its own component, kept as it is
 * while a video is made: the progress changes about 180 times a video, and ten letters drawn again
 * each time would slow the phone that is encoding it.
 */
export const GroundChooser = memo(function GroundChooser({
  word,
  scene,
  ground,
  caseSince = null,
  disabled,
  onPick,
}: {
  word: OwnedWord;
  scene: SceneId;
  ground: Ground;
  /** When the word went into its Collector's case (ms), or null when bare. */
  caseSince?: number | null;
  disabled: boolean;
  onPick: (g: Ground) => void;
}) {
  const name = useId();
  const gild = Math.max(0, Math.min(5, Math.round(word.prestigeLevel))) as Gild;
  const collab = useCollabLook(word.word);
  const caseInk = (collab ? collabCardLook(collab) : CARD_LOOKS[word.tier]).ink;
  const cased = caseSince !== null;
  return (
    <fieldset className="space-y-1.5" disabled={disabled}>
      <legend className="text-sm font-medium">Background</legend>
      <p className="text-xs text-ink/70">For the picture you save and the video.</p>
      <div className="grid grid-cols-2 gap-2">
        {GROUNDS.map((gr) => (
          <label key={gr} className="flex cursor-pointer flex-col gap-1.5 rounded-xl border-2 border-ink bg-card p-1.5 transition-colors hover:bg-paper">
            <span
              aria-hidden
              className="relative block aspect-video overflow-hidden rounded-lg border-[1.5px] border-ink"
              style={{ backgroundColor: GROUND_INK[gr].ground, backgroundImage: groundThumb(gr), backgroundSize: "100% 100%" }}
            >
              {cased ? (
                <span
                  data-cased-preview="1"
                  className="cc-mini-slab absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
                  style={{ width: CASE_SHARE, "--cc-ink": caseInk } as CSSProperties}
                >
                  <span className="cc-mini-label">
                    <span className="h-[6px] w-[6px] shrink-0 rounded-full bg-[#3b7be0] ring-1 ring-[var(--cc-ink)]" />
                    <span className="h-[2.5px] flex-1 rounded-full bg-[#1b1714]/25" />
                    <span className="h-[5px] w-[14px] shrink-0 bg-[#1b1714]/85" />
                  </span>
                  <span className="cc-mini-well block">
                    <span className="cc-mini-card block">
                      <SceneFrame scene={scene} word={word.word} upper={word.upper} gild={gild} tier={word.tier} animated={false} small />
                    </span>
                  </span>
                </span>
              ) : (
                <span
                  className="card-corner absolute left-1/2 top-1/2 block -translate-x-1/2 -translate-y-1/2 overflow-hidden border"
                  style={{ width: CARD_SHARE, borderColor: gr === "dark" ? "#3d5669" : "#1b1714" }}
                >
                  <SceneFrame scene={scene} word={word.word} upper={word.upper} gild={gild} tier={word.tier} animated={false} small />
                </span>
              )}
            </span>
            <span className="flex items-center gap-2 px-0.5 pb-0.5 text-sm font-medium">
              <Radio name={name} value={gr} checked={ground === gr} onChange={() => onPick(gr)} />
              {GROUND_NAME[gr]}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
});
