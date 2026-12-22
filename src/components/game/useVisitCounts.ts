"use client";
/**
 * The game's visit, and the two steps before a player can act: opening the list of wallets and
 * connecting one (lib/analytics says what is sent, and what never is). The pack's two steps are
 * counted where they happen, in ChainGameProvider.
 *
 * Mounted once in GameApp, above the closed-game page, so visits count while the game is closed too.
 *
 * **A slow Farcaster host is taken for the web first, and then the whole game mounts again**
 * (MiniAppHost). So where a host could still answer, the count waits a little longer for it, and what
 * was already counted is kept here, outside the component (Bugbot on #636).
 */
import { useEffect, useState } from "react";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useAccount } from "wagmi";
import { countPage, countStep } from "@/lib/analytics";
import { hostable } from "@/lib/miniAppHost";
import { sightingStorageKey } from "@/lib/sightings";
import { useViewer } from "./useViewer";

/** How much longer a count waits for a host, in a window that could have one (a wallet's browser). */
export const LATE_HOST_MS = 4_000;

/** This visit's wallet: whether the browser knew it at first, and whether it has been counted. */
const visit: { before: "yes" | "no" | null; counted: boolean } = { before: null, counted: false };

/** True once "web" or "farcaster" can be believed. */
function useSurfaceKnown(): boolean {
  const { environment } = useViewer();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (environment !== "web") return;
    if (!hostable(window)) return setWaited(true);
    const t = setTimeout(() => setWaited(true), LATE_HOST_MS);
    return () => clearTimeout(t);
  }, [environment]);
  return environment === "farcaster" || (environment === "web" && waited);
}

export function useVisitCounts() {
  const { address } = useAccount();
  const { connectModalOpen } = useConnectModal();
  const known = useSurfaceKnown();

  useEffect(() => {
    if (known) countPage("/play");
  }, [known]);

  // Every door to the list of wallets opens the same modal, so the modal is what is counted.
  useEffect(() => {
    if (connectModalOpen) countStep("connectOpened", { via: "modal" });
  }, [connectModalOpen]);

  // Once a visit, not once a wallet. The browser already keeps the last day it reported this wallet
  // (useWalletSighting), so a returning player can be told from a new one with nothing new stored.
  // It is read as the wallet arrives, before that hook marks it. The wallet itself is never sent.
  useEffect(() => {
    if (!address) return;
    if (visit.before === null) {
      visit.before = "no";
      try {
        if (localStorage.getItem(sightingStorageKey(address)) !== null) visit.before = "yes";
      } catch {
        /* storage blocked: it reads as new */
      }
    }
    if (!known || visit.counted) return;
    visit.counted = true;
    countStep("walletConnected", { before: visit.before });
  }, [address, known]);
}
