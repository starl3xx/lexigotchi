"use client";
/**
 * The game's visit, and the two steps before a player can act: opening the list of wallets and
 * connecting one (lib/analytics says what is sent, and what never is). The pack's two steps are
 * counted where they happen, in ChainGameProvider.
 *
 * Mounted once in GameApp, above the closed-game page, so visits count while the game is closed too.
 * It waits for the viewer, so "web" or "farcaster" is right.
 */
import { useEffect, useRef } from "react";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useAccount } from "wagmi";
import { countPage, countStep } from "@/lib/analytics";
import { sightingStorageKey } from "@/lib/sightings";
import { useViewer } from "./useViewer";

export function useVisitCounts() {
  const { address } = useAccount();
  const { environment } = useViewer();
  const { connectModalOpen } = useConnectModal();

  useEffect(() => {
    if (environment !== "loading") countPage("/play", environment);
  }, [environment]);

  // Every door to the list of wallets opens the same modal, so the modal is what is counted.
  useEffect(() => {
    if (connectModalOpen) countStep("connectOpened", { via: "modal" });
  }, [connectModalOpen]);

  // Once a visit, not once a wallet. The browser already keeps the last day it reported this wallet
  // (useWalletSighting), so a returning player can be told from a new one with nothing new stored.
  // The wallet itself is never sent.
  const connected = useRef(false);
  useEffect(() => {
    if (!address || environment === "loading" || connected.current) return;
    connected.current = true;
    let before = false;
    try {
      before = localStorage.getItem(sightingStorageKey(address)) !== null;
    } catch {
      /* storage blocked: it reads as new */
    }
    countStep("walletConnected", { before: before ? "yes" : "no" });
  }, [address, environment]);
}
