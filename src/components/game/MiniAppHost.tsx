"use client";
/**
 * The Farcaster host, or the web, decided by whether a host answers (lib/miniAppHost says why).
 *
 * Neynar's MiniAppProvider mounts only once a host has answered — and is loaded dynamically via
 * `./NeynarHostBridge` so open-web players never download `@neynar/react` (~863 KB raw JS + CSS).
 * Inside Farcaster and the Base app it still calls `sdk.actions.ready()` (which drops the host's
 * splash screen), shows the back button, and reports notification opens. On the web, and in a
 * wallet browser where nobody answers, it never mounts: it would render nothing while it waited.
 *
 * `useMiniApp()` here replaces `@neynar/react`'s hook, which throws outside Neynar's provider. It
 * carries only what the game reads.
 */
import sdk, { type Context } from "@farcaster/miniapp-sdk";
import { createContext, useContext, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { hostable, watchHost, type HostMode } from "@/lib/miniAppHost";

type BridgeProps = {
  analyticsEnabled?: boolean;
  backButtonEnabled?: boolean;
  children: ReactNode;
};

export interface MiniApp {
  /** False while the page is still deciding. */
  isSDKLoaded: boolean;
  /** The host's context; null on the web. */
  context: Context.MiniAppContext | null;
  /** Saved to the player's Farcaster apps (the host's own flag). */
  added: boolean;
}

const DECIDING: MiniApp = { isSDKLoaded: false, context: null, added: false };
const WEB: MiniApp = { isSDKLoaded: true, context: null, added: false };
export const MiniAppContext = createContext<MiniApp>(DECIDING);

export function useMiniApp(): MiniApp {
  return useContext(MiniAppContext);
}

export function MiniAppHost({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<HostMode>("deciding");
  const [Bridge, setBridge] = useState<ComponentType<BridgeProps> | null>(null);
  useEffect(() => {
    let active = true;
    const stop = watchHost({
      hostable: hostable(window),
      context: () => sdk.context,
      set: (next) => {
        if (!active) return;
        if (next === "web") {
          setMode("web");
          return;
        }
        // Load NeynarHostBridge before flipping to "host" so the tree never unmounts to null
        // while `@neynar/react` downloads, and dismiss the splash screen if the chunk fails.
        void import("./NeynarHostBridge")
          .then((mod) => {
            if (!active) return;
            setBridge(() => mod.default);
            setMode("host");
          })
          .catch(() => {
            void sdk.actions.ready().catch(() => {});
            if (active) setMode("web");
          });
      },
    });
    return () => {
      active = false;
      stop();
    };
  }, []);

  // Nothing until decided, as before, so the server's HTML and the first paint don't change. A late
  // host answer swaps "web" for "host" and remounts the game once, early, on a slow host only.
  if (mode === "deciding") return null;
  if (mode === "web" || !Bridge) return <MiniAppContext.Provider value={WEB}>{children}</MiniAppContext.Provider>;
  return (
    <Bridge analyticsEnabled backButtonEnabled>
      {children}
    </Bridge>
  );
}
