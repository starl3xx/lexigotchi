"use client";
/**
 * The single-collection warning.
 *
 * Letters mint to whatever wallet is CONNECTED. Inside a Farcaster host that is always a wallet
 * linked to the account — but on the web a player can sign in with Farcaster and then connect any
 * wallet at all, quietly forking their collection: web letters in one wallet, in-app letters in
 * another. The app can see this coming (Farcaster publishes the account's linked wallets), so it
 * says so BEFORE the fork happens, not after.
 *
 * It asks the same question as the profile's Farcaster row and the beta checklist's first step
 * (useFarcasterVouch): has the signed-in account verified ANY wallet in this profile? A wallet
 * linked into a profile with a verified wallet already shares its collection, so it is not warned.
 * Each fix it names works on its own, and the button opens the one the game can do: Wallets.
 *
 * Dismissable per session — it's guidance, not a gate. Players with reasons (a dedicated gaming
 * wallet, say) shouldn't be nagged every render.
 */
import { useState } from "react";
import { isBetaCampaignOpen } from "@/lib/betaCampaign";
import { Button, Card } from "./primitives";
import { Warning } from "./ui/icons";
import { useGame } from "./state";
import { useFarcasterVouch } from "./useFarcasterVouch";

export function WalletMismatch() {
  const { openSheet } = useGame();
  const { answer, canLink, checklistCounts } = useFarcasterVouch();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || answer !== "no") return null;

  return (
    <Card className="border-gold bg-gold/10">
      <div className="flex items-start gap-2.5">
        <Warning weight="fill" size={20} className="mt-0.5 shrink-0 text-gold-ink" />
        <div className="text-xs text-ink/70">
          <span className="font-display text-sm font-extrabold text-ink">Your Farcaster account hasn’t verified this wallet.</span>
          <p className="mt-0.5">
            Letters go to the connected wallet, so this one’s won’t show in the Farcaster app
            {isBetaCampaignOpen() && !checklistCounts ? ", and the beta checklist can’t count Farcaster for this profile" : ""}.{" "}
            {canLink ? (
              <>
                Either fix works: <strong>verify this wallet in Farcaster</strong> (Settings, then Verified addresses), or{" "}
                <strong>link your Farcaster wallet</strong> to this profile under Wallets.
              </>
            ) : (
              <>
                To fix it, <strong>verify this wallet in Farcaster</strong> (Settings, then Verified addresses), or connect a
                wallet your account has already verified.
              </>
            )}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {canLink && (
              <Button size="sm" variant="ghost" onClick={() => openSheet({ kind: "profile", focus: "wallets" })}>
                Open Wallets
              </Button>
            )}
            <button onClick={() => setDismissed(true)} className="font-medium text-ink/70 underline">
              I know what I’m doing
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}
