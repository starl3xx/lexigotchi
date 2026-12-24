/**
 * Server-side Neynar calls (raw REST — `@neynar/nodejs-sdk` isn't installed; only the React client).
 * Auth via `NEYNAR_API_KEY` in the `x-api-key` header. Server-only (reads the secret key).
 */
import { SITE_URL } from "@/lib/site";

const NEYNAR_BASE = "https://api.neynar.com";
const LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000; // 30-day campaign window
// Bare host (e.g. "lexigotchi.fun") — matches both "…fun" in cast text and "https://…fun/play" in embeds.
const HOST = new URL(SITE_URL).hostname.toLowerCase();

interface NeynarCast {
  hash: string;
  text?: string;
  timestamp?: string;
  author?: { fid?: number };
  embeds?: { url?: string }[];
}

/**
 * Confirm `fid` has recently cast something embedding/mentioning our domain — the trustworthy
 * "shared" signal (the client can't assert this). Ports LHAW's logic: filter the FID's recent feed,
 * re-check the author FID (defense in depth), enforce a lookback window, match the host in text or
 * embeds. Returns the matching cast, or null. Never throws.
 */
export async function verifyShareCast(fid: number): Promise<{ castHash: string; castUrl: string } | null> {
  const key = process.env.NEYNAR_API_KEY;
  if (!key) {
    console.error("[neynar] NEYNAR_API_KEY not set");
    return null;
  }
  const url = `${NEYNAR_BASE}/v2/farcaster/feed?feed_type=filter&filter_type=fids&fids=${fid}&limit=25`;
  let casts: NeynarCast[];
  try {
    const res = await fetch(url, { headers: { "x-api-key": key, accept: "application/json" } });
    if (!res.ok) {
      console.error("[neynar] feed fetch failed:", res.status);
      return null;
    }
    const data = (await res.json()) as { casts?: NeynarCast[] };
    casts = data.casts ?? [];
  } catch (err) {
    console.error("[neynar] feed fetch error:", err);
    return null;
  }

  const cutoff = Date.now() - LOOKBACK_MS;
  for (const cast of casts) {
    if (cast.author?.fid !== fid) continue; // defense in depth (already filtered server-side)
    if (cast.timestamp && new Date(cast.timestamp).getTime() < cutoff) continue;
    const inText = (cast.text ?? "").toLowerCase().includes(HOST);
    const inEmbed = (cast.embeds ?? []).some((e) => e.url?.toLowerCase().includes(HOST));
    if (inText || inEmbed) {
      return { castHash: cast.hash, castUrl: `https://warpcast.com/~/conversations/${cast.hash}` };
    }
  }
  return null;
}

export interface FarcasterProfile {
  fid: number;
  username: string | null;
  displayName: string | null;
  pfpUrl: string | null;
  /**
   * Every wallet Farcaster links to this account (custody + verified), lowercased. The single-bag
   * signal: letters mint to whatever wallet is CONNECTED, and inside a Farcaster host that is
   * always one of these — so a web player connecting an unlinked wallet is quietly forking their
   * collection across contexts, and the UI should say so.
   */
  linkedWallets: string[];
  /** The wallets this account VERIFIED (no custody key), lowercased: what joins a profile automatically. */
  verifiedWallets?: string[];
}

/**
 * Look up a profile by FID.
 *
 * A SIWF credential proves WHICH account signed in, but carries no username or avatar — inside a
 * Farcaster host those arrive free in the SDK context, and on the web they have to be fetched. This
 * is an API-key read, so it is unaffected by the Sign In With Neynar retirement (that was the
 * user-auth product; key-based reads are a separate thing). Never throws.
 */
export async function lookupProfile(fid: number): Promise<FarcasterProfile | null> {
  const key = process.env.NEYNAR_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`${NEYNAR_BASE}/v2/farcaster/user/bulk?fids=${fid}`, {
      headers: { "x-api-key": key, accept: "application/json" },
      // Profiles change rarely; a short cache keeps a page refresh from re-billing the lookup.
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const u = data?.users?.[0];
    if (!u?.fid) return null;
    return {
      fid: Number(u.fid),
      username: u.username ?? null,
      displayName: u.display_name ?? u.username ?? null,
      pfpUrl: u.pfp_url ?? null,
      linkedWallets: [
        ...(u.custody_address ? [String(u.custody_address)] : []),
        ...(u.verified_addresses?.eth_addresses ?? []).map(String),
      ].map((a) => a.toLowerCase()),
    };
  } catch (err) {
    console.error("[neynar] profile lookup failed:", err);
    return null;
  }
}

/** Neynar's `user/bulk` cap per request. */
const BULK_FIDS = 100;

