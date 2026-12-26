"use client";
/**
 * Dedicated Phase 2 Share Card Studio (`ShareCardSheet`), opened from the quiet "Share card"
 * button inside Profile → Collector.
 *
 * Renders an instant 0ms client-side preview using the exact same `renderCollectorCardElement`
 * JSX tree that `/c/[address]/card` rasterizes with Satori, so switching layouts, finishes,
 * ratios, featured Wordmarks, or module toggles is instantaneous with zero network lag — while
 * Save Image and public `/c/[slug]` OG cards export the exact same design as crisp PNGs.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { Button, Sheet } from "../primitives";
import { Tick } from "../controls";
import { WordmarkMedallion } from "../WordmarkMedallion";
import { SceneFrame } from "../../scenes/SceneFrame";
import { Lockup } from "../../brand/Lockup";
import type { Gild } from "../TileCharacter";
import {
  CaretLeft,
  Check,
  DownloadSimple,
  FarcasterArch,
  LinkSimple,
  XLogo,
} from "../ui/icons";
import { useGame } from "../state";
import { usePlayerCollector, useWordmarkPrefs } from "../useWordmarks";
import { usePostToX, useSaveImage, useShare } from "../useShare";
import { SITE_URL } from "@/lib/site";
import {
  BROWSER_CARD_FONTS,
  collectorTableInk,
  ratioDimensions,
  renderCollectorCardElement,
} from "@/app/_og/collectorCard";
import { svgDataUri } from "@/lib/cardArt/engrave";
import { tableDoc } from "@/lib/cardArt/table";
import {
  DEFAULT_SHARE_CARD_CONFIG,
  MAX_FEATURED_WORDMARKS,
  WORDMARKS,
  wordmarkLabel,
  type PlayerCollectorResponse,
  type ShareCardConfig,
  type ShareCardFinish,
  type ShareCardLayout,
  type ShareCardRatio,
  type WordmarkId,
} from "@/lib/wordmarks";

const LAYOUT_OPTIONS: readonly { value: ShareCardLayout; label: string }[] = [
  { value: "showcase", label: "3-Word Showcase" },
  { value: "hero", label: "Hero Grail" },
  { value: "ledger", label: "Ledger + A–Z" },
  { value: "folio", label: "Wordmark Folio" },
];

const FINISH_OPTIONS: readonly { value: ShareCardFinish; label: string }[] = [
  { value: "daylight", label: "Daylight Paper" },
  { value: "night", label: "Night Table" },
  { value: "rarity", label: "Rarity Tint" },
];

const RATIO_OPTIONS: readonly { value: ShareCardRatio; label: string; query: string }[] = [
  { value: "1.91:1", label: "1.91:1 · X / OG", query: "1.91x1" },
  { value: "3:2", label: "3:2 · Farcaster", query: "3x2" },
  { value: "1:1", label: "1:1 · Square", query: "1x1" },
];

function configKey(c: ShareCardConfig): string {
  return JSON.stringify([
    c.layout,
    c.finish,
    c.ratio,
    c.featuredWordmarks,
    c.showLedger,
    c.showRarity,
    c.showAz,
    c.showPin,
    c.showWm,
    c.showUrl,
  ]);
}

function buildDownloadUrl(canonical: string, cfg: ShareCardConfig): string {
  const sp = new URLSearchParams();
  sp.set("layout", cfg.layout);
  sp.set("finish", cfg.finish);
  const ratioQ = RATIO_OPTIONS.find((r) => r.value === cfg.ratio)?.query ?? "1.91x1";
  sp.set("ratio", ratioQ);
  sp.set("wm", cfg.featuredWordmarks.join(","));
  sp.set("ledger", cfg.showLedger ? "1" : "0");
  sp.set("rarity", cfg.showRarity ? "1" : "0");
  sp.set("az", cfg.showAz ? "1" : "0");
  sp.set("pin", cfg.showPin ? "1" : "0");
  sp.set("wms", cfg.showWm ? "1" : "0");
  sp.set("url", cfg.showUrl ? "1" : "0");
  sp.set("download", "1");
  return `/c/${encodeURIComponent(canonical)}/card?${sp.toString()}`;
}

/**
 * Pixel-exact, zero-latency scaled viewport over `renderCollectorCardElement`.
 * Scales the intrinsic 1200×630 / 1200×800 / 1080×1080 Satori layout cleanly to fit any
 * mobile or desktop sheet width with 0ms updates on every control tap.
 */
