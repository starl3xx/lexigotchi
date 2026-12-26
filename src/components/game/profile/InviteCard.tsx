"use client";
/**
 * Invite-a-friend card inside ProfileSheet: gives every player a clean `/play?ref=<slug>` link,
 * 1-tap Copy / Post on X / Cast actions, and live progress toward the leveled Town Crier Wordmark.
 */
import { useState } from "react";
import { Button } from "../primitives";
import { Check, Copy, FarcasterArch, LinkSimple, XLogo } from "../ui/icons";
import { WordmarkMedallion } from "../WordmarkMedallion";
import { usePostToX, useShare } from "../useShare";
import { useGame } from "../state";
import { inviteCastText, inviteUrl, inviteXText } from "@/lib/referrals";
import type { WordmarkState } from "@/lib/wordmarks";

export function InviteCard({
  slug,
  townCrier,
}: {
  slug: string;
  townCrier?: WordmarkState | null;
}) {
  const g = useGame();
  const postToX = usePostToX();
  const share = useShare();
  const [copied, setCopied] = useState(false);

  const link = inviteUrl(slug);
  const tier = townCrier?.tier ?? 0;
  const progress = townCrier?.progress;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      g.toast("Invite link copied", "good");
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      g.toast("Couldn’t copy the link", "bad");
    }
  }

  return (
    <div className="cel-sm mb-4 rounded-2xl bg-wash-gold px-4 py-3.5 text-ink">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0">
          <WordmarkMedallion id="town-crier" tier={tier > 0 ? tier : 1} ghost={tier === 0} size="sm" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-base font-extrabold leading-tight">Invite friends</h3>
            <span className="fact text-xs text-ink/70">
              {tier === 3
                ? "Town Crier III unlocked"
                : progress
                  ? `${progress.label} active friends`
                  : "Unlocks Town Crier"}
            </span>
          </div>
          <p className="mt-0.5 text-xs leading-snug text-ink/70">
            Share your link to invite friends to Lexigotchi. When 1, 5, or 15 friends play on Base, you unlock Town Crier I, II, and III.
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 rounded-xl border-2 border-ink/20 bg-card px-3 py-2">
        <LinkSimple weight="bold" size={14} className="shrink-0 text-ink/40" aria-hidden />
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink">{link}</span>
        <Button size="sm" variant="ghost" onClick={() => void copyLink()}>
          {copied ? <Check weight="bold" size={14} aria-hidden /> : <Copy weight="bold" size={14} aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() => void postToX({ text: inviteXText(), url: link })}
        >
          <XLogo weight="bold" size={14} aria-hidden />
          Post on X
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void share({ text: inviteCastText(), embed: link })}
        >
          <FarcasterArch size={14} />
          Cast
        </Button>
      </div>
    </div>
  );
}
