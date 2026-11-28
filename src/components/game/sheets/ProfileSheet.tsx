"use client";
/**
 * Your profile, opened from the picture in the header (decisions.md #68). Grouped by the question a
 * player brings, one part each:
 *
 *   You           who the game says you are: picture, name, wallet, where the name comes from, badges
 *   Accounts      what unlocks the free letters: Farcaster, X, Coinbase
 *   Wallets       where your things are: the game wallet first, link another, disconnect
 *   Reminders     how to reach me (browser, email, Telegram, Farcaster) and what to tell me
 *   This device   what this browser keeps: sound, your picture on your cards
 *
 * It was thirteen boxes in one column, with the reminders in four of them. On a computer it is a
 * wide dialog in two columns. A link into it names a part with `focus` ("reminders", "wallets",
 * "move"), and the sheet brings that part into view; "move" also opens the Move panel (Wallets).
 * "Your $WORD" (balance, buy) stays on the balance pill, and is linked at the foot.
 */
import { useEffect } from "react";
import { Sheet } from "../primitives";
import { Wallet } from "../ui/icons";
import { useGame } from "../state";
import { You } from "../profile/You";
import { Accounts } from "../profile/Accounts";
import { Wallets } from "../profile/Wallets";
import { Reminders } from "../profile/Reminders";
import { ThisDevice } from "../profile/ThisDevice";

export function ProfileSheet() {
  const g = useGame();
  const focus = g.state.sheet?.kind === "profile" ? g.state.sheet.focus : undefined;
  // Bring the part a link named into view, once, after the sheet has laid out.
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => document.getElementById(focus === "reminders" ? "profile-reminders" : "profile-wallets")?.scrollIntoView({ block: "start", behavior: "smooth" }), 120);
    return () => clearTimeout(t);
  }, [focus]);

  return (
    <Sheet open onClose={g.closeSheet} title="Your profile" wide>
      <You />
      <div className="lg:grid lg:grid-cols-2 lg:gap-x-10">
        <div className="min-w-0">
          <Accounts />
          <Wallets />
        </div>
        <div className="min-w-0">
          <Reminders />
          <ThisDevice />
        </div>
      </div>
      <button onClick={() => g.openSheet({ kind: "balance" })} className="mx-auto mt-4 flex items-center gap-1.5 text-sm font-medium text-ink/70 underline">
        <Wallet weight="bold" /> Your $WORD
      </button>
    </Sheet>
  );
}
