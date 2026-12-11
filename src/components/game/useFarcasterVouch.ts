"use client";
/**
 * Whether the Farcaster account signed in here has verified a wallet in this player's profile
 * (lib/profile/farcasterVouch.ts says why that is the question). One answer for the profile's
 * Farcaster row, the beta checklist's first step, and Today's notice (WalletMismatch).
 *
 * - "signed-out": no Farcaster sign-in here, so there is nothing to ask.
 * - "unknown": a list is still loading or failed to load. Say nothing.
 * - "yes": it counts.
 * - "no": signed in, but Farcaster has verified none of the profile's wallets.
 */
import { useAccount } from "wagmi";
import { farcasterVerifiesProfile } from "@/lib/profile/farcasterVouch";
import { usePublicProfile } from "./useProfile";
import { useViewer } from "./useViewer";

export type FarcasterVouch = "signed-out" | "unknown" | "yes" | "no";

export function useFarcasterVouch(): FarcasterVouch {
  const { address } = useAccount();
  const viewer = useViewer();
  const pub = usePublicProfile();
  if (!viewer.isAuthed) return "signed-out";
  if (!address) return "unknown";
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
  return counts === null ? "unknown" : counts ? "yes" : "no";
}
