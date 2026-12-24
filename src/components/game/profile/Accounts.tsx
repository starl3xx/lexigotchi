"use client";
/**
 * What unlocks the free letters (decisions.md #21): a pack of 5 plus 10 daily letters per verified
 * profile, from Farcaster, X (once switched on), or a Coinbase-verified wallet. The free letters
 * are this part's first line, because they are what the accounts are for.
 */
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { Button } from "../primitives";
import { Switch } from "../controls";
import { CircleNotch, SealCheck, XLogo } from "../ui/icons";
import { GameIcon } from "../GameIcon";
import { useGame } from "../state";
import { useViewer } from "../useViewer";
import { useVerifiedWallet } from "../useVerifiedWallet";
import { useDailyEligibility } from "../DailyUnlock";
import { useProfile } from "../useProfile";
import { useWordmarkPrefs } from "../useWordmarks";
import { useOpenUrl } from "../useShare";
import { useFarcasterVouch } from "../useFarcasterVouch";
import { isBetaCampaignOpen } from "@/lib/betaCampaign";
import { VERIFY_URL } from "@/lib/onchain/verifications";
import { xEligibleOn, xOldEnough } from "@/lib/profile/rules";
import { Done, Quiet, Row, Section } from "./parts";

export function Accounts() {
  const g = useGame();
  const viewer = useViewer();
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { verified, recheck } = useVerifiedWallet();
  const daily = useDailyEligibility();
  const p = useProfile();
  const wmPrefs = useWordmarkPrefs();
  const openUrl = useOpenUrl();
  // With no wallet and no Farcaster, there is nothing to check: the hook's "checking" would spin forever.
  const checking = daily.checking && (Boolean(address) || viewer.environment === "loading");
  const x = p.profile?.x ?? null;
  const viaFc = p.profile?.viaFarcaster?.length ?? 0;
  const dailyWith = p.xEnabled ? "X, Farcaster, or Coinbase" : "Farcaster or Coinbase";
  const fl = g.freeLetters;

  const linkX = async () => {
    // Inside a Farcaster host, X opens in another browser that can't return into the frame: the
    // callback shows a "go back to the game" page, and the profile refetches when the game regains focus.
    const inHost = viewer.environment === "farcaster";
    const url = await p.startXLink(inHost ? "page" : "redirect");
    if (!url) return;
    if (inHost) void openUrl(url);
    else window.location.assign(url);
  };

  // Signed in IS linked, even before the username arrives (web sign-in proves the FID first, and
  // /api/auth/profile fills the name in later, or fails): Bugbot on #136.
  const fcLinked = viewer.isAuthed;
  const vouch = useFarcasterVouch();
  const fcLabel = viewer.username ? `@${viewer.username}` : viewer.fid ? `FID ${viewer.fid}` : "Farcaster";

  return (
    <Section id="accounts" title="Accounts" sub="Any one of these unlocks your free letters, and makes the first word you wake each day free.">
      <div className={`mt-2 flex items-start gap-2 rounded-xl border-2 border-ink/15 px-3 py-2 text-sm ${daily.eligible ? "bg-wash-teal" : "bg-wash-gold"}`}>
        <GameIcon name="gift" size={18} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <span>
            <span className="font-medium">Free letters:</span>{" "}
            {daily.eligible ? (
              <>
                a pack of 5 and 10 daily letters, one a day.
                {fl &&
                  (fl.done || fl.dailyLeft != null) &&
                  ` ${fl.done ? `You’ve had all ${fl.dailyLimit} daily letters` : `${fl.dailyLeft} daily letter${fl.dailyLeft === 1 ? "" : "s"} left`}${fl.packTaken ? ", and your pack is opened." : ", and your free pack of 5 is ready."}`}
              </>
            ) : checking ? (
              <>checking your accounts…</>
            ) : (
              <>link {dailyWith} for a pack of 5 and 10 daily letters.</>
            )}
          </span>
          {daily.eligible && g.state.chainBacked && g.state.status === "ready" && (
            (() => {
              const packReady = Boolean(fl && !fl.packTaken && !fl.packStop);
              const dailyReady = !g.state.dailyMinted && !(fl && (fl.done || fl.stop));
              if (!packReady && !dailyReady) return null;
              return (
                <div className="mt-2 flex flex-wrap gap-2">
                  {packReady && (
                    <Button size="sm" variant="primary" onClick={() => g.openPack()}>
                      Open free pack
                    </Button>
                  )}
                  {dailyReady && (
                    <Button size="sm" variant={packReady ? "ghost" : "primary"} onClick={() => g.dailyMint()}>
                      Pull free letter
                    </Button>
                  )}
                </div>
              );
            })()
          )}
        </div>
      </div>

      <div className="divide-y-2 divide-ink/10">
        {/* Farcaster. The row reads this browser's sign-in; a profile whose wallets joined through
            Farcaster says so, so it never reads "Link" beside two wallets "via Farcaster". */}
        <Row
          icon={
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/fc-arch-icon.png" alt="" width={14} height={12} decoding="async" className="h-3 w-auto" />
          }
          iconBg="bg-[#855DCD]"
          name="Farcaster"
          detail={
            fcLinked
              ? viewer.username && viewer.fid
                ? `${fcLabel} · FID ${viewer.fid}`
                : fcLabel
              : viaFc > 0
                ? `${viaFc === 1 ? "A wallet" : `${viaFc} wallets`} joined through it. Sign in here to use its name and picture.`
                : "Free letters, name, and picture"
          }
          action={
            fcLinked ? (
              // Sign-out exists only on the web: inside a Farcaster host the identity IS the host's.
              viewer.environment === "web" ? <Quiet onClick={viewer.signOut}>Sign out</Quiet> : <Done>Linked</Done>
            ) : viewer.environment === "web" ? (
              <Button size="sm" variant="ghost" onClick={viewer.signIn}>
                {viaFc > 0 ? "Sign in" : "Link"}
              </Button>
            ) : null
          }
        >
          {/* Signed in is not yet this profile's: the account must have verified one of its wallets
              (useFarcasterVouch). Without this line the row read as done while the beta checklist
              didn't count it (2026-12-11). */}
          {fcLinked && vouch.answer === "no" && (
            <p className="text-xs leading-snug text-ink/70">
              {isBetaCampaignOpen() && !vouch.checklistCounts
                ? "It hasn’t verified a wallet in this profile, so the beta checklist can’t count it yet."
                : "It hasn’t verified a wallet in this profile, so this wallet’s letters won’t show in the Farcaster app."}{" "}
              {vouch.canLink
                ? "Verify this wallet in Farcaster (Settings, then Verified addresses), or link your Farcaster wallet under Wallets."
                : "Verify this wallet in Farcaster (Settings, then Verified addresses)."}
            </p>
          )}
        </Row>

        {/* X: shown once the server has it switched on, and while an X account is still linked with
            X switched off (the link stays public, so its Unlink must stay reachable: Bugbot on #137).
            Linking makes the account public next to the wallet, so the notice sits under Link. */}
        {(p.xEnabled || x) && (
          <Row
            icon={<XLogo weight="bold" size={13} className="text-paper" />}
            iconBg="bg-ink"
            name="X"
            detail={
              x
                ? xOldEnough(x.createdAt) || !x.createdAt
                  ? `@${x.username} · shown publicly with your wallets`
                  : `@${x.username} · free letters from ${xEligibleOn(x.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
                : "Free letters, name, and picture"
            }
            action={
              x ? (
                <Quiet onClick={() => void p.unlinkX()} disabled={p.busy}>
                  Unlink
                </Quiet>
              ) : p.xEnabled && (address || openConnectModal) ? (
                // An X link belongs to a wallet, so with none connected the same tap opens the wallet
                // picker first. A hidden button read as broken ("why doesn't X show Link?").
                <Button size="sm" variant="ghost" disabled={p.busy} onClick={() => (address ? void linkX() : openConnectModal?.())}>
                  {p.busy ? <CircleNotch className="animate-spin" /> : "Link"}
                </Button>
              ) : null
            }
          >
            {!x && p.xEnabled && (
              <p className="text-xs leading-snug text-ink/70">
                {!address && "Connect a wallet first: X links to it. "}Your X account will show publicly next to your wallet. The account must be older than 90 days for the free letters. You can unlink anytime.
              </p>
            )}
          </Row>
        )}

        {/* Coinbase verification: proves one person, so it unlocks the daily (no name or picture). */}
        <Row
          icon={<SealCheck weight="fill" size={14} className="text-paper" />}
          iconBg="bg-[#0052FF]"
          name="Coinbase verified"
          detail={
            verified === true
              ? (p.profile?.wallets?.length ?? 1) > 1
                ? "A wallet in your profile is verified" // the check covers every linked wallet
                : "This wallet is verified"
              : address && verified === null
                ? "Checking this wallet…"
                : address
                  ? "Verify this wallet for the free letters"
                  : "Connect a verified wallet"
          }
          action={
            verified === true ? (
              <Done>Verified</Done>
            ) : address ? (
              <>
                <a href={VERIFY_URL} target="_blank" rel="noreferrer" onClick={() => setTimeout(recheck, 4000)} className="cel-sm press rounded-lg bg-card px-2.5 py-1 text-xs font-extrabold">
                  Verify ↗
                </a>
                {/* Verification usually outlasts the 4-second re-check, and a "no" gets cached. */}
                {verified === false && <Quiet onClick={recheck}>Check again</Quiet>}
              </>
            ) : openConnectModal ? (
              <Button size="sm" variant="ghost" onClick={openConnectModal}>
                Connect
              </Button>
            ) : null
          }
        />
      </div>

      {/* Public Leaderboard card social links visibility (opt-in toggles) */}
      {g.state.chainBacked && p.enabled && address && (
        <div className="mt-3 border-t-2 border-dashed border-ink/15 pt-3">
          <p className="text-xs font-medium text-ink">Show on your public player card</p>
          <p className="mt-0.5 text-xs text-ink/70">
            Choose which linked accounts appear when players tap you on the Leaderboard.
            {wmPrefs.needsWalletSignIn && " First change asks for one free wallet signature (no gas)."}
          </p>
          <div className="mt-2 space-y-2">
            <label className="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span className="text-ink">X</span>
              <Switch
                checked={wmPrefs.prefs?.showX ?? true}
                disabled={wmPrefs.saving}
                onChange={(e) =>
                  void wmPrefs.setSocialVisibility(
                    { showX: e.target.checked },
                    { allowWalletPrompt: true },
                  )
                }
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span className="text-ink">Farcaster</span>
              <Switch
                checked={wmPrefs.prefs?.showFarcaster ?? true}
                disabled={wmPrefs.saving}
                onChange={(e) =>
                  void wmPrefs.setSocialVisibility(
                    { showFarcaster: e.target.checked },
                    { allowWalletPrompt: true },
                  )
                }
              />
            </label>
            {p.telegramEnabled && (
              <label className="flex cursor-pointer items-center justify-between gap-2 text-sm">
                <span className="text-ink">Telegram</span>
                <Switch
                  checked={wmPrefs.prefs?.showTelegram ?? false}
                  disabled={wmPrefs.saving}
                  onChange={(e) =>
                    void wmPrefs.setSocialVisibility(
                      { showTelegram: e.target.checked },
                      { allowWalletPrompt: true },
                    )
                  }
                />
              </label>
            )}
          </div>
          {wmPrefs.error && (
            <p role="status" className="mt-1.5 text-xs font-medium text-candy-ink">
              {wmPrefs.error}
            </p>
          )}
        </div>
      )}
    </Section>
  );
}
