/**
 * Does the Farcaster account signed in here count for this profile?
 *
 * It counts once it has verified one of the profile's wallets: its custody address or a verified
 * address, as Farcaster publishes them (`fidOwnsAnyWallet` in lib/db/betaCampaign). A web sign-in
 * alone proves the account, not that it is this profile's: anyone can sign in with Farcaster and
 * then connect any wallet.
 *
 * Before this, the profile's Farcaster row read "Linked" for any sign-in, while the checklist
 * didn't count it and Today warned that the wallet wasn't linked: a tester saw all three at once
 * (2026-12-11). The profile, the checklist, and Today now ask this one question.
 *
 * The beta checklist and the free letters ALSO count a sign-in that comes with a profile session
 * from one of the profile's wallets (lib/onchain/freeIdentity; for the checklist, the owner's
 * choice of 2026-12-11). That doesn't make the Farcaster app show this wallet's letters, so this
 * question stays as it is, and only the copy about the checklist reads the session too
 * (`useFarcasterVouch`'s `checklistCounts`).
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
