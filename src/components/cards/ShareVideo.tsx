"use client";
/**
 * The share loop, offered under an opened word's Share (decisions.md #27): a six-second
 * video of the word's card turning over and home, made in the browser (./loop/makeLoop), to share or
 * save. A link's card on X shows only a still, so the turn goes out as a video attached to the post.
 *
 * Two taps, on purpose: one to make the video (a few seconds), one to share or save it. iOS opens
 * the share sheet only from the tap itself, and a sheet asked for seconds later is refused.
 *
 * Offered only where the file can leave: a share sheet that takes files (phones), or a download
 * outside a mini-app host. A host with no share sheet can't keep a file (and the image's "open it
 * in the browser" can't carry one), so there the video isn't offered; the link still is.
 *
 * The preview plays twice and rests: a video that loops forever is a page that never rests.
 *
 * The player picks the background the card turns in front of, light or dark, before making it
 * (decisions.md #83, the owner's "C1"): two small pictures of their own card on each, with the
 * game's radio button. The choice is kept on the device, and a new player starts on Light (what
 * every video had before). Picking the other one lets a made video go, as picking another face does.
 */
import { memo, useEffect, useId, useRef, useState } from "react";
import { Button } from "../game/primitives";
import { DownloadSimple, FilmStrip, ShareNetwork } from "../game/ui/icons";
import { useGame, type OwnedWord } from "../game/state";
import { useLowPower, usePrefersReducedMotion, type Gild } from "../game/TileCharacter";
import { showcaseBackPath, showcaseFacePath, showcasePostText, showcaseStagePath, showcaseUrl } from "@/lib/showcase";
import type { SceneId } from "@/lib/scenes";
import { canMakeLoop } from "./live/support";
import { MATERIAL_LINE, materialOf } from "./material";
import { useMyStamp } from "./CardStamp";
import { tileTierOf, useCollabLook } from "@/components/game/collabLooksContext";
import { collabBack } from "@/lib/collabLook";
import { Radio } from "../game/controls";
import { useStoredChoice } from "../game/useStoredChoice";
import { SceneFrame } from "../scenes/SceneFrame";
import { svgDataUri } from "@/lib/cardArt/engrave";
import { VIDEO_GROUND, VIDEO_GROUNDS, videoGroundDoc, type VideoGround } from "@/lib/cardArt/videoGround";
import { restingCardWidth } from "./loop/camera";

/** Where the player's choice of background is kept (per browser, as every look choice is). */
export const VIDEO_GROUND_KEY = "lexigotchi:video-ground";
const GROUND_NAME: Record<VideoGround, string> = { light: "Light", dark: "Dark" };
/** How wide the video's card is at rest, as a share of the frame: the thumbnails place it the same. */
const CARD_SHARE = `${((restingCardWidth(720) / 1280) * 100).toFixed(1)}%`;
/** Each background as a picture for its thumbnail: the video's own, made once a page. */
const thumbs: Partial<Record<VideoGround, string>> = {};
function groundThumb(ground: VideoGround): string {
  return (thumbs[ground] ??= `url("${svgDataUri(videoGroundDoc(ground, 1280, 720, restingCardWidth(720)))}")`);
}

/** A phone's share sheet that takes a video file. */
function canShareVideo(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [new File([new Uint8Array(1)], "x.mp4", { type: "video/mp4" })] });
  } catch {
    return false;
  }
}

