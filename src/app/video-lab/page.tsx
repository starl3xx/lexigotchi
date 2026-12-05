"use client";
/**
 * /video-lab?w=crane — the share video, made by the game's own maker (cards/loop/makeLoop) from a
 * word's pictures, with what the browser can do written out beside it. Linked from nowhere.
 *
 * It is the video test's page (decisions.md #131; .github/workflows/video-test.yml opens it in
 * headless Chrome on a GitHub runner, scripts/video-test.mjs reads `window.__videoLab`): can a
 * browser with no screen and no GPU make the video a post on X would carry? So it writes down
 * everything that answers that, before it tries: the WebGL renderer, every H.264 profile the
 * encoder was asked about and its answer, the profile chosen, and how long the six seconds took.
 *
 * - **The word's own pictures, from this site** (the same three the Share sheet's video uses: the
 *   front without its letters, the back, and the front), so a word that isn't in the dictionary has
 *   none and the video fails. `w` is five letters, and its case is the card's.
 * - **The stock card by default** (`scene` names another face), the dark table by default
 *   (`ground=light` for the other), no stamp (only a player's own browser draws theirs), no case.
 * - Nothing is sent anywhere: the video stays in the page until the test reads it.
 * - **`x=1&tier=Rare&gild=2` makes the X post's video** (decisions.md #132; .github/workflows/
 *   reveal-video.yml, against the live site): the letters wear the tier and the stage the X job
 *   read whole, the pictures' addresses name that stage, and each picture is asked for with `x=1`
 *   (every fact read whole or a 503, and no player named on the back). A picture that isn't drawn
 *   fails the video, and the post goes out with its picture. Without `x=1`, the tier is the word's
 *   own and the stage none, as the test always was.
 */
import { useEffect, useState } from "react";
import { VIDEO, VIDEO_FALLBACK, canDrawLive, pickVideoSpec, type VideoSpec } from "@/components/cards/live/support";
import { showcaseBackPath, showcaseFacePath, showcaseStagePath } from "@/lib/showcase";
import { DEFAULT_SCENE, parseLinkScene } from "@/lib/scenes";
import { NO_COLLAB, tierWith } from "@/lib/rarity";
import type { Tier } from "@/lib/economy";
import { parseGround } from "@/lib/cardArt/videoGround";

const TIER_NAMES: readonly Tier[] = ["Common", "Uncommon", "Rare", "Legendary", "Mythic"];

type CodecAnswer = { size: string; codec: string; supported: boolean | null; error?: string };

export interface VideoLabState {
  status: "probing" | "making" | "done" | "failed";
  word: string | null;
  userAgent: string;
  webgl: { ok: boolean; vendor: string | null; renderer: string | null };
  videoEncoder: boolean;
  codecs: CodecAnswer[];
  spec: VideoSpec | null;
  progress: number;
  ms: number | null;
  bytes: number | null;
  error: string | null;
}

declare global {
  interface Window {
    __videoLab?: VideoLabState;
    /** The made video as base64, for the test to read. */
    __videoLabBytes?: () => Promise<string | null>;
  }
}

function webglInfo(): VideoLabState["webgl"] {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return { ok: false, vendor: null, renderer: null };
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const info = {
      ok: canDrawLive(),
      vendor: String(gl.getParameter(dbg ? dbg.UNMASKED_VENDOR_WEBGL : gl.VENDOR)),
      renderer: String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
    };
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return info;
  } catch {
    return { ok: false, vendor: null, renderer: null };
  }
}

async function askCodecs(): Promise<CodecAnswer[]> {
  if (typeof VideoEncoder === "undefined") return [];
  const out: CodecAnswer[] = [];
  for (const tier of [VIDEO, VIDEO_FALLBACK]) {
    for (const codec of tier.codecs) {
      const size = `${tier.width}x${tier.height}`;
      try {
        const r = await VideoEncoder.isConfigSupported({ codec, width: tier.width, height: tier.height, bitrate: tier.bitrate, framerate: tier.fps });
        out.push({ size, codec, supported: !!r.supported });
      } catch (e) {
        out.push({ size, codec, supported: null, error: String(e instanceof Error ? e.message : e).slice(0, 160) });
      }
    }
  }
  return out;
}

export default function VideoLabPage() {
  const [lab, setLab] = useState<VideoLabState | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let blob: Blob | null = null;
    const q = new URLSearchParams(window.location.search);
    const raw = q.get("w") ?? "crane";
    const word = /^[a-zA-Z]{5}$/.test(raw) ? raw : null;
    const scene = q.get("scene") ? parseLinkScene(q.get("scene")) : DEFAULT_SCENE;
    const ground = parseGround(q.get("ground")) ?? "dark";
    // The X post's video: the facts the X job read whole, and pictures that fail rather than guess.
    const x = q.get("x") === "1";
    const tier = TIER_NAMES.find((t) => t === q.get("tier")) ?? null;
    const gild = /^[0-5]$/.test(q.get("gild") ?? "") ? Number(q.get("gild")) : null;
    const forX = (path: string) => (x ? `${path}&x=1` : path);
    const state: VideoLabState = {
      status: "probing",
      word,
      userAgent: navigator.userAgent,
      webgl: webglInfo(),
      videoEncoder: typeof VideoEncoder !== "undefined",
      codecs: [],
      spec: null,
      progress: 0,
      ms: null,
      bytes: null,
      error: null,
    };
    const show = (patch: Partial<VideoLabState>) => {
      Object.assign(state, patch);
      window.__videoLab = { ...state };
      setLab({ ...state });
    };
    window.__videoLabBytes = async () => {
      if (!blob) return null;
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return btoa(bin);
    };
    show({});
    void (async () => {
      try {
        show({ codecs: await askCodecs(), spec: await pickVideoSpec() });
        if (!word) throw new Error("w must be five letters");
        if (x && (tier === null || gild === null)) throw new Error("x=1 needs tier and gild");
        if (!state.spec) throw new Error("no H.264 encoder");
        show({ status: "making" });
        const { makeLoop } = await import("@/components/cards/loop/makeLoop");
        const started = performance.now();
        blob = await makeLoop({
          front: forX(showcaseFacePath(word, scene, gild ?? 0)),
          back: forX(showcaseBackPath(word, gild ?? 0)),
          live: {
            stage: forX(showcaseStagePath(word, scene, gild ?? 0)),
            word: word.toUpperCase(),
            upper: [...word].map((c) => c !== c.toLowerCase()),
            tier: (x && tier) || tierWith(word.toUpperCase(), NO_COLLAB),
            gild: gild ?? 0,
            scene,
          },
          ground,
          onProgress: (p) => show({ progress: Math.round(p * 100) / 100 }),
        });
        setUrl(URL.createObjectURL(blob));
        show({ status: "done", ms: Math.round(performance.now() - started), bytes: blob.size });
      } catch (e) {
        show({ status: "failed", error: String(e instanceof Error ? `${e.name}: ${e.message}` : e).slice(0, 300) });
      }
    })();
  }, []);

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <h1 className="text-xl font-extrabold">Video lab</h1>
      {url && <video src={url} controls muted playsInline className="w-full rounded-lg" />}
      <pre data-testid="video-lab" className="overflow-x-auto whitespace-pre-wrap text-xs">
        {lab ? JSON.stringify(lab, null, 2) : "…"}
      </pre>
    </main>
  );
}
