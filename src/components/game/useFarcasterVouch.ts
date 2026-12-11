"use client";
/**
 * Whether the Farcaster account signed in here has verified a wallet in this player's profile
 * (lib/profile/farcasterVouch.ts says why that is the question). One answer for the profile's
 * Farcaster row, the beta checklist's first step, and Today's notice (WalletMismatch).
 *
 * `answer`:
 * - "signed-out": no Farcaster sign-in here, so there is nothing to ask.
 * - "unknown": a list is still loading or failed to load. Say nothing.
 * - "yes": it counts.
 * - "no": signed in, but Farcaster has verified none of the profile's wallets.
 *
 * `canLink`: wallets can be linked into a profile here (profiles are switched on), so "link your
 * Farcaster wallet under Wallets" is a fix the player can take. Without it, only verifying the
 * wallet in Farcaster is offered (Bugbot on #603).
 *
 * `checklistCounts`: the beta checklist counts this Farcaster account for the profile. That is
 * "yes", or a sign-in that comes with this wallet's profile session, which the checklist accepts
 * as the free letters do (the owner, 2026-12-11). So on "no" the checklist may still count it:
 * only the copy about the checklist reads this; the Farcaster app still shows the Farcaster
 * account's own wallets, so "this wallet's letters won't show there" stays true.
 */
import { useAccount } from "wagmi";
import { farcasterVerifiesProfile } from "@/lib/profile/farcasterVouch";
import { useProfileSession, usePublicProfile } from "./useProfile";
import { useViewer } from "./useViewer";

export type FarcasterVouch = "signed-out" | "unknown" | "yes" | "no";

export function useFarcasterVouch(): { answer: FarcasterVouch; canLink: boolean; checklistCounts: boolean } {
  const { address } = useAccount();
  const viewer = useViewer();
  const pub = usePublicProfile();
  const session = useProfileSession();
  const canLink = pub.profilesEnabled;
  if (!viewer.isAuthed) return { answer: "signed-out", canLink, checklistCounts: false };
  if (!address) return { answer: "unknown", canLink, checklistCounts: false };
  // With profiles switched off nothing can be linked, so the profile is the connected wallet. With
  // them on, it is the account's wallets once read; a failed read stays unknown.
  const profileWallets =
    pub.loading || !pub.configKnown
      ? null
      : !pub.profilesEnabled
        ? [address]
        : pub.profile
          ? [address, ...(pub.profile.wallets ?? [])]
          : null;
  const counts = farcasterVerifiesProfile(viewer.linkedWallets, profileWallets);
  const answer: FarcasterVouch = counts === null ? "unknown" : counts ? "yes" : "no";
  // useProfileSession reads the CONNECTED wallet's token, and that wallet is always in its profile.
  return { answer, canLink, checklistCounts: answer === "yes" || Boolean(session.token) };
}