/** Whether the page is inside a mini-app host (asked of the SDK; null until it answers). */
function useInHost(): boolean | null {
  const [inHost, setInHost] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const sdk = (await import("@farcaster/miniapp-sdk")).default;
        const v = await sdk.isInMiniApp();
        if (alive) setInHost(v);
      } catch {
        if (alive) setInHost(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  return inHost;
}

type Made = { blob: Blob; url: string };

/**
 * The two backgrounds, each a small picture of this card on it (still: a thumbnail), with the
 * game's radio button. Its own component, kept as it is while the video is made: the progress
 * changes about 180 times a video, and ten letters drawn again each time would slow the phone
 * that is encoding it.
 */
const GroundChooser = memo(function GroundChooser({
  word,
  scene,
  ground,
  disabled,
  onPick,
}: {
  word: OwnedWord;
  scene: SceneId;
  ground: VideoGround;
  disabled: boolean;
  onPick: (g: VideoGround) => void;
}) {
  const name = useId();
  const gild = Math.max(0, Math.min(5, Math.round(word.prestigeLevel))) as Gild;
  return (
    <fieldset className="space-y-1.5" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium">Video background</legend>
      <div className="grid grid-cols-2 gap-2">
        {VIDEO_GROUNDS.map((gr) => (
          <label key={gr} className="flex cursor-pointer flex-col gap-1.5 rounded-xl border-2 border-ink bg-card p-1.5 transition-colors hover:bg-paper">
            <span
              aria-hidden
              className="relative block aspect-video overflow-hidden rounded-lg border-[1.5px] border-ink"
              style={{ backgroundColor: VIDEO_GROUND[gr].ground, backgroundImage: groundThumb(gr), backgroundSize: "100% 100%" }}
            >
              <span className="card-corner absolute left-1/2 top-1/2 block -translate-x-1/2 -translate-y-1/2 overflow-hidden border border-ink" style={{ width: CARD_SHARE }}>
                <SceneFrame scene={scene} word={word.word} upper={word.upper} gild={gild} tier={word.tier} animated={false} small />
              </span>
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

export function ShareVideo({ word, text, scene, onMaking }: { word: OwnedWord; text: string; scene: SceneId; onMaking?: (making: boolean) => void }) {
  // The word's collab look, if it has one: its pictures' addresses name it, and its living letters wear its colors.
  const look = useCollabLook(word.word);
  const g = useGame();
  const inHost = useInHost();
  const reduced = usePrefersReducedMotion();
  const lowPower = useLowPower();
  const [progress, setProgress] = useState<number | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const abort = useRef<AbortController | null>(null);
  const plays = useRef(0);
  // the holder's stamp on the video's back, as on the game's (./CardStamp): their own picture, unless they turned it off
  const stampSrc = useMyStamp();
  // the background the card turns in front of: the player's choice, kept on the device
  const [ground, setGround] = useStoredChoice<VideoGround>(VIDEO_GROUND_KEY, VIDEO_GROUNDS, "light");

  // the made video belongs to this word, scene, and background; a new pick starts over, and leaving lets it go
  const madeUrl = useRef<string | null>(null);
  const makingRef = useRef(onMaking);
  makingRef.current = onMaking;
  madeUrl.current = made?.url ?? null;
  useEffect(() => {
    return () => {
      abort.current?.abort();
      makingRef.current?.(false); // called off: the card above may draw live again
      if (madeUrl.current) URL.revokeObjectURL(madeUrl.current);
      madeUrl.current = null;
      setMade(null);
      setProgress(null);
    };
  }, [text, scene, ground]);

  // Offered only where the browser can make it (asked without loading the loop's code: ./live/support)
  // and the file can leave (a share sheet that takes files, or a download outside a host).
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (inHost === null) return;
    let alive = true;
    void canMakeLoop().then((can) => {
      if (alive) setOk(can && (canShareVideo() || !inHost));
    });
    return () => {
      alive = false;
    };
  }, [inHost]);
  // the card above holds its live back off while the video is made (one WebGL context)
  useEffect(() => {
    onMaking?.(progress !== null);
  }, [progress, onMaking]);
  // A device that should save its power (Save-Data, a low-end phone) isn't offered a burst of
  // drawing it didn't ask for; reduced motion is asked for the page, not for a file, so it's offered.
  if (!ok || lowPower) return null;

  const make = async () => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setProgress(0);
    try {
      const { makeLoop } = await import("./loop/makeLoop");
      const blob = await makeLoop({
        front: showcaseFacePath(text, scene, word.prestigeLevel, look?.mark),
        back: showcaseBackPath(text, word.prestigeLevel),
        // the front's letters, alive: drawn by the game's own rig over the card without its letters
        // (the letters wear the word's collab colors in place of its rarity's material, as in the game)
        live: { stage: showcaseStagePath(text, scene, word.prestigeLevel, look?.mark), word: word.word, upper: word.upper, tier: tileTierOf(word.tier, look), gild: word.prestigeLevel, scene },
        // the holder's stamp on the video's back, in the back's own line: a collab word's colorway's, or its rarity's material's
        stamp: stampSrc ? { src: stampSrc, ink: look ? collabBack(look).line : MATERIAL_LINE[materialOf(word.tier)] } : undefined,
        ground,
        signal: ctl.signal,
        onProgress: (p) => !ctl.signal.aborted && setProgress(p),
      });
      // called off meanwhile (another scene, the sheet closed): this video isn't wanted
      if (ctl.signal.aborted) return;
      plays.current = 0;
      setMade({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      if (!ctl.signal.aborted) g.toast("Couldn’t make the video. Try again", "bad");
      void e;
    } finally {
      if (!ctl.signal.aborted) setProgress(null);
    }
  };

  const fileName = `lexigotchi-${word.word.toLowerCase()}-${scene}${ground === "dark" ? "-dark" : ""}.mp4`;
  const file = () => new File([made!.blob], fileName, { type: "video/mp4" });
  const share = async () => {
    try {
      // The sheet's target is unknown (X, Farcaster, a message), so no @-handle, which names
      // someone else on Farcaster; and the link, since the file carries none.
      await navigator.share({ files: [file()], text: `${showcasePostText(text)} ${showcaseUrl(text, scene, word.prestigeLevel)}` });
    } catch (e) {
      // the player closing the sheet isn't a failure
      // only point at Save video where there is one (a host has no download)
      if ((e as Error)?.name !== "AbortError") g.toast(inHost ? "Couldn’t share the video. Try again" : "Couldn’t share the video. Try Save video", "bad");
    }
  };

  const chooser = <GroundChooser word={word} scene={scene} ground={ground} disabled={progress !== null} onPick={setGround} />;

  if (!made) {
    return (
      <div className="space-y-2">
        {chooser}
        <Button full variant="ghost" disabled={progress !== null} onClick={() => void make()}>
          <FilmStrip weight="bold" />
          {progress !== null ? ` Making the video… ${Math.round(progress * 100)}%` : " Make a video of the card"}
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {chooser}
      {/* plays twice, then rests on its last frame (no loop: a page that never rests) */}
      <video
        src={made.url}
        muted
        playsInline
        autoPlay={!reduced}
        controls={reduced}
        onEnded={(e) => {
          plays.current += 1;
          if (plays.current < 2) void e.currentTarget.play();
        }}
        className="aspect-video w-full rounded-xl border-2 border-ink"
        // the frame follows the background, so a dark video doesn't flash on paper while it loads
        style={{ backgroundColor: VIDEO_GROUND[ground].ground }}
        aria-label={`${word.word}’s card turning over`}
      />
      <div className="grid grid-cols-2 gap-2">
        {canShareVideo() ? (
          // the whole row in a host, where there's no Save video beside it
          <Button variant="primary" className={inHost ? "col-span-2" : ""} onClick={() => void share()}>
            <ShareNetwork weight="fill" /> Share video
          </Button>
        ) : null}
        {!inHost && (
          <a
            href={made.url}
            download={fileName}
            className={`cel-sm press flex items-center justify-center gap-1.5 rounded-xl bg-card px-3 py-2 text-sm font-extrabold ${canShareVideo() ? "" : "col-span-2"}`}
          >
            <DownloadSimple weight="bold" /> Save video
          </a>
        )}
      </div>
      <p className="text-center text-xs text-ink/70">On X, add the video to your post: a link shows only a still.</p>
    </div>
  );
}
