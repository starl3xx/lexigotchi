"use client";
/**
 * /admin Card Studio — marketing & promo card workbench.
 *
 * Lets the operator create cards with ANY 1–10 letter word (dictionary or custom), individual
 * letter casing, ALL 19 card faces (including unreleased/gift faces), any rarity tier or plain
 * house card, any ascension stage (0–5), letter mood & pose (Awake, Sleepy, Asleep, Arms up),
 * custom collab colors + seal stamp, custom card number & back ledger, and download:
 *   - High-res PNGs (X 1200×630, Farcaster 1200×800, Square 2048×2048, Bare Front, Card Back)
 *   - 6-second 1280×720 3D looping MP4 videos via the exact in-game `makeLoop` pipeline.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CardTurn } from "@/components/cards/CardTurn";
import { CardCase } from "@/components/cards/CardCase";
import { SceneFrame, toneOf } from "@/components/scenes/SceneFrame";
import { TierMark } from "@/components/game/TierMark";
import type { Gild } from "@/components/game/TileCharacter";
import { useProfile } from "@/components/game/useProfile";
import { maybeAuthedFetch } from "@/components/game/campaignClient";
import { canMakeLoop } from "@/components/cards/live/support";
import { MATERIAL_LINE, materialOf } from "@/components/cards/material";
import { NO_COLLAB, tierWith } from "@/lib/rarity";
import type { Tier } from "@/lib/economy";
import type { AdminSetLooksPayload } from "@/app/api/admin/sets/route";
import {
  FREE_SCENES,
  GIFT_SCENES,
  SCENES,
  SCENE_IDS,
  SCENE_WORDS,
  SHOP_SCENES,
  type SceneId,
} from "@/lib/scenes";
import { CARD_LOOKS } from "@/lib/cardArt/looks";
import { collabBack, collabCardLook, tintOf, type CollabLook } from "@/lib/collabLook";
import { GROUND_INK } from "@/lib/cardArt/videoGround";
import { NAVY_TABLE } from "@/lib/cardArt/table";
import {
  CARD_STUDIO_MAX_LEN,
  CARD_STUDIO_TIERS,
  STUDIO_FORMAT_META,
  STUDIO_QUICK_WORDS,
  STUDIO_RANDOM_SKIP,
  applyCasePreset,
  isValidHexColor,
  sanitizeStudioWord,
  studioFileName,
  syncUpper,
  type CardStudioFormat,
  type CardStudioGround,
  type CardStudioMood,
  type CardStudioRenderPayload,
  type CasePreset,
} from "@/lib/admin/cardStudio";
import { useAdminApi, type AdminRefusal } from "../useAdminApi";
import { GatedState } from "../GatedState";
import { AdminCard, Banner, SectionLabel } from "../ui";
import {
  ArrowsClockwise,
  Check,
  CircleNotch,
  Copy,
  DownloadSimple,
  FilmStrip,
  Image as ImageIcon,
  Shuffle,
  Trash,
  UploadSimple,
  Warning,
} from "../icons";
import { StudioCardBack } from "./StudioCardBack";
import { useAdminWords } from "../useAdminWords";
import { dateValueOf } from "../time";
import { composeCustomMoodPng, readStampUpload } from "./studioComposite";

const SESSION_HEADER = "x-lexigotchi-session";

const SCENE_GROUPS: readonly { label: string; ids: readonly SceneId[] }[] = [
  { label: "Starter", ids: FREE_SCENES },
  {
    label: "Word unlocks",
    ids: SCENE_IDS.filter((id) => id in SCENE_WORDS),
  },
  { label: "Shop", ids: SHOP_SCENES },
  { label: "Gift", ids: GIFT_SCENES },
];

const GILD_LABELS: readonly { stage: Gild; label: string }[] = [
  { stage: 0, label: "None" },
  { stage: 1, label: "Gilded 1" },
  { stage: 2, label: "Gilded 2" },
  { stage: 3, label: "Gilded 3" },
  { stage: 4, label: "Gilded 4" },
  { stage: 5, label: "Holographic" },
];

const MOOD_LABELS: readonly { id: CardStudioMood; label: string }[] = [
  { id: "idle", label: "Awake" },
  { id: "peckish", label: "Sleepy" },
  { id: "hungry", label: "Asleep" },
];

const GROUND_LABELS: readonly { id: CardStudioGround; label: string; swatch: string }[] = [
  { id: "light", label: "Light", swatch: GROUND_INK.light.ground },
  { id: "dark", label: "Dark", swatch: GROUND_INK.dark.ground },
  { id: "navy", label: "Navy", swatch: NAVY_TABLE.ground },
];

const EXPORT_FORMATS: readonly Exclude<CardStudioFormat, "stage">[] = ["x", "farcaster", "square", "front", "back"];

const COLLAB_SWATCHES: readonly { name: string; a: string; b: string }[] = [
  { name: "Base Blue", a: "#0052ff", b: "#9dc2ff" },
  { name: "Farcaster Purple", a: "#855dcd", b: "#d8c8f7" },
  { name: "Emerald", a: "#1b8a6b", b: "#b9f0dc" },
  { name: "Vermilion", a: "#d8463f", b: "#f6c9a8" },
  { name: "Gold & Ink", a: "#c88d19", b: "#f6e09e" },
];


function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CardStudioTab() {
  const profile = useProfile();
  const qc = useQueryClient();

  // Optional collab set presets from the existing gated sets endpoint (never blocks preview).
  // The light view: each collab set's colors and stamp (the route's `AdminSetLook`), never the Sets tab's whole read.
  const setsApi = useAdminApi<AdminSetLooksPayload>("/api/admin/sets?view=looks");

  // Core card state
  const [wordInput, setWordInput] = useState("HEYOO");
  const [upper, setUpper] = useState<boolean[]>([true, true, true, true, true]);
  const [scene, setScene] = useState<SceneId>("marquee");
  const [tier, setTier] = useState<Tier | null>("Mythic");
  const [gild, setGild] = useState<Gild>(0);
  const [mood, setMood] = useState<CardStudioMood>("idle");
  const [armsUp, setArmsUp] = useState(false);
  const [numberInput, setNumberInput] = useState("");
  const [flipped, setFlipped] = useState(false);

  // Collector's case state
  const [cased, setCased] = useState(false);
  const [caseDate, setCaseDate] = useState(() => dateValueOf(Date.now()));

  // Collab look state
  const [useCollab, setUseCollab] = useState(false);
  const [collabA, setCollabA] = useState("#0052ff");
  const [collabB, setCollabB] = useState("#9dc2ff");
  const [collabPartner, setCollabPartner] = useState("");
  const [collabStampUrl, setCollabStampUrl] = useState<string | null>(null);

  // Card back details & holder stamp
  const [finder, setFinder] = useState("");
  const [setName, setSetName] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [holderStampUrl, setHolderStampUrl] = useState<string | null>(null);

  // Export settings
  const [format, setFormat] = useState<Exclude<CardStudioFormat, "stage">>("x");
  const [ground, setGround] = useState<CardStudioGround>("light");
  const [watermark, setWatermark] = useState(true);
  const [videoLiving, setVideoLiving] = useState(true);
  const [videoWatermark, setVideoWatermark] = useState(true);

  // Export runtime state
  const [downloading, setDownloading] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copiedFlash, setCopiedFlash] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [authRefusal, setAuthRefusal] = useState<AdminRefusal | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Video runtime state
  const [videoSupported, setVideoSupported] = useState<boolean | null>(null);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [videoResult, setVideoResult] = useState<{ blob: Blob; url: string; filename: string } | null>(null);
  const videoAbortRef = useRef<AbortController | null>(null);
  const videoUrlRef = useRef<string | null>(null);

  const word = sanitizeStudioWord(wordInput) || "A";
  // The dictionary comes from the gated route (decisions.md #111: the browser carries no word
  // list). Null while it isn't known: neither "in" nor "custom".
  const dict = useAdminWords();
  const inDict = dict.words ? dict.words.isWord(word) : null;
  const dictTier = inDict ? tierWith(word, NO_COLLAB) : null;
  const parsedNumber = useMemo(() => {
    const trimmed = numberInput.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isInteger(n) && n >= 1 && n <= 99_999 ? n : null;
  }, [numberInput]);

  const activeCollab = useMemo(
    () =>
      useCollab && isValidHexColor(collabA) && isValidHexColor(collabB)
        ? {
            a: collabA.toLowerCase(),
            b: collabB.toLowerCase(),
            partner: collabPartner.trim() || undefined,
            stampDataUrl: collabStampUrl,
          }
        : null,
    [useCollab, collabA, collabB, collabPartner, collabStampUrl],
  );

  const previewCollabLook = useMemo<CollabLook | undefined>(() => {
    if (!activeCollab) return undefined;
    return {
      setId: 0,
      partner: activeCollab.partner ?? "Collab",
      url: null,
      a: activeCollab.a,
      b: activeCollab.b,
      stamp: activeCollab.stampDataUrl ?? null,
      mark: "studio",
    };
  }, [activeCollab]);

  const backConfig = useMemo(
    () => ({
      finder: finder.trim() || undefined,
      set: setName.trim() || undefined,
      subtitle: subtitle.trim() || undefined,
    }),
    [finder, setName, subtitle],
  );

  const collabSets = useMemo(
    () =>
      (setsApi.data?.looks ?? []).flatMap((s) =>
        s.colorA && s.colorB && isValidHexColor(s.colorA) && isValidHexColor(s.colorB)
          ? [{ ...s, colorA: s.colorA, colorB: s.colorB, partner: s.partnerName?.trim() || s.name }]
          : [],
      ),
    [setsApi.data],
  );

  useEffect(() => {
    let alive = true;
    void canMakeLoop().then((ok) => {
      if (alive) setVideoSupported(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Invalidate any previously generated video whenever card or video settings change.
  const configSignature = JSON.stringify({
    word,
    upper,
    scene,
    tier,
    gild,
    mood,
    armsUp,
    parsedNumber,
    cased,
    caseDate,
    activeCollab,
    backConfig,
    holderStampUrl,
    ground,
    videoLiving,
    videoWatermark,
  });

  useEffect(() => {
    videoAbortRef.current?.abort();
    videoAbortRef.current = null;
    setVideoProgress(null);
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    setVideoResult(null);
  }, [configSignature]);

  useEffect(() => {
    return () => {
      videoAbortRef.current?.abort();
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    };
  }, []);

  const updateWord = (raw: string, autoTier = false) => {
    const cleaned = sanitizeStudioWord(raw);
    setWordInput(cleaned);
    if (cleaned.length > 0) {
      setUpper((prev) => syncUpper(prev, cleaned.length, prev[prev.length - 1] ?? true));
      if (autoTier && dict.words?.isWord(cleaned)) {
        setTier(tierWith(cleaned, NO_COLLAB));
      }
    }
  };

  const applyPresetWord = (w: string) => {
    setWordInput(w);
    setUpper(syncUpper(upper, w.length, true));
    if (dict.words?.isWord(w)) setTier(tierWith(w, NO_COLLAB));
    setFlipped(false);
  };

  const toggleLetterCase = (idx: number) => {
    setUpper((prev) => prev.map((v, i) => (i === idx ? !v : v)));
  };

  const applyCase = (preset: CasePreset) => {
    setUpper(applyCasePreset(word.length, preset));
  };

  const randomize = () => {
    const sample = STUDIO_QUICK_WORDS[Math.floor(Math.random() * STUDIO_QUICK_WORDS.length)].word;
    // Never a face nobody can get yet: a promo made from a random pick could name a surprise.
    const pool = SCENE_IDS.filter((id) => !STUDIO_RANDOM_SKIP.includes(id));
    const nextScene = pool[Math.floor(Math.random() * pool.length)];
    const nextTier = CARD_STUDIO_TIERS[Math.floor(Math.random() * CARD_STUDIO_TIERS.length)];
    const nextGild = ([0, 0, 1, 3, 5] as const)[Math.floor(Math.random() * 5)];
    setWordInput(sample);
    setUpper(Array.from({ length: sample.length }, () => nextGild > 0 || Math.random() > 0.35));
    setScene(nextScene);
    setTier(nextTier);
    setGild(nextGild);
    setMood("idle");
    setArmsUp(false);
    setUseCollab(false);
    setFlipped(false);
  };

  const resetStudio = () => {
    setWordInput("HEYOO");
    setUpper([true, true, true, true, true]);
    setScene("marquee");
    setTier("Mythic");
    setGild(0);
    setMood("idle");
    setArmsUp(false);
    setNumberInput("");
    setCased(false);
    setCaseDate(dateValueOf(Date.now()));
    setUseCollab(false);
    setCollabA("#0052ff");
    setCollabB("#9dc2ff");
    setCollabPartner("");
    setCollabStampUrl(null);
    setFinder("");
    setSetName("");
    setSubtitle("");
    setHolderStampUrl(null);
    setFormat("x");
    setGround("light");
    setWatermark(true);
    setFlipped(false);
    setExportError(null);
  };

  const buildPayload = useCallback(
    (fmt: CardStudioFormat): CardStudioRenderPayload => ({
      word,
      upper: syncUpper(upper, word.length, true),
      scene,
      tier,
      gild,
      mood,
      number: parsedNumber,
      collab: activeCollab,
      cased,
      caseDate: cased && /^\d{4}-\d{2}-\d{2}$/.test(caseDate) ? caseDate : null,
      format: fmt,
      ground,
      watermark,
      back: backConfig,
    }),
    [word, upper, scene, tier, gild, mood, parsedNumber, activeCollab, cased, caseDate, ground, watermark, backConfig],
  );

  const requestRender = useCallback(
    async (payload: CardStudioRenderPayload, signal?: AbortSignal): Promise<Blob> => {
      const token = profile.address
        ? ((qc.getQueryData(["profileToken", profile.address]) as string | null | undefined) ?? null)
        : null;
      const res = await maybeAuthedFetch("/api/admin/card-studio/render", {
        method: "POST",
        cache: "no-store",
        signal,
        headers: {
          "content-type": "application/json",
          ...(token ? { [SESSION_HEADER]: token } : {}),
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401 || res.status === 403 || res.status === 503) {
        const body = (await res.json().catch(() => null)) as (AdminRefusal & { ok?: false }) | null;
        if (body?.error && body?.hint) {
          setAuthRefusal(body);
          throw new Error(body.hint);
        }
        throw new Error(`Unauthorized (${res.status})`);
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Render failed (${res.status})`);
      }
      setAuthRefusal(null);
      return res.blob();
    },
    [profile.address, qc],
  );

  const generatePngBlob = useCallback(
    async (targetFormat: Exclude<CardStudioFormat, "stage">): Promise<Blob> => {
      const needsClientRig = targetFormat !== "back" && (mood !== "idle" || armsUp);
      if (!needsClientRig) {
        return requestRender(buildPayload(targetFormat));
      }
      const stageBlob = await requestRender(buildPayload("stage"));
      const tileTier = activeCollab ? tintOf(activeCollab) : (tier ?? undefined);
      return composeCustomMoodPng({
        stageBlob,
        word,
        upper: syncUpper(upper, word.length, true),
        tier: tileTier,
        gild,
        scene,
        mood,
        armsUp,
        cased,
        format: targetFormat,
        ground,
        watermark,
      });
    },
    [mood, armsUp, cased, requestRender, buildPayload, activeCollab, tier, word, upper, gild, scene, ground, watermark],
  );

  const handleDownloadPng = async () => {
    setExportError(null);
    setDownloading(true);
    try {
      const blob = await generatePngBlob(format);
      triggerDownload(blob, studioFileName(word, scene, format, ground, cased));
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Could not generate image.");
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyPng = async () => {
    if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
      setExportError("Clipboard image copy isn’t supported in this browser. Use Download PNG instead.");
      return;
    }
    setExportError(null);
    setCopying(true);
    try {
      const blob = await generatePngBlob(format);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopiedFlash(true);
      window.setTimeout(() => setCopiedFlash(false), 1800);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Could not copy image to clipboard.");
    } finally {
      setCopying(false);
    }
  };

  const handleMakeVideo = async () => {
    setExportError(null);
    videoAbortRef.current?.abort();
    const ctl = new AbortController();
    videoAbortRef.current = ctl;
    setVideoProgress(0);
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
      setVideoResult(null);
    }

    const tempUrls: string[] = [];
    try {
      const videoGround = ground === "light" ? "light" : "dark";
      const [frontBlob, stageBlob, backBlob] = await Promise.all([
        requestRender({ ...buildPayload("front"), gloss: false, squareCorners: true }, ctl.signal),
        videoLiving ? requestRender(buildPayload("stage"), ctl.signal) : Promise.resolve(null),
        requestRender(buildPayload("back"), ctl.signal),
      ]);
      if (ctl.signal.aborted) return;

      const frontUrl = URL.createObjectURL(frontBlob);
      const backUrl = URL.createObjectURL(backBlob);
      tempUrls.push(frontUrl, backUrl);
      const stageUrl = stageBlob ? URL.createObjectURL(stageBlob) : null;
      if (stageUrl) tempUrls.push(stageUrl);

      const { makeLoop } = await import("@/components/cards/loop/makeLoop");
      const tileTier = activeCollab ? tintOf(activeCollab) : (tier ?? undefined);
      const backTier = tier ?? "Common";
      const stampInk = activeCollab ? collabBack(activeCollab).line : MATERIAL_LINE[materialOf(backTier)];

      const mp4Blob = await makeLoop({
        front: frontUrl,
        back: backUrl,
        uncased: cased ? { front: frontUrl, back: backUrl, stage: stageUrl ?? frontUrl } : undefined,
        backNumbered: parsedNumber !== null,
        showMark: videoWatermark,
        ground: videoGround,
        live:
          videoLiving && stageUrl
            ? {
                stage: stageUrl,
                word,
                upper: syncUpper(upper, word.length, true),
                tier: tileTier,
                gild,
                scene,
                state: mood,
                armsUp,
              }
            : undefined,
        stamp: holderStampUrl ? { src: holderStampUrl, ink: stampInk } : undefined,
        signal: ctl.signal,
        onProgress: (p) => {
          if (!ctl.signal.aborted) setVideoProgress(p);
        },
      });

      if (ctl.signal.aborted) return;
      const url = URL.createObjectURL(mp4Blob);
      videoUrlRef.current = url;
      setVideoResult({
        blob: mp4Blob,
        url,
        filename: studioFileName(word, scene, "video", videoGround, cased),
      });
    } catch (e) {
      if (!ctl.signal.aborted) {
        setExportError(e instanceof Error ? e.message : "Could not make video.");
      }
    } finally {
      for (const u of tempUrls) URL.revokeObjectURL(u);
      if (!ctl.signal.aborted) setVideoProgress(null);
    }
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      if (profile.signedIn) profile.signOut();
      if (await profile.signIn()) {
        setAuthRefusal(null);
        setExportError(null);
        void setsApi.reload();
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleUpload = async (file: File | undefined, onDone: (dataUrl: string) => void) => {
    if (!file) return;
    setExportError(null);
    try {
      const dataUrl = await readStampUpload(file);
      onDone(dataUrl);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Could not read uploaded image.");
    }
  };

  const previewGroundHex = ground === "navy" ? NAVY_TABLE.ground : GROUND_INK[ground].ground;
  const previewDark = ground !== "light";
  const anyLower = upper.slice(0, word.length).some((u) => !u);
  const sceneMeta = SCENES.find((s) => s.id === scene);
  const videoGroundLabel = ground === "light" ? "Light" : "Dark";
  const previewCaseInk = (activeCollab ? collabCardLook({ a: activeCollab.a, b: activeCollab.b }) : CARD_LOOKS[tier ?? "Common"]).ink;
  const previewCaseSince = /^\d{4}-\d{2}-\d{2}$/.test(caseDate) ? Date.parse(`${caseDate}T12:00:00Z`) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold">Card Studio</h2>
          <p className="text-sm text-ink/70">
            Build promo cards with any word (1–{CARD_STUDIO_MAX_LEN} letters, dictionary or custom), any of the {SCENE_IDS.length} card
            faces, custom rarity or collab styling, and export matching PNGs or 3D MP4 videos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={randomize}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-ink bg-card px-3 py-1.5 text-xs font-extrabold shadow-[2px_2px_0_#1b1714] active:translate-y-[1px]"
          >
            <Shuffle weight="bold" size={14} /> Randomize
          </button>
          <button
            type="button"
            onClick={resetStudio}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-ink bg-card px-3 py-1.5 text-xs font-extrabold shadow-[2px_2px_0_#1b1714] active:translate-y-[1px]"
          >
            <ArrowsClockwise weight="bold" size={14} /> Reset
          </button>
        </div>
      </div>

      {authRefusal && (
        <GatedState
          refusal={authRefusal}
          canSignIn={setsApi.canSignIn}
          signIn={() => void handleSignIn()}
          signingIn={signingIn}
          signInError={setsApi.signInError}
          address={setsApi.address}
        />
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1.1fr_1fr]">
        {/* LEFT COLUMN: Sticky live card preview + Export / Video dock */}
        <div className="space-y-4 lg:sticky lg:top-6">
          <AdminCard
            title={
              <span className="inline-flex items-center gap-2">
                <span>Live preview</span>
                {tier && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-ink/70">
                    <TierMark tier={tier} size={13} />
                    {tier}
                  </span>
                )}
                {!tier && <span className="text-xs font-medium text-ink/70">Plain (no ribbon)</span>}
                <span className="text-xs font-medium text-ink/50">· {sceneMeta?.name ?? scene}{cased ? " · Cased" : ""}</span>
              </span>
            }
            action={
              cased ? (
                <span className="text-xs font-medium text-ink/70">Drag to spin or tap flip</span>
              ) : (
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  className="rounded-lg border-2 border-ink bg-paper px-2.5 py-1 text-xs font-extrabold"
                >
                  {flipped ? "Show front" : "Flip to back"}
                </button>
              )
            }
          >
            <div
              className="rounded-xl border-2 border-ink/25 p-5 transition-colors"
              style={{ backgroundColor: previewGroundHex }}
            >
              <div className="mx-auto w-full max-w-[540px]" style={{ "--card-sx": "6px", "--card-sy": "6px" } as CSSProperties}>
                {cased ? (
                  <CardCase
                    key={`${word}-${cased}`}
                    drag
                    code={word}
                    ink={previewCaseInk}
                    since={previewCaseSince}
                    onFlip={setFlipped}
                    front={
                      <SceneFrame
                        scene={scene}
                        word={word}
                        upper={syncUpper(upper, word.length, true)}
                        state={mood}
                        tone={toneOf(mood)}
                        armsUp={armsUp}
                        gild={gild}
                        tier={tier ?? undefined}
                        number={parsedNumber}
                        collab={previewCollabLook}
                        watch
                        animated={!flipped && videoProgress === null}
                      />
                    }
                    backContent={
                      <StudioCardBack
                        word={word}
                        inDict={inDict}
                        upper={syncUpper(upper, word.length, true)}
                        tier={tier ?? "Common"}
                        gild={gild}
                        number={parsedNumber}
                        collab={activeCollab}
                        back={backConfig}
                        holderStampSrc={holderStampUrl}
                      />
                    }
                  />
                ) : (
                  <CardTurn
                    name={word}
                    tier={tier ?? "Common"}
                    hungry={mood === "hungry"}
                    framed
                    className="card-stand w-full"
                    flipped={flipped}
                    onFlip={setFlipped}
                    live={videoProgress === null}
                    front={
                      <SceneFrame
                        scene={scene}
                        word={word}
                        upper={syncUpper(upper, word.length, true)}
                        state={mood}
                        tone={toneOf(mood)}
                        armsUp={armsUp}
                        gild={gild}
                        tier={tier ?? undefined}
                        number={parsedNumber}
                        collab={previewCollabLook}
                        watch
                        animated={!flipped && videoProgress === null}
                      />
                    }
                    back={
                      <StudioCardBack
                        word={word}
                        inDict={inDict}
                        upper={syncUpper(upper, word.length, true)}
                        tier={tier ?? "Common"}
                        gild={gild}
                        number={parsedNumber}
                        collab={activeCollab}
                        back={backConfig}
                        holderStampSrc={holderStampUrl}
                      />
                    }
                  />
                )}
              </div>
              <div
                className={`mt-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  previewDark ? "text-[#f4ead2]/75" : "text-[#1b1714]/70"
                }`}
              >
                <span>
                  {word.length} {word.length === 1 ? "letter" : "letters"} ·{" "}
                  {inDict === null
                    ? dict.api.refusal
                      ? "Sign in to check the dictionary"
                      : "Checking the dictionary…"
                    : inDict
                      ? `In dictionary (${dictTier})`
                      : "Custom word (not in dictionary)"}
                </span>
                <span>{previewDark ? "Dark / Navy table preview" : "Light table preview"}</span>
              </div>
            </div>
          </AdminCard>

          {/* EXPORT PNG */}
          <AdminCard title="Download image (PNG)">
            <div className="space-y-3">
              <div>
                <SectionLabel>Format & aspect ratio</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {EXPORT_FORMATS.map((f) => {
                    const m = STUDIO_FORMAT_META[f];
                    const on = format === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setFormat(f)}
                        className={`rounded-xl border-2 border-ink px-2.5 py-1.5 text-left text-xs font-extrabold transition-colors ${
                          on ? "bg-ink text-paper" : "bg-paper text-ink"
                        }`}
                      >
                        <div>{m.label}</div>
                        <div className={`text-[11px] font-medium ${on ? "text-paper/75" : "text-ink/60"}`}>{m.size}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {STUDIO_FORMAT_META[format].framed && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <SectionLabel>Table background</SectionLabel>
                    <div className="flex flex-wrap gap-1.5">
                      {GROUND_LABELS.map((g) => {
                        const on = ground === g.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => setGround(g.id)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-ink px-2.5 py-1 text-xs font-extrabold ${
                              on ? "bg-ink text-paper" : "bg-paper text-ink"
                            }`}
                          >
                            <span
                              className="inline-block h-3 w-3 rounded-full border border-ink/50"
                              style={{ backgroundColor: g.swatch }}
                            />
                            {g.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={watermark}
                      onChange={(e) => setWatermark(e.target.checked)}
                      className="h-4 w-4 accent-ink"
                    />
                    Lexigotchi corner mark
                  </label>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={downloading || copying}
                  onClick={() => void handleDownloadPng()}
                  className="cel inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-candy px-4 py-2.5 text-sm font-extrabold text-paper disabled:opacity-50"
                >
                  {downloading ? <CircleNotch weight="bold" size={16} className="animate-spin" /> : <DownloadSimple weight="bold" size={16} />}
                  {downloading ? "Rendering PNG…" : `Download ${STUDIO_FORMAT_META[format].label} PNG`}
                </button>
                <button
                  type="button"
                  disabled={downloading || copying}
                  onClick={() => void handleCopyPng()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-card px-3.5 py-2.5 text-sm font-extrabold shadow-[2px_2px_0_#1b1714] disabled:opacity-50"
                >
                  {copying ? (
                    <CircleNotch weight="bold" size={15} className="animate-spin" />
                  ) : copiedFlash ? (
                    <Check weight="bold" size={15} />
                  ) : (
                    <Copy weight="bold" size={15} />
                  )}
                  {copiedFlash ? "Copied!" : "Copy PNG"}
                </button>
              </div>

              {exportError && (
                <Banner tone="error" icon={<Warning weight="bold" size={15} />}>
                  {exportError}
                </Banner>
              )}
            </div>
          </AdminCard>

          {/* EXPORT 3D LOOPING VIDEO */}
          <AdminCard title="3D looping video (MP4 · 1920×1080 · 6s)">
            <div className="space-y-3">
              <p className="text-xs text-ink/70">
                Uses the exact in-game 3D card turn (WebGL + WebCodecs H.264) on the{" "}
                <strong className="font-semibold text-ink">{videoGroundLabel}</strong> engraved table.
                {ground === "navy" ? " (Video ground uses Dark when Navy is picked for PNGs.)" : ""}
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={videoLiving}
                    onChange={(e) => setVideoLiving(e.target.checked)}
                    disabled={videoProgress !== null}
                    className="h-4 w-4 accent-ink"
                  />
                  Living breathing / blinking letters
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={videoWatermark}
                    onChange={(e) => setVideoWatermark(e.target.checked)}
                    disabled={videoProgress !== null}
                    className="h-4 w-4 accent-ink"
                  />
                  Corner lockup
                </label>
              </div>

              {videoSupported === false ? (
                <Banner tone="warning" icon={<Warning weight="bold" size={15} />}>
                  This browser doesn’t support H.264 WebCodecs video encoding. Try Chrome, Edge, or Safari 16.4+.
                </Banner>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={videoProgress !== null || videoSupported === null}
                      onClick={() => void handleMakeVideo()}
                      className="cel inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-extrabold text-paper disabled:opacity-50"
                    >
                      {videoProgress !== null ? (
                        <CircleNotch weight="bold" size={16} className="animate-spin" />
                      ) : (
                        <FilmStrip weight="bold" size={16} />
                      )}
                      {videoProgress !== null
                        ? `Rendering MP4… ${Math.round(videoProgress * 100)}%`
                        : videoResult
                          ? "Remake 3D video"
                          : "Make 3D video"}
                    </button>
                    {videoProgress !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          videoAbortRef.current?.abort();
                          setVideoProgress(null);
                        }}
                        className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-xs font-extrabold"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  {videoProgress !== null && (
                    <div className="h-2.5 w-full overflow-hidden rounded-full border-2 border-ink bg-paper">
                      <div
                        className="h-full bg-teal transition-[width]"
                        style={{ width: `${Math.round(videoProgress * 100)}%` }}
                      />
                    </div>
                  )}

                  {videoResult && (
                    <div className="space-y-2 pt-1">
                      <video
                        src={videoResult.url}
                        controls
                        loop
                        muted
                        playsInline
                        autoPlay
                        className="aspect-video w-full rounded-xl border-2 border-ink"
                        style={{ backgroundColor: GROUND_INK[ground === "light" ? "light" : "dark"].ground }}
                      />
                      <a
                        href={videoResult.url}
                        download={videoResult.filename}
                        className="cel flex w-full items-center justify-center gap-2 rounded-xl bg-teal px-4 py-2 text-sm font-extrabold text-paper"
                      >
                        <DownloadSimple weight="bold" size={16} /> Download MP4 ({(videoResult.blob.size / (1024 * 1024)).toFixed(2)} MB)
                      </a>
                    </div>
                  )}
                </>
              )}
            </div>
          </AdminCard>
        </div>

        {/* RIGHT COLUMN: Full customization controls */}
        <div className="space-y-4">
          {/* 1. WORD & LETTER CASING */}
          <AdminCard title="1. Word & letter casing">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={wordInput}
                  onChange={(e) => updateWord(e.target.value)}
                  maxLength={CARD_STUDIO_MAX_LEN}
                  placeholder="Type any 1–10 letters…"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="Card word"
                  className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-paper px-3 py-2 font-display text-base font-extrabold tracking-wide"
                />
                {inDict && dictTier && tier !== dictTier && (
                  <button
                    type="button"
                    onClick={() => setTier(dictTier)}
                    className="rounded-xl border-2 border-ink bg-gold/30 px-2.5 py-2 text-xs font-extrabold"
                  >
                    Use {dictTier}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {STUDIO_QUICK_WORDS.map((item) => (
                  <button
                    key={item.word}
                    type="button"
                    onClick={() => applyPresetWord(item.word)}
                    title={item.note}
                    className={`rounded-lg border-2 border-ink px-2 py-0.5 text-xs font-extrabold ${
                      word === item.word ? "bg-ink text-paper" : "bg-paper text-ink"
                    }`}
                  >
                    {item.word}
                  </button>
                ))}
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <SectionLabel>Tap any tile to toggle lowercase / UPPERCASE</SectionLabel>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ["lower", "abc"],
                        ["upper", "ABC"],
                        ["title", "Abc"],
                        ["alternating", "AbCd"],
                      ] as const
                    ).map(([preset, lbl]) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => applyCase(preset)}
                        className="rounded-md border border-ink/40 bg-paper px-2 py-0.5 text-[11px] font-bold hover:border-ink"
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[...word].map((ch, idx) => {
                    const isUp = upper[idx] ?? true;
                    return (
                      <button
                        key={`${idx}-${ch}`}
                        type="button"
                        onClick={() => toggleLetterCase(idx)}
                        aria-pressed={isUp}
                        title={`Toggle letter ${idx + 1} (${isUp ? "UPPERCASE" : "lowercase"})`}
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border-2 font-display text-base font-extrabold transition-colors ${
                          isUp
                            ? "border-[#3b82f6] bg-white text-[#111827] shadow-[0_0_0_2px_#bbd1fd]"
                            : "border-ink bg-[#f8efdd] text-ink shadow-[0_2px_0_#c7ae84]"
                        }`}
                      >
                        {isUp ? ch.toUpperCase() : ch.toLowerCase()}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </AdminCard>

          {/* 2. CARD FACE (ALL 19 SCENES) */}
          <AdminCard title={`2. Card face (${SCENE_IDS.length} total)`}>
            <div className="space-y-3">
              {SCENE_GROUPS.map((group) => (
                <div key={group.label}>
                  <SectionLabel>{group.label}</SectionLabel>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {group.ids.map((id) => {
                      const meta = SCENES.find((s) => s.id === id);
                      const on = scene === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => {
                            setScene(id);
                            setFlipped(false);
                          }}
                          title={meta?.blurb}
                          className={`rounded-xl border-2 border-ink px-2.5 py-1.5 text-left text-xs font-extrabold transition-colors ${
                            on ? "bg-ink text-paper" : "bg-paper text-ink"
                          }`}
                        >
                          {meta?.name ?? id}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </AdminCard>

          {/* 3. RARITY, ASCENSION & MOOD */}
          <AdminCard title="3. Rarity, ascension & mood">
            <div className="space-y-3.5">
              <div>
                <SectionLabel>Rarity & ribbon</SectionLabel>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    aria-pressed={tier === null}
                    onClick={() => setTier(null)}
                    className={`rounded-lg border-2 border-ink px-2.5 py-1 text-xs font-extrabold ${
                      tier === null ? "bg-ink text-paper" : "bg-paper text-ink"
                    }`}
                  >
                    Plain (no ribbon)
                  </button>
                  {CARD_STUDIO_TIERS.map((t) => {
                    const on = tier === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setTier(t)}
                        className={`inline-flex items-center gap-1 rounded-lg border-2 border-ink px-2.5 py-1 text-xs font-extrabold ${
                          on ? "bg-ink text-paper" : "bg-paper text-ink"
                        }`}
                      >
                        <TierMark tier={t} size={12} />
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <SectionLabel>Ascension / gilding stage</SectionLabel>
                  {gild > 0 && anyLower && (
                    <button
                      type="button"
                      onClick={() => applyCase("upper")}
                      className="text-xs font-bold text-candy underline"
                    >
                      Raise all to UPPERCASE to show gilding
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {GILD_LABELS.map((item) => {
                    const on = gild === item.stage;
                    return (
                      <button
                        key={item.stage}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setGild(item.stage)}
                        className={`rounded-lg border-2 border-ink px-2 py-1.5 text-xs font-extrabold ${
                          on ? "bg-ink text-paper" : "bg-paper text-ink"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <SectionLabel>Character mood</SectionLabel>
                  <div className="flex flex-wrap gap-1.5">
                    {MOOD_LABELS.map((m) => {
                      const on = mood === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setMood(m.id)}
                          className={`rounded-lg border-2 border-ink px-2.5 py-1 text-xs font-extrabold ${
                            on ? "bg-ink text-paper" : "bg-paper text-ink"
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={armsUp}
                    onChange={(e) => setArmsUp(e.target.checked)}
                    className="h-4 w-4 accent-ink"
                  />
                  Arms up (curtain call)
                </label>
              </div>
            </div>
          </AdminCard>

          {/* 4. COLLECTOR'S CASE */}
          <AdminCard
            title="4. Collector’s case (optional)"
            action={
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-extrabold">
                <input
                  type="checkbox"
                  checked={cased}
                  onChange={(e) => {
                    setCased(e.target.checked);
                    setFlipped(false);
                  }}
                  className="h-4 w-4 accent-ink"
                />
                Put in case
              </label>
            }
          >
            {!cased ? (
              <p className="text-xs text-ink/70">
                Off: exports the bare card. Enable to seal the card inside its clear Collector’s case slab across the
                live 3D preview, all PNG formats, and the 1080p turning MP4 video.
              </p>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <label className="min-w-[180px] flex-1 space-y-1 text-xs font-bold">
                  <span>Authenticated date (optional)</span>
                  <input
                    type="date"
                    value={caseDate}
                    onChange={(e) => setCaseDate(e.target.value)}
                    className="w-full rounded-lg border-2 border-ink bg-paper px-2.5 py-1.5 text-xs font-medium"
                  />
                </label>
                {caseDate ? (
                  <button
                    type="button"
                    onClick={() => setCaseDate("")}
                    className="rounded-lg border border-ink/40 bg-paper px-2.5 py-1.5 text-xs font-bold hover:border-ink"
                  >
                    Omit date
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCaseDate(dateValueOf(Date.now()))}
                    className="rounded-lg border border-ink/40 bg-paper px-2.5 py-1.5 text-xs font-bold hover:border-ink"
                  >
                    Use today
                  </button>
                )}
              </div>
            )}
          </AdminCard>

          {/* 5. COLLAB STYLE OVERRIDE */}
          <AdminCard
            title="5. Collab style (optional)"
            action={
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-extrabold">
                <input
                  type="checkbox"
                  checked={useCollab}
                  onChange={(e) => setUseCollab(e.target.checked)}
                  className="h-4 w-4 accent-ink"
                />
                Enable
              </label>
            }
          >
            {!useCollab ? (
              <p className="text-xs text-ink/70">
                Off: uses standard rarity frame, stock wash, tile material, and card back plate. Enable to tint any card
                with two custom brand colors and an optional seal stamp.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {COLLAB_SWATCHES.map((sw) => (
                    <button
                      key={sw.name}
                      type="button"
                      onClick={() => {
                        setCollabA(sw.a);
                        setCollabB(sw.b);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-ink/40 bg-paper px-2 py-1 text-[11px] font-bold hover:border-ink"
                    >
                      <span className="h-2.5 w-2.5 rounded-full border border-ink/40" style={{ backgroundColor: sw.a }} />
                      <span className="h-2.5 w-2.5 rounded-full border border-ink/40" style={{ backgroundColor: sw.b }} />
                      {sw.name}
                    </button>
                  ))}
                  {collabSets.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setCollabA(s.colorA);
                        setCollabB(s.colorB);
                        setCollabPartner(s.partner);
                        setSetName(s.name);
                        if (s.stamp) {
                          void fetch(s.stamp)
                            .then((res) => (res.ok ? res.blob() : null))
                            .then((blob) =>
                              blob ? readStampUpload(new File([blob], "stamp", { type: blob.type || "image/png" })) : null,
                            )
                            .then((dataUrl) => {
                              if (dataUrl) setCollabStampUrl(dataUrl);
                            })
                            .catch(() => {});
                        } else {
                          setCollabStampUrl(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-ink bg-gold/20 px-2 py-1 text-[11px] font-bold"
                    >
                      <span className="h-2.5 w-2.5 rounded-full border border-ink/40" style={{ backgroundColor: s.colorA }} />
                      <span className="h-2.5 w-2.5 rounded-full border border-ink/40" style={{ backgroundColor: s.colorB }} />
                      {s.partner}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs font-bold">
                    <span>Primary (frame & ink)</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={isValidHexColor(collabA) ? collabA : "#0052ff"}
                        onChange={(e) => setCollabA(e.target.value)}
                        className="h-8 w-10 cursor-pointer rounded border-2 border-ink bg-card p-0.5"
                      />
                      <input
                        type="text"
                        value={collabA}
                        onChange={(e) => setCollabA(e.target.value)}
                        maxLength={7}
                        className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-paper px-2 py-1 font-mono text-xs"
                      />
                    </div>
                  </label>
                  <label className="space-y-1 text-xs font-bold">
                    <span>Secondary (tails & accent)</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={isValidHexColor(collabB) ? collabB : "#9dc2ff"}
                        onChange={(e) => setCollabB(e.target.value)}
                        className="h-8 w-10 cursor-pointer rounded border-2 border-ink bg-card p-0.5"
                      />
                      <input
                        type="text"
                        value={collabB}
                        onChange={(e) => setCollabB(e.target.value)}
                        maxLength={7}
                        className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-paper px-2 py-1 font-mono text-xs"
                      />
                    </div>
                  </label>
                </div>

                <label className="block space-y-1 text-xs font-bold">
                  <span>Partner label (shown on back)</span>
                  <input
                    type="text"
                    value={collabPartner}
                    onChange={(e) => setCollabPartner(e.target.value)}
                    maxLength={40}
                    placeholder="e.g. Base, Clanker, Farcaster"
                    className="w-full rounded-lg border-2 border-ink bg-paper px-2.5 py-1.5 text-xs font-medium"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-2 border-ink bg-paper px-2.5 py-1.5 text-xs font-extrabold">
                    <UploadSimple weight="bold" size={14} />
                    {collabStampUrl ? "Replace front seal logo" : "Upload front seal logo"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="sr-only"
                      onChange={(e) => void handleUpload(e.target.files?.[0], setCollabStampUrl)}
                    />
                  </label>
                  {collabStampUrl && (
                    <button
                      type="button"
                      onClick={() => setCollabStampUrl(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-ink/40 px-2 py-1 text-xs font-bold text-candy"
                    >
                      <Trash weight="bold" size={13} /> Clear seal
                    </button>
                  )}
                </div>
              </div>
            )}
          </AdminCard>

          {/* 6. RIBBON & CARD BACK DETAILS */}
          <AdminCard title="6. Ribbon number & card back">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-bold">
                  <span>Card number (optional)</span>
                  <input
                    type="number"
                    min={1}
                    max={99999}
                    value={numberInput}
                    onChange={(e) => setNumberInput(e.target.value)}
                    placeholder="e.g. 1 or 42"
                    className="w-full rounded-lg border-2 border-ink bg-paper px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs font-bold">
                  <span>Found by (back ledger)</span>
                  <input
                    type="text"
                    value={finder}
                    onChange={(e) => setFinder(e.target.value)}
                    maxLength={32}
                    placeholder="e.g. @lexigotchi"
                    className="w-full rounded-lg border-2 border-ink bg-paper px-2.5 py-1.5 text-xs font-medium"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-bold">
                  <span>Set name (back footer)</span>
                  <input
                    type="text"
                    value={setName}
                    onChange={(e) => setSetName(e.target.value)}
                    maxLength={40}
                    placeholder="e.g. Launch Edition"
                    className="w-full rounded-lg border-2 border-ink bg-paper px-2.5 py-1.5 text-xs font-medium"
                  />
                </label>
                <label className="space-y-1 text-xs font-bold">
                  <span>Subtitle override (back)</span>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    maxLength={48}
                    placeholder="Auto if blank"
                    className="w-full rounded-lg border-2 border-ink bg-paper px-2.5 py-1.5 text-xs font-medium"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-2 border-ink bg-paper px-2.5 py-1.5 text-xs font-extrabold">
                  <ImageIcon weight="bold" size={14} />
                  {holderStampUrl ? "Replace back holder stamp" : "Upload back holder stamp (for preview & video)"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => void handleUpload(e.target.files?.[0], setHolderStampUrl)}
                  />
                </label>
                {holderStampUrl && (
                  <button
                    type="button"
                    onClick={() => setHolderStampUrl(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-ink/40 px-2 py-1 text-xs font-bold text-candy"
                  >
                    <Trash weight="bold" size={13} /> Clear stamp
                  </button>
                )}
              </div>
            </div>
          </AdminCard>
        </div>
      </div>
    </div>
  );
}
