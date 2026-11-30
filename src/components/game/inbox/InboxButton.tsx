"use client";
/**
 * The mailbox's button in the top bar (decisions.md #77: M-B, B-A, C-A). Our own mailbox, its flag
 * up while something new waits, and the count of what is new in ink with a paper figure (ink is
 * "on" in this game; candy stays for spending). No count while it isn't known, never a 0.
 *
 * When something arrives while the page is open, the button has one moment: the flag goes up, or,
 * already up, waves once (globals.css, `.ib-arrive`). Never on the page's first count, and never a
 * loop.
 */
import { forwardRef, useEffect, useRef, useState } from "react";
import { MailboxGlyph } from "./MailboxGlyph";
import { countLabel } from "./inbox";

export const InboxButton = forwardRef<
  HTMLButtonElement,
  { count: number | null; open: boolean; onClick: () => void; onPointerDown?: () => void }
>(function InboxButton({ count, open, onClick, onPointerDown }, ref) {
  const arriving = useArrival(count);
  const n = count ?? 0;
  return (
    <button
      ref={ref}
      type="button"
      onPointerDown={onPointerDown}
      onClick={onClick}
      title="Your mail"
      aria-label={n > 0 ? `Your mail: ${n} new` : "Your mail"}
      aria-haspopup="dialog"
      aria-expanded={open}
      className={`hit-44 round-btn relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card ${arriving ? "ib-arrive" : ""}`}
    >
      <MailboxGlyph size={22} up={n > 0} />
      {n > 0 && (
        <span
          aria-hidden
          className="fig pointer-events-none absolute -right-1.5 -top-1.5 flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-ink px-[5px] text-[11px] leading-none text-paper shadow-[0_0_0_2px_#efe3c6]"
        >
          {countLabel(n)}
        </span>
      )}
    </button>
  );
});

/** True for a moment when the count grows from a number it already had (not from "unknown"). */
function useArrival(count: number | null): boolean {
  const last = useRef<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const before = last.current;
    last.current = count;
    if (before == null || count == null || count <= before) return;
    setOn(true);
    // the timer outlives a later count (it is cleared only when it restarts or the button goes)
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOn(false), 700);
  }, [count]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return on;
}
