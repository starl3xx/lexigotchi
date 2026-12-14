/**
 * Who a wallet is, for any list of players (the world, the swap board): its account (linked
 * wallets, lib/db/walletLinks.ts) and its face (the account's chosen X or Farcaster identity, or the
 * Farcaster face of the wallet or its account's first wallet). Server-only. Never throws past a
 * Farcaster read: a profile read that fails falls back to Farcaster faces alone.
 */
import { accountsOf } from "@/lib/db/walletLinks";
import { profilesByAddressDetailed } from "@/lib/neynar";
import { publicProfileRows } from "@/lib/db/profiles";
import { mergePublicFaces, type PublicFace } from "./rules";
import { profilesEnabled } from "./session";

export async function playerFaces(
  wallets: Iterable<string>,
): Promise<{
  accountFor: Map<string, string>;
  profiles: Record<string, PublicFace>;
  /** Wallets whose final merged face is authoritative (both profile DB and required Farcaster reads succeeded). */
  resolved: Set<string>;
  complete: boolean;
}> {
  const shown = [...new Set([...wallets].map((w) => w.toLowerCase()))];
  // accountsOf never throws: without migration 0008 every wallet is its own account.
  const accountFor = await accountsOf(shown);
  const accounts = [...new Set(accountFor.values())];
  const { profiles: fcAll, answeredAddresses: fcAnswered } = await profilesByAddressDetailed([
    ...new Set([...shown, ...accounts]),
  ]);
  const farcaster: typeof fcAll = {};
  for (const w of shown) {
    const face = fcAll[w] ?? fcAll[accountFor.get(w) ?? w];
    if (face) farcaster[w] = face;
  }
  let dbAnswered = true;
  const accountRows = profilesEnabled()
    ? await publicProfileRows(accounts).catch(() => {
        dbAnswered = false;
        return [];
      })
    : [];
  const rowByAccount = new Map(accountRows.map((r) => [r.address, r]));
  const rows = shown.flatMap((w) => {
    const r = rowByAccount.get(accountFor.get(w) ?? w);
    return r ? [{ ...r, address: w }] : [];
  });
  // A wallet's merged face is authoritative only when the profile DB read succeeded AND either
  // X explicitly overrides Farcaster (`nameSource === "x"` with an X username) or Farcaster
  // answered cleanly for both the wallet and its canonical account.
  const resolved = new Set<string>();
  if (dbAnswered) {
    for (const w of shown) {
      const acct = accountFor.get(w) ?? w;
      const r = rowByAccount.get(acct);
      const xWins = Boolean(r?.nameSource === "x" && r.xUsername);
      if (xWins || (fcAnswered.has(w) && fcAnswered.has(acct))) resolved.add(w);
    }
  }
  return {
    accountFor,
    profiles: mergePublicFaces(farcaster, rows),
    resolved,
    complete: resolved.size === shown.length,
  };
}