/**
 * Look up many profiles at once — the notification audience's address resolution.
 *
 * The keeper speaks ADDRESSES (that's what the contracts store) and Neynar notifies FIDS, so
 * something has to bridge them. This goes FID → addresses rather than the reverse, because the
 * notifiable population is already bounded by who added the mini app: reverse-resolving every
 * on-chain owner would burn lookups on people who cannot receive a notification at all.
 *
 * Partial failure is tolerated — a chunk that fails drops those FIDs from this pass rather than
 * killing it. A missed hunger warning is recoverable; a keeper that dies mid-run is not.
 */
export async function lookupProfiles(fids: readonly number[]): Promise<FarcasterProfile[]> {
  const key = process.env.NEYNAR_API_KEY;
  if (!key || fids.length === 0) return [];
  const out: FarcasterProfile[] = [];
  for (let i = 0; i < fids.length; i += BULK_FIDS) {
    const chunk = fids.slice(i, i + BULK_FIDS);
    try {
      const res = await fetch(`${NEYNAR_BASE}/v2/farcaster/user/bulk?fids=${chunk.join(",")}`, {
        headers: { "x-api-key": key, accept: "application/json" },
      });
      if (!res.ok) {
        console.error("[neynar] bulk profile lookup failed:", res.status, `(${chunk.length} fids)`);
        continue;
      }
      const data = await res.json();
      for (const u of data?.users ?? []) {
        if (!u?.fid) continue;
        out.push({
          fid: Number(u.fid),
          username: u.username ?? null,
          displayName: u.display_name ?? u.username ?? null,
          pfpUrl: u.pfp_url ?? null,
          linkedWallets: [
            ...(u.custody_address ? [String(u.custody_address)] : []),
            ...(u.verified_addresses?.eth_addresses ?? []).map(String),
          ].map((a) => a.toLowerCase()),
          verifiedWallets: (u.verified_addresses?.eth_addresses ?? []).map((a: unknown) => String(a).toLowerCase()),
        });
      }
    } catch (err) {
      console.error("[neynar] bulk profile lookup error:", err);
    }
  }
  return out;
}

/** A wallet's Farcaster face, for showing other players (the leaderboard, the Dictionary's owners). */
export interface PublicProfile {
  username: string;
  pfpUrl: string | null;
}

/** Neynar's `user/bulk-by-address` cap per request. */
const BULK_ADDRESSES = 350;

/**
 * Farcaster profiles for wallet addresses: the reverse of `lookupProfiles`. The contracts store
 * addresses; players know each other by name and picture. A wallet linked to several accounts takes
 * the first Neynar lists. A wallet with none is simply absent (the UI shows a short address).
 * Partial failure drops that chunk, never the whole call.
 */
export async function profilesByAddress(addresses: readonly string[]): Promise<Record<string, PublicProfile>> {
  return (await profilesByAddressDetailed(addresses)).profiles;
}

/**
 * Same lookup as `profilesByAddress`, also reporting which addresses answered cleanly and every
 * verified/custody FID associated with each address — all from ONE `/v2/farcaster/user/bulk-by-address`
 * call so callers needing both Farcaster faces and FIDs never hit Neynar twice.
 */
export async function farcasterByAddresses(addresses: readonly string[]): Promise<{
  profiles: Record<string, PublicProfile>;
  fids: Map<string, number[]>;
  answered: boolean;
  answeredAddresses: Set<string>;
}> {
  const key = process.env.NEYNAR_API_KEY;
  const out: Record<string, PublicProfile> = {};
  const fids = new Map<string, number[]>();
  const answeredAddresses = new Set<string>();
  const unique = [...new Set(addresses.map((a) => a.toLowerCase()))];
  if (unique.length === 0) return { profiles: out, fids, answered: true, answeredAddresses };
  if (!key) return { profiles: out, fids, answered: false, answeredAddresses };
  let answered = true;
  for (let i = 0; i < unique.length; i += BULK_ADDRESSES) {
    const chunk = unique.slice(i, i + BULK_ADDRESSES);
    try {
      const res = await fetch(`${NEYNAR_BASE}/v2/farcaster/user/bulk-by-address?addresses=${chunk.join(",")}`, {
        headers: { "x-api-key": key, accept: "application/json" },
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(4_000),
      });
      // 404 is Neynar's answer when none of the addresses has an account.
      if (!res.ok) {
        if (res.status !== 404) {
          console.error("[neynar] bulk-by-address failed:", res.status, `(${chunk.length} addresses)`);
          answered = false;
          continue;
        }
        for (const a of chunk) answeredAddresses.add(a);
        continue;
      }
      const data = (await res.json()) as Record<string, { fid?: number; username?: string; pfp_url?: string }[]>;
      for (const a of chunk) answeredAddresses.add(a);
      for (const [addr, users] of Object.entries(data ?? {})) {
        const list = Array.isArray(users) ? users : [];
        const lowerAddr = addr.toLowerCase();
        const u = list[0];
        if (u?.username) out[lowerAddr] = { username: u.username, pfpUrl: u.pfp_url ?? null };
        const addrFids = list.map((x) => Number(x?.fid)).filter((f) => Number.isInteger(f) && f > 0);
        if (addrFids.length) fids.set(lowerAddr, [...new Set(addrFids)]);
      }
    } catch (err) {
      console.error("[neynar] bulk-by-address error:", err);
      answered = false;
    }
  }
  return { profiles: out, fids, answered, answeredAddresses };
}

