"use client";
/**
 * Dedicated Phase 2 Share Card Studio (`ShareCardSheet`), opened from the quiet "Share card"
 * button inside Profile → Collector.
 *
 * Pre-populates from the player’s live Profile (curated 3-Word Showcase, pinned Wordmark,
 * Collector Ledger, Alphabet A–Z coverage, and earned Wordmarks), renders a live WYSIWYG PNG
 * straight from `/c/[slug]/card`, saves layout/finish preferences to Postgres so the player’s
 * public `/c/[slug]` OG card matches, and provides 1-tap Save Image / Post on X / Cast / Copy Link.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { Button, Sheet } from "../primitives";
import { WordmarkMedallion, wordmarkLabel } from "../WordmarkMedallion";
import {
  CaretLeft,
  Check,
  CircleNotch,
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
  DEFAULT_SHARE_CARD_CONFIG,
  MAX_FEATURED_WORDMARKS,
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

function buildCardUrl(slug: string, cfg: ShareCardConfig, opts?: { download?: boolean }): string {
  const sp = new URLSearchParams();
  sp.set("layout", cfg.layout);
  sp.set("finish", cfg.finish);
  const ratioQ = RATIO_OPTIONS.find((r) => r.value === cfg.ratio)?.query ?? "1.91x1";
  sp.set("ratio", ratioQ);
  // Always send `wm` explicitly (even when empty = auto) so Reset to auto overrides any saved picks.
  sp.set("wm", cfg.featuredWordmarks.join(","));
  sp.set("ledger", cfg.showLedger ? "1" : "0");
  sp.set("rarity", cfg.showRarity ? "1" : "0");
  sp.set("az", cfg.showAz ? "1" : "0");
  sp.set("pin", cfg.showPin ? "1" : "0");
  sp.set("wms", cfg.showWm ? "1" : "0");
  sp.set("url", cfg.showUrl ? "1" : "0");
  if (opts?.download) sp.set("download", "1");
  return `/c/${encodeURIComponent(slug)}/card?${sp.toString()}`;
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
  const publicSlug = data
    ? (data.socials.x ?? data.socials.farcaster ?? data.account)
    : (address?.toLowerCase() ?? "");
  const publicUrl = publicSlug ? `${SITE_URL}/c/${encodeURIComponent(publicSlug)}` : `${SITE_URL}/play`;

  const liveCardPath =
    g.state.chainBacked && publicSlug ? buildCardUrl(publicSlug, draft) : null;
  const downloadCardPath =
    g.state.chainBacked && publicSlug ? buildCardUrl(publicSlug, draft, { download: true }) : null;

  // Debounce live PNG preview fetches so rapid clicks feel calm and don't thrash Satori
  const [previewSrc, setPreviewSrc] = useState<string | null>(liveCardPath);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!liveCardPath) {
      setPreviewSrc(null);
      return;
    }
    const id = window.setTimeout(() => setPreviewSrc(liveCardPath), 200);
    return () => window.clearTimeout(id);
  }, [liveCardPath]);

  const filename = `lexigotchi-${(data?.face?.username ?? publicSlug.slice(0, 8) ?? "collector").replace(/[^a-zA-Z0-9_-]/g, "")}.png`;
  const saveImg = useSaveImage(downloadCardPath, filename);

  const persistIfDirty = async (): Promise<boolean> => {
    if (!isDirty) return true;
    const ok = await wmPrefs.saveShareCard(draft, { allowWalletPrompt: true });
    if (ok) {
      await collector.refetch();
      g.toast("Share card saved", "good");
    }
    return ok;
  };

  const handleSaveConfig = async () => {
    await persistIfDirty();
  };

  const shareCopy = useMemo(() => {
    const words = data?.stats.words ?? 0;
    const rankStr = data?.stats.rank ? ` · Rank #${data.stats.rank}` : "";
    const wmCount = unlockedWms.length;
    return `${words} ${words === 1 ? "word" : "words"} collected${rankStr} · ${wmCount} / ${data?.wordmarks.length ?? 20} Wordmarks on @lexigotchi`;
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

  const aspectClass =
    draft.ratio === "3:2"
      ? "aspect-[3/2] max-w-[520px]"
      : draft.ratio === "1:1"
        ? "aspect-square max-w-[440px]"
        : "aspect-[1200/630] max-w-[620px]";

  const isPreviewLoading = Boolean(previewSrc && loadedSrc !== previewSrc);

  return (
    <Sheet open onClose={g.closeSheet} title="Share your Collector card" wide>
      <div className="space-y-5">
        {/* Back to Profile link */}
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

        {/* Live WYSIWYG Preview Stage */}
        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ink/20 bg-paper-dark/40 p-3 sm:p-5">
          {!g.state.chainBacked ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-ink">
                Connect your wallet to generate and share your live Collector card PNG.
              </p>
              <p className="mt-1 text-xs text-ink/70">
                Your layout and finish choices preview here once you’re on Base.
              </p>
            </div>
          ) : (
            <div
              className={`relative w-full overflow-hidden rounded-2xl border-2 border-ink/15 bg-card ${aspectClass}`}
            >
              {previewSrc && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={previewSrc}
                  src={previewSrc}
                  alt="Live Collector share card preview"
                  onLoad={() => setLoadedSrc(previewSrc)}
                  className="h-full w-full object-contain"
                />
              )}
              {isPreviewLoading && (
                <div className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-card px-2.5 py-1 text-xs font-medium text-ink/70">
                  <CircleNotch size={13} weight="bold" className="animate-spin" aria-hidden />
                  Updating…
                </div>
              )}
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
                  <input
                    type="checkbox"
                    checked={draft[key]}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="h-4 w-4 cursor-pointer accent-teal"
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
