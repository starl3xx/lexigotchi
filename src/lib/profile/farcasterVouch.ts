/**
 * Does the Farcaster account signed in here count for this profile?
 *
 * It counts once it has verified one of the profile's wallets: its custody address or a verified
 * address, as Farcaster publishes them. That is the beta checklist's rule for "Verify your
 * profile" (`fidOwnsAnyWallet` in lib/db/betaCampaign), and the free letters' rule for a request
 * without a wallet session (lib/onchain/freeIdentity). A web sign-in alone proves the account, not
 * that it is this profile's: anyone can sign in with Farcaster and then connect any wallet.
 *
 * Before this, the profile's Farcaster row read "Linked" for any sign-in, while the checklist
 * didn't count it and Today warned that the wallet wasn't linked: a tester saw all three at once
 * (2026-12-11). The profile, the checklist, and Today now ask this one question.
 *
 * Unknown is not "no": `null` while either list is unread, and the screens then say nothing.
 */
export function farcasterVerifiesProfile(
  /** The signed-in account's custody and verified wallets, or null while unread. */
  fidWallets: readonly string[] | null | undefined,
  /** Every wallet in the profile, or null while unread. */
  profileWallets: readonly string[] | null | undefined,
): boolean | null {
  if (!fidWallets || !profileWallets || profileWallets.length === 0) return null;
  const verified = new Set(fidWallets.map((w) => w.toLowerCase()));
  return profileWallets.some((w) => verified.has(w.toLowerCase()));
}
