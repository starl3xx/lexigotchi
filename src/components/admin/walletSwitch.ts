"use client";
/**
 * Change the connected wallet without leaving the console (the owner, 2026-12-23: every gift stopped
 * because the Ledger wasn't the wallet connected).
 *
 * A wallet has to be disconnected before the wallet list opens again, and AdminGate shows its own
 * screen while nothing is connected, which took down the console and whatever was typed in it. So a
 * switch started HERE keeps the console up: it disconnects, opens the list, and ends when a wallet
 * connects (the gate then judges that wallet as usual) or when the list is closed with none chosen.
 * Only the screen is kept: the gated routes check each request on the server.
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useAccount, useConnections, useDisconnect } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";

/** "leaving": the old wallet is being disconnected. "choosing": the wallet list is open. */
type Phase = "idle" | "leaving" | "choosing";

let phase: Phase = "idle";
const listeners = new Set<() => void>();
const get = () => phase;
function set(next: Phase) {
  phase = next;
  for (const l of listeners) l();
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
const usePhase = () => useSyncExternalStore(subscribe, get, () => "idle" as Phase);

/** Disconnect, and have AdminGate open the wallet list. */
export function useSwitchWallet(): () => Promise<void> {
  const connections = useConnections();
  const { disconnectAsync } = useDisconnect();
  return useCallback(async () => {
    set("leaving");
    try {
      // Every one: with another connection left, wagmi would move to it instead of to none.
      for (const { connector } of connections) await disconnectAsync({ connector });
    } catch {
      set("idle"); // still connected: nothing changed
    }
  }, [connections, disconnectAsync]);
}

/** For AdminGate: runs the switch, and says whether to keep the console up while it goes on. */
export function useWalletSwitch(): boolean {
  const now = usePhase();
  const { isConnected } = useAccount();
  const { openConnectModal, connectModalOpen } = useConnectModal();
  const seenOpen = useRef(false);
  useEffect(() => {
    if (now === "leaving" && !isConnected && openConnectModal) {
      seenOpen.current = false;
      set("choosing");
      openConnectModal();
    } else if (now === "choosing") {
      if (connectModalOpen) seenOpen.current = true;
      if (isConnected || (seenOpen.current && !connectModalOpen)) set("idle");
    }
  }, [now, isConnected, openConnectModal, connectModalOpen]);
  return now !== "idle";
}
