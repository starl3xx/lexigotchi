"use client";
/**
 * "Copy link" beside a share's Post on X (starl3xx, 2026-11-30: "can you add 'Copy link' next to
 * the 'Post [WORD] on X' button? In case they just want to share the URL?"). It copies the same
 * link the post carries, so a pasted link shows the same card. Uses `CopyMorphIcon` so the button
 * itself morphs into a teal checkmark ("Copied!") right under the player's finger/cursor. Where the
 * browser won't let the page write to the clipboard (some in-app browsers), the link shows in a box
 * to copy by hand, never a silent failure. Under 360 px the button is its icon alone (the label
 * stays for a screen reader), so it keeps one line beside the X button on the smallest phones;
 * `compact` does the same on every phone (under sm), for an X button with a longer label ("Post my
 * earnings on X").
 */
import { useState } from "react";
import { Button } from "./primitives";
import { INPUT_CLS } from "./controls";
import { CopyMorphIcon, useCopied } from "./CopyMorph";
import { LinkSimple } from "./ui/icons";
import { useGame } from "./state";

export function CopyLink({ url, compact = false, size = "md" }: { url: string; compact?: boolean; size?: "sm" | "md" }) {
  const g = useGame();
  const { copied, markCopied } = useCopied();
  const [shown, setShown] = useState<string | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setShown(null);
      markCopied();
      g.toast("Link copied", "good");
    } catch {
      setShown(url);
    }
  };
  return (
    <>
      <Button
        size={size}
        variant="ghost"
        className={`shrink-0 transition-colors ${copied ? "border-teal-ink text-teal-ink" : ""}`}
        onClick={() => void copy()}
        title={copied ? "Copied!" : "Copy link"}
      >
        <CopyMorphIcon copied={copied} Icon={LinkSimple} size={16} />
        <span className={compact ? "max-sm:sr-only" : "max-[359px]:sr-only"}>{copied ? "Copied!" : "Copy link"}</span>
      </Button>
      {shown && (
        <label className="block w-full basis-full text-xs text-ink/70">
          Copy the link from here:
          <input readOnly value={shown} onFocus={(e) => e.currentTarget.select()} className={`${INPUT_CLS} mt-1 w-full font-mono text-base md:text-xs`} />
        </label>
      )}
    </>
  );
}
