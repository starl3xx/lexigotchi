"use client";
/**
 * Shared client cache-busting and fetch helpers for `/api/player/[address]`.
 * Kept in a leaf module so both `useProfile` (wallet link/unlink refreshes) and `useWordmarks`
 * can bust collector queries without introducing a circular import.
 */
import type { PlayerCollectorResponse } from "@/lib/wordmarks";

const collectorBustByAddr = new Map<string, number>();

export function bustPlayerCollector(address?: string | null): void {
  const ts = Date.now();
  if (address) {
    collectorBustByAddr.set(address.toLowerCase(), ts);
    return;
  }
  collectorBustByAddr.set("*", ts);
}

export function collectorUrl(addr: string): string {
  const lower = addr.toLowerCase();
  const ts = Math.max(collectorBustByAddr.get(lower) ?? 0, collectorBustByAddr.get("*") ?? 0);
  return `/api/player/${encodeURIComponent(lower)}${ts ? `?t=${ts}` : ""}`;
}

export async function fetchPlayerCollector(addr: string): Promise<PlayerCollectorResponse> {
  const res = await fetch(collectorUrl(addr));
  if (!res.ok) throw new Error(`player ${res.status}`);
  return (await res.json()) as PlayerCollectorResponse;
}