function ScaledCollectorPreview({
  data,
  config,
  footerUrl,
}: {
  data: PlayerCollectorResponse;
  config: ShareCardConfig;
  footerUrl: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const { width, height } = ratioDimensions(config.ratio);
  const [boxWidth, setBoxWidth] = useState<number>(560);

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setBoxWidth(w);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [config.ratio]);

  const scale = boxWidth / width;
  const scaledHeight = Math.max(120, Math.round(height * scale));
  const maxWidthClass =
    config.ratio === "3:2"
      ? "max-w-[540px]"
      : config.ratio === "1:1"
        ? "max-w-[440px]"
        : "max-w-[640px]";

  const cardTree = useMemo(() => {
    const curated = data.hasCustomShowcase
      ? data.showcaseSlots.filter((c): c is NonNullable<typeof c> => c !== null)
      : data.topWords;
    const leadTier = curated[0]?.tier ?? data.topWords[0]?.tier;
    const tableUri = svgDataUri(tableDoc(width, height, collectorTableInk(config.finish, leadTier)));
    return renderCollectorCardElement({
      data,
      config,
      footerUrl,
      fonts: BROWSER_CARD_FONTS,
      tableBackground: (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: `url("${tableUri}")`,
            backgroundSize: "100% 100%",
          }}
        />
      ),
      brandLockup: <Lockup height={34} tone={config.finish === "night" ? "dark" : "paper"} />,
        renderWordCard: (card, slotW, _slotH, { ground }) => {
          // Match wordCard's exact proportional border-box concentric geometry so the inner 16:9
          // SceneFrame aligns pixel-for-pixel with server PNGs across all layouts and ratios.
          const bw = Math.max(1, Math.round((4 * slotW) / 1200));
          const innerW = Math.max(120, slotW - 2 * bw);
          const innerH = Math.round((innerW * 9) / 16);
          const k = innerW / 1200;
          const shX = Math.max(2, Math.round(7 * k));
          const shY = Math.max(2, Math.round(9 * k));
          return (
            <div
              style={{
                width: innerW + 2 * bw,
                height: innerH + 2 * bw,
                borderRadius: Math.round(innerW * (26 / 1200)) + bw,
                border: `${bw}px solid ${ground === "dark" ? "#3d5669" : "#1b1714"}`,
                boxShadow: `${shX}px ${shY}px 0 ${ground === "dark" ? "#091016" : "rgba(0,0,0,0.36)"}`,
                overflow: "hidden",
                background: "#fcf7ea",
                // the preview is inert (`pointer-events-none` on its wrapper), but its cards watch the
                // mouse (decisions.md #79): useGaze reads pointer moves on the letters' row
                pointerEvents: "auto",
              }}
            >
              <SceneFrame
                scene={card.scene}
                word={card.word}
                upper={card.upper}
                tier={card.tier}
                number={card.number}
                gild={card.prestigeLevel as Gild}
                watch
              />
            </div>
          );
        },
      });
  }, [data, config, footerUrl, width, height]);

  return (
    <div
      ref={hostRef}
      className={`relative w-full overflow-hidden rounded-2xl border-2 border-ink/15 ${maxWidthClass}`}
      style={{ height: scaledHeight }}
      aria-label="Live Collector share card preview"
    >
      <div
        className="pointer-events-none select-none"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width,
          height,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        {cardTree}
      </div>
    </div>
  );
}

