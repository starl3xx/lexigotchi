"use client";
/**
 * Road to Opening Night (Base Mainnet, December 22, 2026) — 7-step testnet beta checklist sheet.
 *
 * Shows a live interactive preview of the gift-only `Holidays 2026` card face (using the player's
 * own rarest spelled word when they hold one, else HEYOO), real-time verified checkmarks across
 * all 7 steps, 1-tap actions for every step, and the Base mainnet payout wallet.
 */
import { useCallback, useMemo, useState } from "react";
import {
  BETA_REWARD_NAME,
  BETA_REWARD_SCENE,
  BETA_SNAPSHOT_LABEL,
  betaShareText,
  betaSignHint,
  betaVerifyHint,
  EMPTY_BETA_PROGRESS,
  MAINNET_LAUNCH_LABEL,
  summarizeBetaProgress,
  type BetaStepId,
} from "@/lib/betaCampaign";
import { HOUSE_WORD } from "@/lib/examples";
import { SITE_URL, TELEGRAM_GROUP_URL } from "@/lib/site";
import { showcaseWordText } from "@/lib/showcase";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import type { Gild } from "../TileCharacter";
import type { Tier } from "@/lib/economy";
import { Button, Sheet } from "../primitives";
import { Check, CircleNotch, ArrowClockwise, FarcasterArch, TelegramLogo, XLogo } from "../ui/icons";
import { useGame } from "../state";
import { focusConnectDoor, isSignedOut } from "../signedOut";
import { useTierOf } from "../useRarity";
import { useViewer } from "../useViewer";
import { useAddMiniApp } from "../useAddMiniApp";
import { useOpenUrl, usePostToX } from "../useShare";
import { useLetterpressStatus } from "../useLetterpress";
import { useBetaCampaign } from "../useBetaCampaign";
import { useFarcasterVouch } from "../useFarcasterVouch";

const TIER_ORDER: Record<Tier, number> = { Mythic: 0, Legendary: 1, Rare: 2, Uncommon: 3, Common: 4 };

const STEP_BADGE = {
  done: "border-teal-ink/40 bg-wash-teal text-teal-ink",
  open: "border-ink bg-paper text-ink",
} as const;

