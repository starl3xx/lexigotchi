"use client";
/**
 * The mailbox on a computer (decisions.md #77, P-A): a panel that drops from the bar at the right,
 * over the page, so the player never loses their place. A phone gets the game's own sheet instead
 * (sheets/InboxSheet). Escape, a click outside it, a new page, or a sheet opening closes it.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { useGame } from "../state";
import { X } from "../ui/icons";
import { InboxList } from "./InboxList";
import type { Inbox } from "./useInbox";

const MD = "(min-width: 768px)";

/** Is the window as wide as Tailwind's `md`, where the game is a desktop page (GameApp)? */
export function useMdUp(): boolean {
  return useSyncExternalStore(
    (fn) => {
      const mq = window.matchMedia(MD);
      mq.addEventListener("change", fn);
      return () => mq.removeEventListener("change", fn);
    },
    () => window.matchMedia(MD).matches,
    () => false,
  );
}

export function InboxPanel({ inbox, button, onClose }: { inbox: Inbox; button: RefObject<HTMLButtonElement | null>; onClose: (returnFocus: boolean) => void }) {
  const { state } = useGame();
  const panel = useRef<HTMLDivElement>(null);
  const { markSeen } = inbox;
  // The notes that were new when it opened, and any that arrive while it is open, stay marked while
  // it is open (seeing them marks them seen at once; Bugbot on #373). Before markSeen's effect.
  const [fresh, setFresh] = useState<ReadonlySet<number>>(() => inbox.unread);
  const { unread } = inbox;
  useEffect(() => {
    if ([...unread].some((id) => !fresh.has(id))) setFresh(new Set([...fresh, ...unread]));
  }, [unread, fresh]);

  // What the player can see is seen: on opening, and as anything arrives while it is open.
  useEffect(() => markSeen(), [markSeen]);

  // Focus moves into the panel, so the keyboard reaches its buttons; Escape returns it to the button.
  useEffect(() => panel.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose(true);
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) onClose(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [onClose, button]);

  // Another page, or a sheet opening (an action from the list opens one), closes it.
  const first = useRef({ view: state.view, sheet: state.sheet });
  useEffect(() => {
    if (state.view !== first.current.view || state.sheet !== first.current.sheet) onClose(false);
  }, [state.view, state.sheet, onClose]);

  return (
    <div
      ref={panel}
      tabIndex={-1}
      role="dialog"
      aria-label="Your mail"
      className="ib-panel absolute right-4 top-[calc(100%+8px)] z-30 w-[400px] max-w-[calc(100vw-2rem)] rounded-2xl border-[3px] border-ink bg-paper shadow-[5px_5px_0_#1b1714] outline-none md:right-8"
    >
      <div className="flex items-center justify-between border-b-2 border-ink/15 px-4 py-3">
        <h2 className="font-display text-lg font-extrabold">Your mail</h2>
        <button onClick={() => onClose(true)} className="hit-44 round-btn flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink" aria-label="Close">
          <X weight="bold" size={16} />
        </button>
      </div>
      <div className="ink-scroll max-h-[70vh] overflow-y-auto overscroll-contain px-4 pb-5 pt-3">
        <InboxList inbox={inbox} fresh={fresh} onDone={() => onClose(false)} />
      </div>
    </div>
  );
}
