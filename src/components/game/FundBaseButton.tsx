"use client";
/**
 * Add ETH or USDC on Base via Coinbase Onramp (when `NEXT_PUBLIC_ONRAMP_ENABLED=1` and CDP keys
 * are configured on the server) or Coinbase’s public Base funding link otherwise.
 *
 * Pre-opens a blank tab synchronously on the open web before awaiting `/api/onramp/session` so
 * Safari and mobile browsers never block the checkout popup.
 */
import { useState } from "react";
import { COINBASE_FUND_FALLBACK_URL, isAllowedOnrampUrl, type OnrampAsset } from "@/lib/onrampConstants";
import { hostAnswered } from "@/lib/miniAppHost";
import { Button } from "./primitives";
import { CircleNotch } from "./ui/icons";
import { useGame } from "./state";
import { useOpenUrl } from "./useShare";
import { useViewer } from "./useViewer";

export function FundBaseButton({
  address,
  asset = "USDC",
  emphasis = false,
  compact = false,
}: {
  address?: string;
  asset?: OnrampAsset;
  emphasis?: boolean;
  compact?: boolean;
}) {
  const g = useGame();
  const openUrl = useOpenUrl();
  const viewer = useViewer();
  const [busy, setBusy] = useState(false);

  const onrampOn = process.env.NEXT_PUBLIC_ONRAMP_ENABLED === "1";

  const onFund = async () => {
    if (busy) return;
    if (!onrampOn || !address) {
      void openUrl(COINBASE_FUND_FALLBACK_URL);
      return;
    }

    setBusy(true);
    // Open synchronously on the open web before awaiting fetch so Safari does not block it.
    // `hostAnswered()` catches Base App (which has no FID) as well as Farcaster.
    const inMini = hostAnswered() || viewer.environment === "farcaster";
    const popup = !inMini ? window.open("", "_blank") : null;
    if (popup) popup.opener = null;

    try {
      const res = await fetch("/api/onramp/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address, asset }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; fallbackUrl?: string } | null;
      const target =
        data?.ok && typeof data.url === "string" && isAllowedOnrampUrl(data.url)
          ? data.url
          : COINBASE_FUND_FALLBACK_URL;

      if (target === COINBASE_FUND_FALLBACK_URL && !data?.ok) {
        g.toast("Opening Coinbase to add funds on Base", "info");
      }

      if (popup && !popup.closed) {
        popup.location.replace(target);
      } else {
        void openUrl(target);
      }
    } catch {
      if (popup && !popup.closed) {
        popup.location.replace(COINBASE_FUND_FALLBACK_URL);
      } else {
        void openUrl(COINBASE_FUND_FALLBACK_URL);
      }
    } finally {
      setBusy(false);
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => void onFund()}
        className="font-medium underline underline-offset-2 disabled:opacity-60"
      >
        {busy ? "Opening Coinbase…" : `Add ${asset} on Base ↗`}
      </button>
    );
  }

  return (
    <Button full size="sm" variant={emphasis ? "teal" : "ghost"} disabled={busy} onClick={() => void onFund()}>
      {busy ? (
        <>
          <CircleNotch className="animate-spin" /> Opening Coinbase…
        </>
      ) : (
        `Need ${asset} on Base? Add with Coinbase ↗`
      )}
    </Button>
  );
}