function shortAddr(addr: string): string {
  return addr.length > 10 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

export function BetaCampaignSheet() {
  const { state, closeSheet, nav, openSheet } = useGame();
  const beta = useBetaCampaign();
  const viewer = useViewer();
  const { add, adding, added: addedMiniApp, inFarcaster } = useAddMiniApp();
  const openUrl = useOpenUrl();
  const postToX = usePostToX();
  const tierOf = useTierOf();
  const lp = useLetterpressStatus();
  const lpOpen = lp.deployed && Boolean(lp.status?.window.open && !lp.status?.paused);

  const [refreshing, setRefreshing] = useState(false);
  const [castPosted, setCastPosted] = useState(false);

  const signedOut = isSignedOut(state);
  const vouch = useFarcasterVouch();
  const fcUnverified = vouch.answer === "no";
  // Signed in with Farcaster, but this wallet has no profile session: one wallet sign-in counts it.
  // While that sign-in and its read are out, the step keeps saying so (Bugbot on #604).
  const fcNeedsSession = fcUnverified && (beta.signing || (!beta.readWithSession && beta.canSignIn));
  const summary = beta.data?.summary ?? summarizeBetaProgress(EMPTY_BETA_PROGRESS);
  const progress = beta.data?.progress ?? EMPTY_BETA_PROGRESS;

  // Preview the player's own rarest word by the fire, or HEYOO when they haven't spelled one yet.
  const preview = useMemo(() => {
    if (state.words.length === 0) {
      return {
        word: HOUSE_WORD,
        upper: [true, true, true, true, true],
        gild: 0 as const,
        tier: tierOf(HOUSE_WORD),
        owned: false,
      };
    }
    const sorted = [...state.words].sort(
      (a, b) => (TIER_ORDER[tierOf(a.word)] ?? 9) - (TIER_ORDER[tierOf(b.word)] ?? 9) || b.prestigeLevel - a.prestigeLevel,
    );
    const top = sorted[0];
    return {
      word: top.word,
      upper: top.upper,
      gild: Math.min(5, Math.max(0, top.prestigeLevel)) as Gild,
      tier: tierOf(top.word),
      owned: true,
    };
  }, [state.words, tierOf]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await beta.refresh();
    } finally {
      setRefreshing(false);
    }
  }, [beta]);

  const handleShare = useCallback(async () => {
    beta.setActionNote(null);
    const sharePath = preview.owned
      ? `/s/${showcaseWordText(preview.word, preview.upper)}`
      : "/play";
    const shareUrl = `${SITE_URL}${sharePath}`;
    const text = betaShareText(preview.owned ? preview.word : null);

    if (viewer.fid) {
      // Farcaster-linked player: compose a cast embedding our domain, then server-verify via Neynar.
      try {
        if (inFarcaster) {
          const sdk = (await import("@farcaster/miniapp-sdk")).default;
          const result = await sdk.actions.composeCast({ text, embeds: [shareUrl] as [string] });
          if (!result?.cast) {
            beta.setActionNote("Cast not posted yet. Tap Share to post it.");
            return;
          }
        } else {
          const url = new URL("https://warpcast.com/~/compose");
          url.searchParams.set("text", text);
          url.searchParams.append("embeds[]", shareUrl);
          void openUrl(url.toString());
        }
        setCastPosted(true);
        await beta.recordAction("share_farcaster");
      } catch {
        beta.setActionNote("Couldn’t open the cast composer. Try again.");
      }
      return;
    }

    // Web-only player (X >90d or Coinbase Verified): open pre-filled X composer and record share.
    void postToX({ text, url: shareUrl });
    await beta.recordAction("share_x");
  }, [beta, inFarcaster, openUrl, postToX, preview.owned, preview.upper, preview.word, viewer.fid]);

  const handleVerifyCast = useCallback(async () => {
    await beta.recordAction("share_farcaster");
  }, [beta]);

  const handleAddApp = useCallback(async () => {
    beta.setActionNote(null);
    const res = await add();
    if (res.ok) {
      await beta.refresh();
    } else if (res.error) {
      beta.setActionNote(res.error);
    }
  }, [add, beta]);

  const handleJoinTelegram = useCallback(async () => {
    if (TELEGRAM_GROUP_URL) void openUrl(TELEGRAM_GROUP_URL);
    await beta.recordAction("telegram_group");
  }, [beta, openUrl]);

  const go = (dest: () => void) => {
    closeSheet();
    dest();
  };

  const renderAction = (id: BetaStepId, done: boolean) => {
    if (signedOut) return null;
    if (done) {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-teal-ink/35 bg-wash-teal px-2.5 py-1 text-xs font-medium text-teal-ink">
          <Check size={12} weight="bold" /> Done
        </span>
      );
    }

    switch (id) {
      case "verify":
        // Signed in with a Farcaster account that hasn't verified this profile's wallets. First the
        // free wallet sign-in (the checklist then counts the account, as the free letters do); with
        // a session already, the fix the game can do is under Wallets (link the Farcaster wallet).
        if (fcNeedsSession) {
          return (
            <Button size="sm" variant="ghost" disabled={beta.signing} onClick={() => void beta.signInToCount()}>
              {beta.signing ? "Signing…" : "Sign in"}
            </Button>
          );
        }
        return fcUnverified && vouch.canLink ? (
          <Button size="sm" variant="ghost" onClick={() => openSheet({ kind: "profile", focus: "wallets" })}>
            Wallets
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => openSheet({ kind: "profile" })}>
            Profile
          </Button>
        );
      case "pack":
        return (
          <Button size="sm" variant="primary" onClick={() => go(() => nav("mint"))}>
            Mint
          </Button>
        );
      case "roll":
        return (
          <Button size="sm" variant="ghost" onClick={() => go(() => nav("bag"))}>
            Collection
          </Button>
        );
      case "word":
        return (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => go(() => nav(progress.spelledWordAt ? "home" : "claim"))}
          >
            {progress.spelledWordAt ? "Wake word" : "Spell"}
          </Button>
        );
      case "room":
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {lpOpen && (
              <Button size="sm" variant="gold" onClick={() => go(() => nav("letterpress"))}>
                Letterpress
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => go(() => nav("swap"))}>
              Market
            </Button>
            <Button size="sm" variant="ghost" onClick={() => go(() => nav("shop"))}>
              Shop
            </Button>
          </div>
        );
      case "share":
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {viewer.fid && castPosted && (
              <Button
                size="sm"
                variant="ghost"
                disabled={beta.acting === "share_farcaster"}
                onClick={() => void handleVerifyCast()}
              >
                Verify cast
              </Button>
            )}
            <Button
              size="sm"
              variant="teal"
              disabled={beta.acting === "share_farcaster" || beta.acting === "share_x"}
              onClick={() => void handleShare()}
            >
              {beta.acting === "share_farcaster" || beta.acting === "share_x" ? (
                <CircleNotch size={14} weight="bold" className="animate-spin" />
              ) : viewer.fid ? (
                <FarcasterArch size={14} />
              ) : (
                <XLogo size={14} weight="bold" />
              )}
              {viewer.fid ? "Cast" : "Share on X"}
            </Button>
          </div>
        );
      case "reach":
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            {inFarcaster && !addedMiniApp && (
              <Button size="sm" variant="primary" disabled={adding} onClick={() => void handleAddApp()}>
                {adding ? <CircleNotch size={14} weight="bold" className="animate-spin" /> : null}
                Add app
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => openSheet({ kind: "profile", focus: "reminders" })}>
              Reminders
            </Button>
            {TELEGRAM_GROUP_URL && (
              <Button
                size="sm"
                variant="teal"
                disabled={beta.acting === "telegram_group"}
                onClick={() => void handleJoinTelegram()}
              >
                <TelegramLogo size={14} weight="bold" />
                Telegram ↗
              </Button>
            )}
          </div>
        );
    }
  };

  return (
    <Sheet open title={`Opening Night · ${MAINNET_LAUNCH_LABEL}`} onClose={closeSheet}>
      <div className="space-y-4">
        {/* Live preview of the gift-only Holidays 2026 card face */}
        <div className="space-y-2">
          <div className="mx-auto w-full max-w-[380px]">
            <SceneFrame
              scene={BETA_REWARD_SCENE}
              word={preview.word}
              upper={preview.upper}
              gild={preview.gild}
              tier={preview.tier}
              watch
            />
          </div>
          <p className="text-center text-xs text-ink/70">
            <strong className="font-medium text-ink">{BETA_REWARD_NAME}</strong> · Gift-only card face, never sold in the Shop
          </p>
        </div>

        {/* Intro + progress summary */}
        <div className="cel-sm rounded-2xl bg-card p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-extrabold leading-snug text-ink">
                {summary.complete
                  ? "You’re locked in for Opening Night!"
                  : `Earn ${BETA_REWARD_NAME} free on Base mainnet`}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink/70">
                {summary.complete
                  ? `All 7 steps are verified. We’ll mint ${BETA_REWARD_NAME} to your wallet when Base mainnet opens on ${MAINNET_LAUNCH_LABEL}.`
                  : `Complete all 7 steps on Base Sepolia before ${BETA_SNAPSHOT_LABEL}. Progress you already made in the beta counts automatically.`}
              </p>
            </div>
            {!signedOut && (
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing || beta.fetching}
                aria-label="Refresh beta checklist progress"
                title="Refresh progress"
                className="hit-44 round-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-ink/20 bg-paper text-ink/70 hover:text-ink disabled:opacity-50"
              >
                <ArrowClockwise size={15} weight="bold" className={refreshing || beta.fetching ? "animate-spin" : ""} />
              </button>
            )}
          </div>

          {!signedOut && (
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-ink/70">
                <span>
                  {summary.doneCount} of {summary.totalCount} completed
                </span>
                <span>Cutoff: {BETA_SNAPSHOT_LABEL}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full border border-ink/25 bg-paper">
                <div
                  className="h-full origin-left bg-teal transition-transform duration-300"
                  style={{ transform: `scaleX(${summary.doneCount / summary.totalCount})` }}
                />
              </div>
            </div>
          )}

          {signedOut && (
            <div className="mt-3">
              <Button
                full
                variant="primary"
                onClick={() => {
                  closeSheet();
                  focusConnectDoor();
                }}
              >
                Connect wallet to track progress
              </Button>
            </div>
          )}
        </div>

        {beta.actionNote && (
          <p role="status" className="rounded-xl border-2 border-ink/20 bg-paper px-3 py-2 text-xs leading-relaxed text-ink">
            {beta.actionNote}
          </p>
        )}

        {/* The 7-item checklist */}
        <ol className="space-y-2">
          {summary.steps.map((step) => (
            <li
              key={step.id}
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-ink/15 bg-card px-3.5 py-2.5"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span
                  aria-hidden
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-extrabold ${
                    STEP_BADGE[step.done ? "done" : "open"]
                  }`}
                >
                  {step.done ? <Check size={13} weight="bold" /> : step.n}
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-extrabold leading-tight text-ink">{step.title}</p>
                  <p className="mt-0.5 text-xs leading-snug text-ink/70">
                    {step.id === "verify" && !step.done && fcUnverified
                      ? fcNeedsSession
                        ? betaSignHint(viewer.username)
                        : betaVerifyHint(viewer.username, vouch.canLink)
                      : (step.detail ?? step.sub)}
                  </p>
                </div>
              </div>
              {renderAction(step.id, step.done)}
            </li>
          ))}
        </ol>

        {/* Mainnet delivery wallet note */}
        <div className="rounded-xl border-2 border-ink/15 bg-paper px-3.5 py-2.5 text-xs leading-relaxed text-ink/70">
          {beta.data?.payoutWallet ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                Mainnet delivery wallet:{" "}
                <strong className="font-mono font-medium text-ink">{shortAddr(beta.data.payoutWallet)}</strong>
              </span>
              <button
                type="button"
                onClick={() => openSheet({ kind: "profile", focus: "wallets" })}
                className="font-medium text-ink underline underline-offset-2"
              >
                Change in Profile
              </button>
            </div>
          ) : (
            <span>
              One {BETA_REWARD_NAME} card face per verified profile, minted free on Base mainnet on {MAINNET_LAUNCH_LABEL}.
            </span>
          )}
        </div>
      </div>
    </Sheet>
  );
}
