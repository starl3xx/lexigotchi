"use client";
/**
 * The mailbox on a computer (decisions.md #77, P-A): a panel that drops from the bar at the right,
 * over the page, so the player never loses their place. A phone gets the game's own sheet instead
 * (sheets/InboxSheet). Escape, a click outside it, a new page, or a sheet opening closes it.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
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
  const panel = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const escapePressed = useRef(false);
  const closing = useRef(false);
  const [top, setTop] = useState(68);
  const { markSeen } = inbox;
  // The notes that were new when it opened, and any that arrive while it is open, stay marked while
  // it is open (seeing them marks them seen at once; Bugbot on #373). Before markSeen's effect.
  const [fresh, setFresh] = useState<ReadonlySet<number>>(() => inbox.unread);
  const [freshMilestones, setFreshMilestones] = useState<ReadonlySet<number>>(() => inbox.unreadMilestones);
  const { unread, unreadMilestones } = inbox;
  useEffect(() => {
    if ([...unread].some((id) => !fresh.has(id))) setFresh(new Set([...fresh, ...unread]));
  }, [unread, fresh]);
  useEffect(() => {
    if ([...unreadMilestones].some((w) => !freshMilestones.has(w))) {
      setFreshMilestones(new Set([...freshMilestones, ...unreadMilestones]));
    }
  }, [unreadMilestones, freshMilestones]);

  // What the player can see is seen: on opening, and as anything arrives while it is open.
  useEffect(() => markSeen(), [markSeen]);

  // Top-layer popovers position against the viewport, so anchor directly under the top bar.
  useLayoutEffect(() => {
    const syncTop = () => {
      const header = button.current?.closest("header");
      if (header) setTop(Math.round(header.getBoundingClientRect().bottom + 8));
    };
    syncTop();
    window.addEventListener("resize", syncTop);
    return () => window.removeEventListener("resize", syncTop);
  }, [button]);

  // Open as a native top-layer auto popover for built-in light-dismiss and Escape handling
  // (guarded for jsdom and older browsers lacking the Popover API).
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    if (typeof el.showPopover === "function") {
      try {
        if (!el.matches(":popover-open")) el.showPopover();
      } catch {
        // Ignore invalid-state errors if already open or detached.
      }
    } else {
      el.setAttribute("open", "");
    }
    el.focus();
    return () => {
      closing.current = true;
      if (typeof el.hidePopover === "function") {
        try {
          if (el.matches(":popover-open")) el.hidePopover();
        } catch {
          // Ignore invalid-state errors on unmount.
        }
      } else {
        el.removeAttribute("open");
      }
    };
  }, []);

  // Track Escape so native popover dismissal knows to return focus to the mailbox button; on
  // browsers without Popover API, keep the manual Escape + click-outside listeners as fallback.
  useEffect(() => {
    const hasPopover = typeof HTMLElement !== "undefined" && Object.hasOwn(HTMLElement.prototype, "popover");
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      escapePressed.current = true;
      if (!hasPopover) onClose(true);
    };
    window.addEventListener("keydown", onKey, true);
    if (hasPopover) return () => window.removeEventListener("keydown", onKey, true);
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) onClose(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [onClose, button]);

  // Another page, or a sheet opening (an action from the list opens one), closes it.
  const first = useRef({ view: state.view, sheet: state.sheet });
  useEffect(() => {
    if (state.view !== first.current.view || state.sheet !== first.current.sheet) onClose(false);
  }, [state.view, state.sheet, onClose]);

  return (
    <dialog
      ref={panel}
      tabIndex={-1}
      popover="auto"
      aria-labelledby={titleId}
      style={{ top }}
      onToggle={(e) => {
        if (e.newState === "closed" && !closing.current) {
          const byEsc = escapePressed.current;
          escapePressed.current = false;
          onClose(byEsc);
        }
      }}
      className="inbox-popover w-[400px] max-w-[calc(100vw-2rem)] rounded-2xl border-[3px] border-ink bg-paper shadow-[5px_5px_0_#1b1714] outline-none"
    >
      <div className="flex items-center justify-between border-b-2 border-ink/15 px-4 py-3">
        <h2 id={titleId} className="font-display text-lg font-extrabold">
          Your mail
        </h2>
        <button type="button" onClick={() => onClose(true)} className="hit-44 round-btn flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink" aria-label="Close">
          <X weight="bold" size={16} />
        </button>
      </div>
      <div
        className="ink-scroll overflow-y-auto overscroll-contain px-4 pb-5 pt-3"
        style={{ maxHeight: `max(120px, min(70dvh, calc(100dvh - ${top + 76}px)))` }}
      >
        <InboxList inbox={inbox} fresh={fresh} freshMilestones={freshMilestones} onDone={() => onClose(false)} />
      </div>
    </dialog>
  );
}