export function ShareCardSheet() {
  const g = useGame();
  const { address } = useAccount();
  const collector = usePlayerCollector(address);
  const wmPrefs = useWordmarkPrefs({ loadPrefs: false });
  const postToX = usePostToX();
  const shareToFc = useShare();

  const data = collector.data;
  const savedConfig = useMemo<ShareCardConfig>(
    () => data?.shareCard ?? { ...DEFAULT_SHARE_CARD_CONFIG, featuredWordmarks: [] },
    [data?.shareCard],
  );

  const [draft, setDraft] = useState<ShareCardConfig>(savedConfig);
  const [copied, setCopied] = useState(false);
  const syncedAccountRef = useRef<string | null>(null);
  const syncedSavedKeyRef = useRef<string>("");

  // Sync draft when account or server-saved config loads/changes
  useEffect(() => {
    const acct = data?.account ?? null;
    const savedKey = configKey(savedConfig);
    if (acct !== syncedAccountRef.current || savedKey !== syncedSavedKeyRef.current) {
      syncedAccountRef.current = acct;
      syncedSavedKeyRef.current = savedKey;
      setDraft(savedConfig);
    }
  }, [data?.account, savedConfig]);

  const unlockedWms = useMemo(
    () => (data?.wordmarks ?? []).filter((w) => w.unlocked && w.tier > 0),
    [data?.wordmarks],
  );

  const isDirty = configKey(draft) !== configKey(savedConfig);

  // Public share slug uses opt-in handle when public, else canonical wallet address
  const publicHandle = data ? (data.socials.x ?? data.socials.farcaster ?? null) : null;
  const publicSlug = data ? (publicHandle ?? data.account) : (address?.toLowerCase() ?? "");
  const publicUrl = publicSlug ? `${SITE_URL}/c/${encodeURIComponent(publicSlug)}` : `${SITE_URL}/play`;
  const footerUrl = publicHandle ? `lexigotchi.fun/c/${publicHandle}` : "lexigotchi.fun";

  // Pass canonical wallet address to /card download so the server skips handle DB/Neynar lookup
  const downloadCardPath =
    g.state.chainBacked && data?.account ? buildDownloadUrl(data.account, draft) : null;

  const filename = `lexigotchi-${(data?.face?.username ?? publicSlug.slice(0, 8) ?? "collector").replace(/[^a-zA-Z0-9_-]/g, "")}.png`;
  const saveImg = useSaveImage(downloadCardPath, filename);

  const handleSaveConfig = async () => {
    if (!isDirty) return;
    const ok = await wmPrefs.saveShareCard(draft, { allowWalletPrompt: true });
    if (ok) {
      await collector.refetch();
      g.toast("Share card saved", "good");
    }
  };

  const shareCopy = useMemo(() => {
    const words = data?.stats.words ?? 0;
    const rankStr = data?.stats.rank ? ` · Rank #${data.stats.rank}` : "";
    const wmCount = unlockedWms.length;
    return `${words} ${words === 1 ? "word" : "words"} collected${rankStr} · ${wmCount} / ${data?.wordmarks.length ?? WORDMARKS.length} Wordmarks on @lexigotchi`;
  }, [data?.stats.words, data?.stats.rank, data?.wordmarks.length, unlockedWms.length]);

  const handlePostX = () => {
    if (isDirty) return;
    // Call synchronously inside click handler so browser user activation is preserved for popups.
    void postToX({ text: shareCopy, url: publicUrl });
  };

  const handleCastFc = () => {
    if (isDirty) return;
    void shareToFc({ text: shareCopy, embed: publicUrl });
  };

  const handleCopyLink = async () => {
    if (isDirty) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      g.toast("Collector link copied", "good");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      g.toast("Couldn’t copy link", "bad");
    }
  };

  const toggleFeaturedWm = (id: WordmarkId) => {
    setDraft((prev) => {
      const exists = prev.featuredWordmarks.includes(id);
      if (exists) {
        return { ...prev, featuredWordmarks: prev.featuredWordmarks.filter((w) => w !== id) };
      }
      if (prev.featuredWordmarks.length >= MAX_FEATURED_WORDMARKS) return prev;
      return { ...prev, featuredWordmarks: [...prev.featuredWordmarks, id] };
    });
  };

  return (
    <Sheet open onClose={g.closeSheet} title="Share your Collector card" wide>
      <div className="space-y-5">
        {/* Back to Profile link + Ratio selector */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => g.openSheet({ kind: "profile", tab: "collector" })}
            className="inline-flex items-center gap-1 text-xs font-medium text-ink/70 underline hover:text-ink"
          >
            <CaretLeft weight="bold" size={13} aria-hidden />
            Back to Collector tab
          </button>
          <div className="flex flex-wrap items-center gap-1.5">
            {RATIO_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, ratio: opt.value }))}
                className={`rounded-lg border-2 px-2.5 py-1 text-xs font-medium transition-colors ${
                  draft.ratio === opt.value
                    ? "border-ink bg-ink text-paper"
                    : "border-ink/20 bg-card text-ink/70 hover:border-ink/50 hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Instant 0ms Live Preview Stage */}
        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ink/20 bg-paper-dark/40 p-3 sm:p-5">
          {data ? (
            <ScaledCollectorPreview data={data} config={draft} footerUrl={footerUrl} />
          ) : (
            <div className="py-10 text-center text-xs text-ink/70">
              Loading your Collector card…
            </div>
          )}

          {/* Export & Share Bar */}
          <div className="mt-4 flex w-full flex-wrap items-center justify-center gap-2">
            <Button
              size="sm"
              variant="teal"
              disabled={!downloadCardPath || saveImg.saving}
              onClick={() => void saveImg.save()}
            >
              <DownloadSimple weight="bold" size={15} aria-hidden />
              {saveImg.saving ? "Saving…" : "Save image"}
            </Button>
            <Button
              size="sm"
              variant="ink"
              disabled={!g.state.chainBacked || wmPrefs.saving || isDirty}
              onClick={handlePostX}
            >
              <XLogo weight="bold" size={14} aria-hidden />
              Post on X
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!g.state.chainBacked || wmPrefs.saving || isDirty}
              onClick={handleCastFc}
            >
              <FarcasterArch
                size={15}
                className="text-[#855DCD] [[data-theme=night]_&]:text-[#A688EB]"
              />
              Cast
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!g.state.chainBacked || wmPrefs.saving || isDirty}
              onClick={() => void handleCopyLink()}
            >
              {copied ? (
                <Check weight="bold" size={14} aria-hidden />
              ) : (
                <LinkSimple weight="bold" size={14} aria-hidden />
              )}
              {copied ? "Copied" : "Copy link"}
            </Button>
          </div>
          {g.state.chainBacked && isDirty && (
            <p className="mt-2 text-center text-xs text-ink/70">
              Save your changes below to update your public link before posting or copying.
            </p>
          )}
          {!g.state.chainBacked && (
            <p className="mt-2 text-center text-xs text-ink/70">
              Connect your wallet on Base to save PNGs and share your live `/c/` link.
            </p>
          )}
        </div>

        {/* Customization Controls */}
        <div className="grid grid-cols-1 gap-4 rounded-2xl border-2 border-ink/15 bg-card p-4 sm:grid-cols-2">
          {/* Layout */}
          <div>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <span className="font-display text-sm font-extrabold text-ink">Layout</span>
              <span className="text-xs text-ink/70">Uses your Profile Showcase</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LAYOUT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, layout: opt.value }))}
                  className={`rounded-xl border-2 px-3 py-1.5 text-xs font-medium transition-colors ${
                    draft.layout === opt.value
                      ? "border-ink bg-ink text-paper"
                      : "border-ink/15 bg-paper text-ink/70 hover:border-ink/50 hover:text-ink"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Finish */}
          <div>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <span className="font-display text-sm font-extrabold text-ink">Card stock finish</span>
              <span className="text-xs text-ink/70">Saved to your OG card</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FINISH_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, finish: opt.value }))}
                  className={`rounded-xl border-2 px-3 py-1.5 text-xs font-medium transition-colors ${
                    draft.finish === opt.value
                      ? "border-ink bg-ink text-paper"
                      : "border-ink/15 bg-paper text-ink/70 hover:border-ink/50 hover:text-ink"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Featured Wordmarks */}
          <div className="sm:col-span-2">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <span className="font-display text-sm font-extrabold text-ink">Featured Wordmarks</span>
              <span className="text-xs text-ink/70">
                {draft.featuredWordmarks.length > 0
                  ? `${draft.featuredWordmarks.length} / ${MAX_FEATURED_WORDMARKS} picked`
                  : "Auto (top earned)"}
              </span>
            </div>
            {unlockedWms.length === 0 ? (
              <p className="text-xs text-ink/70">Unlock Wordmarks as you play to feature them here.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {unlockedWms.map((wm) => {
                  const selected = draft.featuredWordmarks.includes(wm.id);
                  const disabled =
                    !selected && draft.featuredWordmarks.length >= MAX_FEATURED_WORDMARKS;
                  return (
                    <button
                      key={wm.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleFeaturedWm(wm.id)}
                      className={`wm-host inline-flex items-center gap-1.5 rounded-full border-2 py-0.5 pl-1 pr-2.5 text-xs font-medium transition-colors disabled:opacity-45 ${
                        selected
                          ? "border-teal-ink bg-wash-teal text-ink"
                          : "border-ink/15 bg-paper text-ink/70 hover:border-ink/50 hover:text-ink"
                      }`}
                    >
                      <WordmarkMedallion id={wm.id} tier={wm.tier} size="xs" />
                      <span>{wordmarkLabel(wm.id, wm.tier)}</span>
                    </button>
                  );
                })}
                {draft.featuredWordmarks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, featuredWordmarks: [] }))}
                    className="px-2 py-1 text-xs font-medium text-ink/70 underline hover:text-ink"
                  >
                    Reset to auto
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Module Toggles */}
          <div className="sm:col-span-2">
            <div className="mb-2 font-display text-sm font-extrabold text-ink">Show on card</div>
            <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
              {(
                [
                  ["showLedger", "Collector Ledger & standings"],
                  ["showRarity", "5-tier Rarity mix bar"],
                  ["showAz", "A–Z Alphabet strip"],
                  ["showPin", "Pinned Wordmark beside handle"],
                  ["showWm", "Featured Wordmarks footer"],
                  ["showUrl", "Collector link in footer"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center justify-between gap-2 text-xs text-ink"
                >
                  <span>{label}</span>
                  <Tick
                    checked={draft[key]}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                  />
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Save Defaults Bar */}
        {g.state.chainBacked && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/15 bg-paper-dark/40 px-3.5 py-2.5">
            <div className="min-w-0 text-xs text-ink/70">
              {wmPrefs.shareCardError ? (
                <span role="status" className="font-medium text-candy-ink">
                  {wmPrefs.shareCardError}
                </span>
              ) : isDirty ? (
                <span>
                  Save to update your live{" "}
                  <span className="font-medium text-ink">/c/{publicSlug}</span> OG card.
                </span>
              ) : (
                <span>
                  Public link:{" "}
                  <span className="font-medium text-ink">lexigotchi.fun/c/{publicSlug}</span>
                </span>
              )}
            </div>
            <Button
              size="sm"
              variant={isDirty ? "teal" : "ghost"}
              disabled={!isDirty || wmPrefs.saving}
              onClick={() => void handleSaveConfig()}
            >
              {wmPrefs.saving
                ? "Saving…"
                : isDirty
                  ? wmPrefs.needsWalletSignIn
                    ? "Sign in & save"
                    : "Save as default"
                  : "Saved"}
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
