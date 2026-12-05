"use client";
/**
 * Dynamically loaded Neynar MiniAppProvider bridge — imported ONLY inside a Farcaster or Base App
 * mini-app host (`MiniAppHost` when `mode === "host"`), keeping `@neynar/react` (~863 KB raw JS +
 * CSS) out of `/play`'s initial bundle on the open web.
 */
import "@neynar/react/dist/style.css";
import { MiniAppProvider, useMiniApp as useNeynarMiniApp } from "@neynar/react";
import { useMemo, type ReactNode } from "react";
import { MiniAppContext } from "./MiniAppHost";

export default function NeynarHostBridge({
  analyticsEnabled,
  backButtonEnabled,
  children,
}: {
  analyticsEnabled?: boolean;
  backButtonEnabled?: boolean;
  children: ReactNode;
}) {
  return (
    <MiniAppProvider analyticsEnabled={analyticsEnabled} backButtonEnabled={backButtonEnabled}>
      <HostBridge>{children}</HostBridge>
    </MiniAppProvider>
  );
}

/** Hands Neynar's state to the game. Neynar renders this only once its SDK has loaded. */
function HostBridge({ children }: { children: ReactNode }) {
  const mini = useNeynarMiniApp();
  const value = useMemo(
    () => ({ isSDKLoaded: mini.isSDKLoaded, context: mini.context, added: mini.added }),
    [mini.isSDKLoaded, mini.context, mini.added],
  );
  return <MiniAppContext.Provider value={value}>{children}</MiniAppContext.Provider>;
}
