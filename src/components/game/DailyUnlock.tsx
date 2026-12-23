"use client";
/**
 * The free letters' locked state, shared by Home and Mint so the two screens can never disagree about
 * who gets them: a free pack of 5 plus 10 free daily letters (decisions.md #21).
 *
 * Two identities unlock it — a Farcaster sign-in, or a Coinbase-verified wallet — shown as two
 * CTAs, not a hierarchy: a Base App player has no Farcaster context at all (the host dropped FID
 * identity 2026-04-09), so for them the verify path isn't the fallback, it's the door.
 */
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { Button } from "./primitives";
import { CircleNotch, SealCheck, XLogo } from "./ui/icons";
import { useGame } from "./state";
import { useViewer } from "./useViewer";
import { useVerifiedWallet } from "./useVerifiedWallet";
import { useProfile, usePublicProfile } from "./useProfile";
import { useOpenUrl } from "./useShare";
import { VERIFY_URL } from "@/lib/onchain/verifications";
import { xEligibleOn, xOldEnough } from "@/lib/profile/rules";

/** One answer for "may this player pull the daily?" — both screens branch on this. */
export function useDailyEligibility(): { eligible: boolean; checking: boolean } {
  const viewer = useViewer();
  const { address } = useAccount();
  const { verified } = useVerifiedWallet();
  const x = usePublicProfile();
  return {
    eligible: viewer.isAuthed || x.xCounts || verified === true,
    // Farcaster context still resolving, the profile still loading, or the attestation check still
    // in flight — during any, the locked row would be a lie about a player about to be eligible.
    // With no wallet there is nothing to check: `verified` stays null for good, so it can't count.
    checking:
      viewer.environment === "loading" || (!viewer.isAuthed && !x.xCounts && ((Boolean(address) && verified === null) || x.loading)),
  };
}

export function DailyUnlock() {
  const viewer = useViewer();
  const { verified, recheck } = useVerifiedWallet();
  const pub = usePublicProfile();
  const profile = useProfile();
  const openUrl = useOpenUrl();
  const { openConnectModal } = useConnectModal();
  const { openSheet } = useGame();
  const { address } = useAccount();
  // No wallet, nothing to check: useVerifiedWallet keeps `null` until a wallet connects.
  const checking = viewer.environment === "loading" || (Boolean(address) && verified === null);
  const linkedX = profile.profile?.x ?? pub.profile?.x ?? null;
  const xCreatedAt = linkedX?.createdAt ?? null;
  const xNotEligible = Boolean(linkedX && !xOldEnough(xCreatedAt));
  const xUnlockDate =
    xCreatedAt && Number.isFinite(new Date(xCreatedAt).getTime()) ? xEligibleOn(xCreatedAt) : null;

  const linkX = async () => {
    if (!address) {
      if (openConnectModal) openConnectModal();
      else openSheet({ kind: "profile" });
      return;
    }
    const inHost = viewer.environment === "farcaster";
    const url = await profile.startXLink(inHost ? "page" : "redirect");
    if (!url) return;
    if (inHost) void openUrl(url);
    else window.location.assign(url);
  };

  return (
    <div className="space-y-2">
      <div className="text-sm text-ink/70">
        A free pack of 5 plus 10 free daily letters, for linking Farcaster{pub.xEnabled ? ", X," : ""} or a Coinbase-verified wallet.
        <div className="text-xs text-ink/70">
          {checking ? "Checking your wallet…" : `${pub.xEnabled ? "Any one" : "Either one"} proves you’re one person.`}
        </div>
      </div>
      {xNotEligible && linkedX && (
        <p className="rounded-lg border border-ink/15 bg-paper px-2.5 py-1.5 text-xs leading-snug text-ink/75">
          {xUnlockDate ? (
            <>
              Your linked X account (@{linkedX.username}) unlocks free letters on{" "}
              {xUnlockDate.toLocaleDateString(undefined, { month: "short", day: "numeric" })} (90-day age rule). Link Farcaster or verify with Coinbase to claim them today.
            </>
          ) : (
            <>
              Your linked X account (@{linkedX.username}) couldn’t be verified for the 90-day age rule.{" "}
              <button type="button" onClick={() => openSheet({ kind: "profile" })} className="font-medium text-teal-ink underline">
                Manage X in your profile
              </button>
              , or link Farcaster or verify with Coinbase to claim them today.
            </>
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          className="enabled:bg-[#855DCD] enabled:text-white"
          disabled={viewer.environment === "loading"}
          onClick={viewer.signIn}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/fc-arch-icon.png"
            alt=""
            width={16}
            height={14}
            decoding="async"
            className={`h-3.5 w-auto ${viewer.environment === "loading" ? "invert opacity-40" : ""}`}
          />{" "}
          Connect Farcaster
        </Button>
        {/* Direct 1-tap X OAuth: signs in if needed and redirects straight to X consent. */}
        {pub.xEnabled && !linkedX && (
          <Button variant="ghost" disabled={profile.busy} onClick={() => void linkX()}>
            {profile.busy ? <CircleNotch weight="bold" className="animate-spin" /> : <XLogo weight="bold" />} Link X
          </Button>
        )}
        <a
          href={VERIFY_URL}
          target="_blank"
          rel="noreferrer"
          // Coming back attested changes nothing until we re-ask the chain, so the same tap that
          // sends them out also schedules the re-check they'd otherwise have to know to do.
          onClick={() => setTimeout(recheck, 4000)}
          className="cel press inline-flex items-center gap-1.5 rounded-xl bg-paper-dark px-3 py-2 text-sm font-extrabold"
        >
          <SealCheck weight="fill" size={15} /> Verify with Coinbase
        </a>
        {verified === false && (
          <button onClick={recheck} className="text-xs font-medium text-ink/70 underline">
            I verified. Check again
          </button>
        )}
      </div>
      {profile.error && (
        <p role="alert" className="text-xs font-medium text-candy-ink">
          {profile.error}
        </p>
      )}
    </div>
  );
}
