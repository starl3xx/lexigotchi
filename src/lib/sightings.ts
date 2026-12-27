/**
 * Wallet sightings: the game tells the server, once per wallet per UTC day, that a wallet is
 * connected, so the operator console can count wallets that connect and then do nothing onchain
 * (a connect alone leaves no trace anywhere else). Pure rules here; the table is schema.ts
 * `wallet_sightings`, the writes are lib/db/sightings.ts, the route is `/api/players/seen`.
 */
import { isAddress } from "viem";
import { parseRefSlug } from "./referrals";

export type SightingVia = "web" | "farcaster";
export const SIGHTING_VIAS: readonly SightingVia[] = ["web", "farcaster"];

/** The UTC day number (days since the Unix epoch), the same day the game's daily letter uses. */
export function utcDay(ms: number = Date.now()): number {
  return Math.floor(ms / 86_400_000);
}

/** The request body, checked: a wallet address, where the game runs, and an optional `?ref=` slug. */
export function parseSighting(body: unknown): { address: string; via: SightingVia; ref?: string } | null {
  if (!body || typeof body !== "object") return null;
  const { address, via, ref } = body as { address?: unknown; via?: unknown; ref?: unknown };
  if (typeof address !== "string" || !isAddress(address, { strict: false })) return null;
  if (typeof via !== "string" || !SIGHTING_VIAS.includes(via as SightingVia)) return null;
  const out: { address: string; via: SightingVia; ref?: string } = {
    address: address.toLowerCase(),
    via: via as SightingVia,
  };
  const parsedRef = typeof ref === "string" ? parseRefSlug(ref) : null;
  if (parsedRef) out.ref = parsedRef;
  return out;
}

/** The browser's "already told the server today" key, per wallet. */
const SEEN_PREFIX = "lexigotchi:seen:";
export const sightingStorageKey = (address: string) => `${SEEN_PREFIX}${address.toLowerCase()}`;

/** Has any wallet played in this browser before? Read from the marks above; nothing new is kept. */
export function browserHasPlayed(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(SEEN_PREFIX)) return true;
  } catch {
    /* storage blocked: it reads as new */
  }
  return false;
}