/**
 * Same lookup as `profilesByAddress`, also reporting which addresses answered cleanly:
 * `answeredAddresses` contains every address from chunks that succeeded (HTTP 2xx or 404), and
 * `answered` is true when every requested address answered cleanly.
 */
export async function profilesByAddressDetailed(
  addresses: readonly string[],
): Promise<{ profiles: Record<string, PublicProfile>; answered: boolean; answeredAddresses: Set<string> }> {
  const { profiles, answered, answeredAddresses } = await farcasterByAddresses(addresses);
  return { profiles, answered, answeredAddresses };
}

/**
 * Every Farcaster account that has verified (or holds custody of) this wallet: their FIDs. For the
 * daily's one-letter rule, which must see a FID the request didn't sign in with. [] on any failure
 * (logged), so a Neynar outage never blocks a daily.
 */
export async function fidsByAddress(address: string): Promise<number[]> {
  const key = process.env.NEYNAR_API_KEY;
  if (!key) return [];
  try {
    const a = address.toLowerCase();
    const res = await fetch(`${NEYNAR_BASE}/v2/farcaster/user/bulk-by-address?addresses=${a}`, {
      headers: { "x-api-key": key, accept: "application/json" },
      next: { revalidate: 300 },
    });
    if (res.status === 404) return []; // Neynar's answer for "no account"
    if (!res.ok) {
      console.error("[neynar] fids-by-address failed:", res.status);
      return [];
    }
    const data = (await res.json()) as Record<string, { fid?: number }[]>;
    const users = Object.entries(data ?? {}).find(([k]) => k.toLowerCase() === a)?.[1] ?? [];
    return [...new Set(users.map((u) => Number(u.fid)).filter((f) => Number.isInteger(f) && f > 0))];
  } catch (err) {
    console.error("[neynar] fids-by-address error:", err);
    return [];
  }
}

/** fidsByAddress for many wallets at once (350 per request): lowercase address → FIDs. Never throws. */
export async function fidsByAddresses(addresses: readonly string[]): Promise<Map<string, number[]>> {
  return (await fidsByAddressesDetailed(addresses)).fids;
}

/**
 * The same lookup, saying whether Farcaster answered in full. `answered` false (no key, or any chunk
 * failed) means an address missing from `fids` may still have a FID: callers that must tell "no FID"
 * from "couldn't ask" read this (lib/db/freeClaims.ts keyOwnedByProfile).
 */
export async function fidsByAddressesDetailed(
  addresses: readonly string[],
): Promise<{ fids: Map<string, number[]>; answered: boolean }> {
  const key = process.env.NEYNAR_API_KEY;
  const out = new Map<string, number[]>();
  const unique = [...new Set(addresses.map((a) => a.toLowerCase()))];
  if (unique.length === 0) return { fids: out, answered: true };
  if (!key) return { fids: out, answered: false };
  let answered = true;
  for (let i = 0; i < unique.length; i += BULK_ADDRESSES) {
    const chunk = unique.slice(i, i + BULK_ADDRESSES);
    try {
      const res = await fetch(`${NEYNAR_BASE}/v2/farcaster/user/bulk-by-address?addresses=${chunk.join(",")}`, {
        headers: { "x-api-key": key, accept: "application/json" },
        next: { revalidate: 300 },
      });
      if (!res.ok) {
        // 404 is Neynar's "none of these addresses has a FID": an answer, not a failure.
        if (res.status !== 404) {
          console.error("[neynar] fids-by-addresses failed:", res.status, `(${chunk.length} addresses)`);
          answered = false;
        }
        continue;
      }
      const data = (await res.json()) as Record<string, { fid?: number }[]>;
      for (const [addr, users] of Object.entries(data ?? {})) {
        const fids = (Array.isArray(users) ? users : []).map((u) => Number(u.fid)).filter((f) => Number.isInteger(f) && f > 0);
        if (fids.length) out.set(addr.toLowerCase(), [...new Set(fids)]);
      }
    } catch (err) {
      console.error("[neynar] fids-by-addresses error:", err);
      answered = false;
    }
  }
  return { fids: out, answered };
}
