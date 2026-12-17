"use client";
/** Shared rubber-hose UI primitives for the play prototype — cel borders, hard shadows, wood tiles. */
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
import type { Tier } from "@/lib/economy";
import { CheckCircle, CircleNotch, Info, WarningCircle, X } from "./ui/icons";
import { GameIcon } from "./GameIcon";
import type { GameIconName } from "@/lib/gameIcons";
import { useGame, type Hunger, type Toast } from "./state";
import { TierMark } from "./TierMark";
import type { Busy } from "@/lib/onchain/actionGate";

// ---------------------------------------------------------------------------
// Button — tactile cel button (the shadow "presses" on tap)
//
// Disabled is neutral (paper, faint ink, no shadow), never the variant's color at low opacity:
// a faded candy button read as an error state ("Post on X" before any letters were picked).
// ---------------------------------------------------------------------------

type Variant = "primary" | "gold" | "teal" | "ghost" | "ink" | "danger";
const VAR: Record<Variant, string> = {
  primary: "bg-candy-deep text-paper",
  gold: "bg-gold text-ink",
  teal: "bg-teal text-ink",
  ghost: "bg-card text-ink",
  ink: "bg-ink text-paper",
  danger: "bg-card text-candy-ink",
};

export function Button({
  variant = "primary",
  full,
  size = "md",
  children,
  className = "",
  ...rest
}: {
  variant?: Variant;
  full?: boolean;
  size?: "sm" | "md" | "lg";
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const pad = size === "lg" ? "px-5 py-3.5 text-base" : size === "sm" ? "px-3 py-1.5 text-sm" : "px-4 py-2.5 text-sm";
  const motion = variant === "ink" ? "ink-latch" : "press [--sh:3px] [box-shadow:3px_3px_0_#1b1714]";
  return (
    <button
      className={`relative inline-flex select-none items-center justify-center gap-2 rounded-xl border-[3px] border-ink font-display font-extrabold
        ${motion}
        disabled:cursor-not-allowed disabled:border-ink/25 disabled:bg-paper-dark disabled:text-ink/40 disabled:shadow-none
        ${VAR[variant]} ${pad} ${full ? "w-full" : ""} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Segmented — a two- or three-way switch. One ink thumb slides between the options ("you are
// here" is ink, CLAUDE.md), so the change reads as one thing moving, not two buttons repainting.
// ---------------------------------------------------------------------------

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className = "",
}: {
  value: T;
  options: { value: T; label: ReactNode; disabled?: boolean }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  const at = options.findIndex((o) => o.value === value);
  return (
    <div className={`relative grid grid-flow-col auto-cols-fr rounded-xl border-[3px] border-ink bg-card p-1 text-sm font-medium ${className}`}>
      {at >= 0 && (
        <span
          aria-hidden
          className="seg-thumb absolute inset-y-1 left-1 rounded-lg bg-ink"
          style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${at * 100}%)` }}
        />
      )}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={`relative flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 transition-colors duration-200 disabled:opacity-40 ${
              on ? "text-paper" : "text-ink/70 hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// TweenNumber — rolling odometer digits + brief directional color cue (Delight & Motion System #2)
// ---------------------------------------------------------------------------

export function TweenNumber({ value, format, className = "" }: { value: number; format: (n: number) => string; className?: string }) {
  const text = format(value);
  const prevValRef = useRef(value);
  const prevTextRef = useRef(text);
  const [rollKey, setRollKey] = useState(0);
  const [changedIdx, setChangedIdx] = useState<Set<number>>(new Set());
  const [delta, setDelta] = useState<"up" | "down" | null>(null);

  useEffect(() => {
    const prevVal = prevValRef.current;
    const prevText = prevTextRef.current;
    prevValRef.current = value;
    prevTextRef.current = text;
    if (!Number.isFinite(value) || !Number.isFinite(prevVal) || prevVal === value || prevText === text) return;

    const dir: "up" | "down" = value > prevVal ? "up" : "down";
    setDelta(dir);
    const nextChanged = new Set<number>();
    const offset = text.length - prevText.length;
    for (let i = 0; i < text.length; i++) {
      if (/\d/.test(text[i]) && text[i] !== prevText[i - offset]) nextChanged.add(i);
    }
    if (nextChanged.size > 0) {
      setChangedIdx(nextChanged);
      setRollKey((k) => k + 1);
    }
  }, [value, text]);

  useEffect(() => {
    if (changedIdx.size === 0) return;
    const id = window.setTimeout(() => setChangedIdx(new Set()), 380);
    return () => window.clearTimeout(id);
  }, [changedIdx, rollKey]);

  useEffect(() => {
    if (!delta) return;
    const id = window.setTimeout(() => setDelta(null), 750);
    return () => window.clearTimeout(id);
  }, [delta, rollKey]);

  return (
    <span data-delta={delta ?? undefined} className={`tween inline-flex items-baseline tabular-nums ${className}`}>
      {changedIdx.size === 0 || !delta
        ? text
        : text.split("").map((ch, i) =>
            changedIdx.has(i) ? (
              <span key={`${i}-${rollKey}`} className="odo-slot">
                <span className={delta === "up" ? "odo-in-up" : "odo-in-down"}>{ch}</span>
              </span>
            ) : (
              <span key={i}>{ch}</span>
            ),
          )}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Pills / badges — read-only metadata tags (1.25 px tinted hairline, never 2 px black ink)
// Interactive multi-choice pills use <FilterChip /> in controls.tsx instead.
// ---------------------------------------------------------------------------

export type PillTone = "neutral" | "teal" | "gold" | "candy" | "rare" | "mythic";
const PILL_TONE: Record<PillTone, string> = {
  neutral: "border-ink/25 bg-ink/[0.08] text-ink",
  teal: "border-teal-ink/40 bg-teal/20 text-teal-ink",
  gold: "border-gold-ink/40 bg-gold/30 text-gold-ink",
  candy: "border-candy-ink/35 bg-candy/15 text-candy-ink",
  rare: "border-[#2c5680]/40 bg-[#3b6ea5]/20 text-[#2c5680]",
  mythic: "border-[#5d3a7e]/40 bg-[#7b4ea3]/20 text-[#5d3a7e]",
};

export function Pill({ children, tone, title, className = "" }: { children: ReactNode; tone?: PillTone; title?: string; className?: string }) {
  const toneCls = tone ? PILL_TONE[tone] : "border-ink/25";
  return (
    <span title={title} className={`inline-flex max-w-full shrink-0 items-center gap-1 rounded-full border-[1.25px] px-2 py-0.5 text-xs font-medium ${toneCls} ${className}`}>
      {children}
    </span>
  );
}

export const TIER_STYLE: Record<Tier, { bg: string; label: string }> = {
  Common: { bg: "border-ink/25 bg-ink/[0.08] text-ink", label: "Common" },
  Uncommon: { bg: "border-teal-ink/40 bg-teal/20 text-teal-ink", label: "Uncommon" },
  Rare: { bg: "border-[#2c5680]/40 bg-[#3b6ea5]/20 text-[#2c5680]", label: "Rare" },
  Legendary: { bg: "border-gold-ink/40 bg-gold/30 text-gold-ink", label: "Legendary" },
  Mythic: { bg: "border-[#5d3a7e]/40 bg-[#7b4ea3]/20 text-[#5d3a7e]", label: "Mythic" },
};

/** A word's rarity in a list: the tier's mark (./TierMark: a bead, then three to six corners) and its name. */
export function TierBadge({ tier }: { tier: Tier }) {
  const s = TIER_STYLE[tier];
  return (
    <Pill className={s.bg}>
      <TierMark tier={tier} size={12} /> {s.label}
    </Pill>
  );
}

const HUNGER_STYLE: Record<Hunger, { bg: string; icon: GameIconName; label: string }> = {
  // The player's words for the code's three states (decisions.md #63): awake, sleepy, asleep.
  fed: { bg: "border-teal-ink/40 bg-teal/20 text-teal-ink", icon: "awake", label: "awake" },
  peckish: { bg: "border-gold-ink/40 bg-gold/25 text-gold-ink", icon: "sleepy", label: "sleepy" },
  hungry: { bg: "border-candy-ink/35 bg-candy/15 text-candy-ink", icon: "asleep", label: "asleep" },
};
export function HungerBadge({ state }: { state: Hunger }) {
  const s = HUNGER_STYLE[state];
  return (
    <Pill className={s.bg}>
      <GameIcon name={s.icon} size={14} /> {s.label}
    </Pill>
  );
}

// ---------------------------------------------------------------------------
// Meters / progress
// ---------------------------------------------------------------------------

/** Pity meter: shows the roll odds (params.ts: 40% first try, +15 per miss, 85% cap) for the current streak. */
export function PityMeter({ pity }: { pity: number }) {
  const prob = useGame().rollProb(pity);
  const pct = Math.round(prob * 100);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs font-medium text-ink/70">
        <span>roll odds</span>
        <span className="font-display text-sm text-ink">{pct}%</span>
      </div>
      <div
        role="meter"
        aria-label="Roll odds"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={`${pct}%`}
        className="h-3 overflow-hidden rounded-full border-2 border-ink bg-paper-dark"
      >
        <div className="h-full bg-teal transition-[width]" style={{ width: `${prob * 100}%` }} />
      </div>
      {pity > 0 && <div className="text-xs text-ink/70">pity +{pity} · resets on a hit</div>}
    </div>
  );
}

export function Bar({
  value,
  max,
  className = "bg-gold",
  label = "Progress",
}: {
  value: number;
  max: number;
  className?: string;
  label?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      className="h-2.5 overflow-hidden rounded-full border-2 border-ink bg-paper-dark"
    >
      <div className={`h-full transition-[width] ${className}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Countdown to the next UTC midnight (client-only → no hydration mismatch)
// ---------------------------------------------------------------------------

/**
 * Time until the chain's day rolls over.
 *
 * UTC, not local. Both things this counts down to — the daily letter and the jackpot draw — reset on
 * `uint32(block.timestamp / 1 days)`, which is UTC days since epoch. `setHours(24,0,0,0)` counted to
 * LOCAL midnight, so for every player outside UTC it was wrong by their offset: someone in UTC-5
 * would be told the daily unlocks five hours after it already had, and someone in UTC+9 would be
 * invited to claim one the contract would reject with DailyAlreadyUsed.
 */
/** Milliseconds from `now` until the next UTC midnight. Exported for test. */
export function msUntilUtcMidnight(now: Date): number {
  const mid = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0);
  return mid - now.getTime();
}

/** `12h 34m 05s`. Exported for test. */
export function formatCountdown(ms: number): string {
  const clamped = Math.max(0, ms);
  const h = Math.floor(clamped / 3.6e6);
  const m = Math.floor((clamped % 3.6e6) / 6e4);
  const sec = Math.floor((clamped % 6e4) / 1000);
  return `${h}h ${String(m).padStart(2, "0")}m ${String(sec).padStart(2, "0")}s`;
}

export function Countdown({ className = "" }: { className?: string }) {
  const [left, setLeft] = useState("");
  useEffect(() => {
    const tick = () => {
      setLeft(formatCountdown(msUntilUtcMidnight(new Date())));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return <span className={`tabular-nums ${className}`}>{left || "–"}</span>;
}

// ---------------------------------------------------------------------------
// Layout helpers
// ---------------------------------------------------------------------------

/**
 * A card's flat tint (tailwind.config.ts, `wash`): the hue of what the box is about, thinned into
 * the card's own colour. It takes the place of `bg-card`, never sits beside it (two background
 * colours on one element are settled by the stylesheet's order, not by which is written last).
 * Flat, never a fade: decisions.md #66.
 */
export type Tint = "gold" | "teal" | "candy";
export const TINT: Record<Tint, string> = { gold: "bg-wash-gold", teal: "bg-wash-teal", candy: "bg-wash-candy" };

export function Card({ children, className = "", tint }: { children: ReactNode; className?: string; tint?: Tint }) {
  return <div className={`cel rounded-2xl ${tint ? TINT[tint] : "bg-card"} p-4 ${className}`}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h2 className="font-display text-lg font-extrabold">{children}</h2>
      {action}
    </div>
  );
}

export function EmptyState({
  Icon,
  icon,
  title,
  sub,
}: {
  Icon?: typeof Info;
  icon?: GameIconName;
  title: string;
  sub?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-2xl border-[3px] border-dashed border-ink/30 px-4 py-8 text-center">
      {icon ? <GameIcon name={icon} size={32} /> : Icon ? <Icon size={32} weight="bold" className="text-ink/40" /> : null}
      <div className="font-display font-medium">{title}</div>
      {sub && <div className="max-w-[28ch] text-xs text-ink/70">{sub}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bottom sheet (modal)
// ---------------------------------------------------------------------------

/**
 * Tracks currently open modal <dialog> elements so persistent top-layer UI (Toaster) can be
 * atomically reparented inside the active modal dialog via moveBefore(). Without reparenting,
 * showModal() makes sibling popovers inert even when stacked above the dialog in the top layer,
 * causing toast taps to pass through to ::backdrop and dismiss the sheet (Bugbot on #398).
 */
const modalDialogStack: HTMLDialogElement[] = [];
const modalDialogListeners = new Set<() => void>();

export function pushModalDialog(el: HTMLDialogElement) {
  const idx = modalDialogStack.indexOf(el);
  if (idx !== -1) modalDialogStack.splice(idx, 1);
  modalDialogStack.push(el);
  for (const fn of modalDialogListeners) fn();
}

export function popModalDialog(el: HTMLDialogElement) {
  const idx = modalDialogStack.indexOf(el);
  if (idx === -1) return;
  modalDialogStack.splice(idx, 1);
  for (const fn of modalDialogListeners) fn();
}

function topModalDialog(): HTMLDialogElement | null {
  return modalDialogStack[modalDialogStack.length - 1] ?? null;
}

/**
 * Open a modal `<dialog>` with the focus on the dialog ITSELF, never on its first button.
 *
 * `showModal()` alone focuses the first thing inside that takes focus: a sheet's X, the intro's
 * Skip. A tap on a phone's WebKit (Safari, and the Farcaster and Base apps on an iPhone) gives the
 * button tapped no focus, so the browser counts that move as a keyboard's, and the X opened
 * wearing the red keyboard ring (starl3xx, 2026-11-30: "the X in the top right corner has a red
 * circle outline"). Chromium hid it only because a mouse click had focused the opener first.
 *
 * `autofocus` on the dialog is the standard's way to say "focus me"; an engine from before that
 * rule focuses the first button anyway, so the focus is moved after. The dialog takes focus by
 * `tabIndex={-1}` and draws no ring (globals.css: a dialog is not a control). A keyboard's Tab
 * still reaches the X, ring and all, and closing still returns the focus to the opener: the
 * dialog notes the opener before any of this. jsdom has no `showModal`: there the attribute
 * stands in.
 */
export function showModalDialog(el: HTMLDialogElement) {
  if (el.hasAttribute("open")) return;
  el.setAttribute("autofocus", "");
  if (typeof el.showModal !== "function") {
    el.setAttribute("open", "");
    return;
  }
  el.showModal();
  if (document.activeElement !== el) el.focus({ preventScroll: true });
}

/** True while the sheet host plays a closed sheet's exit (GameApp's SheetHost). */
export const SheetClosing = createContext(false);
/** How long SheetHost keeps a closed sheet mounted for its exit (globals.css, .sheet-dialog). */
export const SHEET_EXIT_MS = 220;

export function Sheet({
  open,
  onClose,
  title,
  children,
  wide = false,
  foot,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  /**
   * A wider dialog on a computer, for a sheet whose point is a picture seen large (a Shop item's
   * view). A phone's bottom sheet is the screen's width either way.
   */
  wide?: boolean;
  /**
   * What stays in view under the body while the body scrolls: the one button that ends a sheet
   * whose list can grow past the screen (the face picker's Done). The title bar's mirror: the
   * sheet's own paper and one rule, never a shadow. A sheet without one is drawn as it always was.
   */
  foot?: ReactNode;
}) {
  const closing = useContext(SheetClosing);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Mobile swipe-down-to-dismiss state (Delight & Motion System #4). Active only on phone widths
  // (< 768px) from the grab handle / header bar so desktop centered dialogs and inner scroll never
  // conflict.
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [swipingOut, setSwipingOut] = useState(false);
  const dragRef = useRef<{ startY: number; startAt: number; pointerId: number } | null>(null);
  const wasClosing = useRef(closing);

  // Reset swipe state when the sheet closes (`!open`) OR when the same SheetHost instance is
  // reopened during its 220ms exit (`closing`: true → false). If a non-swipe close starts while
  // dragging, freeze the current offset in place so it never springs upward mid-exit.
  useEffect(() => {
    if (!open || (wasClosing.current && !closing)) {
      dragRef.current = null;
      setDragging(false);
      setSwipingOut(false);
      setDragY(0);
    } else if (closing && dragRef.current) {
      dragRef.current = null;
      setDragging(false);
      setSwipingOut(true);
    }
    wasClosing.current = closing;
  }, [open, closing]);

  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (closing || swipingOut || typeof window === "undefined" || window.innerWidth >= 768) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    // Never hijack taps on the Close button or other interactive controls inside the title bar.
    if (e.target instanceof Element && e.target.closest("button, a, input, select")) return;
    dragRef.current = { startY: e.clientY, startAt: Date.now(), pointerId: e.pointerId };
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* jsdom or synthetic pointer */
    }
  };

  const onHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId || closing) return;
    const raw = e.clientY - d.startY;
    // Track 1:1 downward; gently rubber-band upward so the sheet feels anchored to the tabletop.
    setDragY(raw < 0 ? raw * 0.2 : raw);
  };

  const endHeaderDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (closing) return;
    const raw = e.clientY - d.startY;
    const elapsed = Math.max(1, Date.now() - d.startAt);
    const velocity = raw / elapsed;
    if (raw > 84 || (raw > 28 && velocity > 0.55)) {
      // Keep the panel at the release offset without springing back up while dialog[data-closing] exits.
      setSwipingOut(true);
      onClose();
    } else {
      setDragY(0);
    }
  };

  // Promote to the browser's top layer via showModal() so focus containment, inert background,
  // Esc/back-gesture dismissal, and focus return work natively (guarded for jsdom). Use a layout
  // effect so cleanup runs before React removes the <dialog> from the DOM, keeping Toaster's
  // atomic moveBefore() reparenting connected (Bugbot on #398).
  useIsoLayoutEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (el.getAttribute("closedby") !== "any") el.setAttribute("closedby", "any");
    if (open) {
      showModalDialog(el);
      pushModalDialog(el);
    } else if (el.hasAttribute("open")) {
      popModalDialog(el);
      if (typeof el.close === "function") el.close();
      else el.removeAttribute("open");
    }
    return () => {
      // Unregister before close/unmount so Toaster moves out of `el` while `el` is still connected.
      popModalDialog(el);
      if (el.hasAttribute("open")) {
        if (typeof el.close === "function") el.close();
        else el.removeAttribute("open");
      }
    };
  }, [open]);

  // Safari fallback for `closedby="any"`: require press AND release outside the dialog's bounds
  // so a text-selection drag that finishes on the backdrop never dismisses the sheet. Ignore
  // taps on reparented top-layer toasts (.toast-host) which render above the dialog bounds.
  useEffect(() => {
    const el = dialogRef.current;
    if (!el || !open || closing) return;
    if (typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype) return;
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest(".toast-host")) return false;
      const r = el.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) onClose();
      pressedOutside = false;
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
    };
  }, [open, closing, onClose]);

  if (!open) return null;
  return (
    // Below md a bottom sheet (the phone idiom); from md a centered dialog, so a sheet never
    // stretches across a desktop window. Native <dialog> handles the top layer, ::backdrop,
    // inert page, focus containment, and focus return; @starting-style drives entry and
    // SheetHost keeps it mounted for SHEET_EXIT_MS with data-closing for exit.
    <dialog
      ref={dialogRef}
      // It takes the first focus itself (showModalDialog), so the X never opens with a ring.
      tabIndex={-1}
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : "Dialog"}
      data-closing={closing ? "" : undefined}
      data-wide={wide ? "true" : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (!closing) onClose();
      }}
      onClose={(e) => {
        // Ignore stale async `close` tasks queued before a synchronous `showModal()` (e.g. React
        // Strict Mode effect double-invoke or rapid reopen during exit).
        if (!e.currentTarget.open && open && !closing) onClose();
      }}
      className="sheet-dialog"
    >
      {/* The bordered, rounded box never scrolls itself: only the body below the title bar does.
          When the box was the scroller, a browser that always shows scrollbars (Brave, or any
          macOS setup with a mouse) drew its track over the right border and the rounded corner. */}
      <div
        className={`sheet-panel relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl border-x-[3px] border-t-[3px] border-ink bg-paper shadow-[0_-6px_0_#1b1714] md:max-h-[85dvh] md:rounded-3xl md:border-[3px] md:shadow-[0_8px_0_#1b1714] ${
          dragging || swipingOut ? "sheet-panel-dragging" : "sheet-panel-spring"
        }`}
        style={dragY !== 0 ? { transform: `translateY(${Math.round(dragY)}px)` } : undefined}
      >
        <div
          onPointerDown={onHeaderPointerDown}
          onPointerMove={onHeaderPointerMove}
          onPointerUp={endHeaderDrag}
          onPointerCancel={endHeaderDrag}
          className="shrink-0 touch-none select-none border-b-2 border-ink/15 bg-paper px-4 pb-3 pt-2 md:touch-auto md:select-auto md:py-3"
        >
          {/* Mobile swipe-down grab handle */}
          <div className="sheet-grab-bar mx-auto mb-2 h-1.5 w-10 rounded-full bg-ink/25 md:hidden" aria-hidden />
          <div className="flex items-center justify-between">
            {title ? (
              <h1 id={titleId} className="font-display text-lg font-extrabold">
                {title}
              </h1>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={onClose}
              className="hit-44 round-btn flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink font-medium"
              aria-label="Close"
            >
              <X weight="bold" size={16} />
            </button>
          </div>
        </div>
        {/* Default flex (0 1 auto), never flex-1: a 0% basis against the box's content-sized height
            collapses to 0 px in WebKit builds that treat it literally (iOS WKWebView, Bugbot on #115).
            Auto basis takes the content height and shrinks only when the box hits its max-height. */}
        <div className={`ink-scroll min-h-0 overflow-y-auto overscroll-contain px-4 pt-4 ${foot ? "pb-6" : "pb-[max(1.5rem,env(safe-area-inset-bottom))] md:pb-6"}`}>{children}</div>
        {/* The foot never scrolls and never shrinks: the body above it is the one part that gives
            way when the box reaches its height. On a phone it keeps clear of the home indicator. */}
        {foot && <div className="shrink-0 border-t-2 border-ink/15 bg-paper px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 md:pb-3.5">{foot}</div>}
      </div>
    </dialog>
  );
}

// ---------------------------------------------------------------------------
// Toaster — reads toasts from game state, auto-dismisses
// ---------------------------------------------------------------------------

const TOAST_TONE = {
  good: { cls: "bg-teal text-ink shadow-[3px_3px_0_#1b1714]", Icon: CheckCircle },
  bad: { cls: "bg-candy-deep text-paper shadow-[3px_3px_0_#1b1714]", Icon: WarningCircle },
  info: { cls: "bg-ink text-paper shadow-[3px_3px_0_rgba(27,23,20,0.28)]", Icon: Info },
};

/** Long enough to read: a short "Cancelled" goes quickly, "ABATE is staked. It’s in the daily
 *  jackpot." stays a little longer. */
export function toastMs(text: string): number {
  return Math.min(6000, Math.max(2800, 1400 + text.length * 45));
}
/** The exit runs this long before the toast is removed (globals.css, [data-toast="exit"]). */
const TOAST_EXIT_MS = 180;

export function Toaster() {
  const { state, dismissToast, busy, dismissBusy } = useGame();
  const homeRef = useRef<HTMLDivElement>(null);
  const [hostEl, setHostEl] = useState<HTMLDivElement | null>(null);

  // Create one persistent popover="manual" host and atomically reparent it into any active modal
  // <dialog> via moveBefore() (with insertBefore + showPopover fallback). Being a descendant of
  // the open modal <dialog> keeps toasts and the BusyPill interactive (not inert) and stops
  // closedby="any" from treating toast taps as backdrop clicks, while preserving running timers.
  useEffect(() => {
    const home = homeRef.current;
    if (!home) return;
    const host = document.createElement("div");
    host.setAttribute("role", "region");
    host.setAttribute("aria-label", "Notifications");
    host.setAttribute("aria-live", "polite");
    host.setAttribute("popover", "manual");
    host.className = "toast-host";

    const syncParent = () => {
      const modal = topModalDialog();
      const target: Element = modal ?? home;
      if (host.parentElement !== target) {
        const moveBefore = (target as Element & { moveBefore?: (node: Node, child: Node | null) => void }).moveBefore;
        if (typeof moveBefore === "function" && host.isConnected && target.isConnected) {
          try {
            moveBefore.call(target, host, null);
          } catch {
            target.insertBefore(host, null);
          }
        } else {
          target.insertBefore(host, null);
        }
      }
      if (typeof host.showPopover === "function") {
        try {
          const isOpen = host.matches(":popover-open");
          if (modal && isOpen) {
            // Re-promote so notifications paint above the newly opened modal <dialog> in the top layer.
            host.hidePopover();
            host.showPopover();
          } else if (!isOpen) {
            host.showPopover();
          }
        } catch {
          // Ignore invalid-state errors if the host detached mid-transition.
        }
      }
    };

    syncParent();
    modalDialogListeners.add(syncParent);
    setHostEl(host);
    return () => {
      modalDialogListeners.delete(syncParent);
      if (typeof host.hidePopover === "function") {
        try {
          if (host.matches(":popover-open")) host.hidePopover();
        } catch {
          // Ignore invalid-state errors on unmount.
        }
      }
      host.remove();
    };
  }, []);

  const [stackHovered, setStackHovered] = useState(false);
  const [stackFocused, setStackFocused] = useState(false);
  const stackCount = state.toasts.length;
  const fanned = stackHovered || stackFocused || stackCount <= 1;
  useEffect(() => {
    if (stackCount <= 1) {
      setStackHovered(false);
      setStackFocused(false);
    }
  }, [stackCount]);

  return (
    <div ref={homeRef} className="contents">
      {hostEl &&
        createPortal(
          <>
            {busy && <BusyPill busy={busy} onDismiss={dismissBusy} />}
            {stackCount > 0 && (
              <div
                data-fanned={fanned ? "true" : "false"}
                onMouseEnter={() => stackCount > 1 && setStackHovered(true)}
                onMouseLeave={() => setStackHovered(false)}
                onFocus={() => stackCount > 1 && setStackFocused(true)}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setStackFocused(false);
                }}
                className="toast-stack pointer-events-auto flex w-fit max-w-full flex-col-reverse items-center"
              >
                {state.toasts.map((t, idx) => (
                  <ToastItem
                    key={t.id}
                    toast={t}
                    onDone={dismissToast}
                    depth={stackCount - 1 - idx}
                    fanned={fanned}
                  />
                ))}
              </div>
            )}
          </>,
          hostEl,
        )}
    </div>
  );
}

const BUSY_PHASE: Record<Busy["phase"], string> = {
  preparing: "Getting it ready…",
  wallet: "Confirm in your wallet",
  working: "Waiting for the chain…",
};

/** A phase stuck this long gets a way out: the gate would otherwise refuse every later tap. */
const BUSY_DISMISS_AFTER_MS = 15_000;

/**
 * The status of the action in flight (lib/onchain/actionGate), from the tap until the last read.
 * It sits above the toasts and stays until the action settles. After a while in any one phase it
 * offers "Hide", for a request that never comes back: a phone wallet left unopened, a hung fetch.
 */
function BusyPill({ busy, onDismiss }: { busy: Busy; onDismiss: () => void }) {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    setStale(false);
    const id = window.setTimeout(() => setStale(true), BUSY_DISMISS_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [busy.phase, busy.label]);
  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-pop pointer-events-auto flex max-w-full items-center gap-2.5 rounded-xl border-[3px] border-ink bg-card px-3 py-2 text-sm shadow-[3px_3px_0_#1b1714]"
    >
      <CircleNotch weight="bold" size={18} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-medium">{busy.label}</span>
        <span className="block text-xs font-medium text-ink/70">{BUSY_PHASE[busy.phase]}</span>
      </span>
      {stale && (
        <button type="button" onClick={onDismiss} className="shrink-0 text-xs font-medium text-ink/70 underline">
          Hide
        </button>
      )}
    </div>
  );
}

/**
 * One toast. It slides in (@starting-style), waits long enough to read (toastMs), and slides out;
 * pointing or focusing on it holds it, a click dismisses it, and a hidden tab doesn't run its
 * clock. Each toast owns its timer, so adding or removing one never resets the others.
 */
function ToastItem({
  toast,
  onDone,
  depth = 0,
  fanned = true,
}: {
  toast: Toast;
  onDone: (id: number) => void;
  /** 0 = newest (frontmost); 1+ = older cards peeking behind when stacked. */
  depth?: number;
  fanned?: boolean;
}) {
  const [exiting, setExiting] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const dragRef = useRef<{ startX: number; pointerId: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  // A toast that arrives while the tab is hidden starts held: a phone player confirming in their
  // wallet app would otherwise come back to a result that ran out while they were away.
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  const held = hovered || focused || hidden || swiping;
  const left = useRef(toast.ms ?? toastMs(toast.text));

  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    if (exiting) {
      const id = window.setTimeout(() => onDone(toast.id), TOAST_EXIT_MS);
      return () => window.clearTimeout(id);
    }
    if (held) return;
    const started = Date.now();
    const id = window.setTimeout(() => setExiting(true), left.current);
    // Banking the elapsed span solely in cleanup guarantees each active window is counted once
    // when paused by hover, focus, or a hidden tab (Bugbot on #128).
    return () => {
      window.clearTimeout(id);
      left.current = Math.max(800, left.current - (Date.now() - started));
    };
  }, [exiting, held, toast.id, onDone]);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (exiting || (e.button !== 0 && e.pointerType === "mouse")) return;
    dragRef.current = { startX: e.clientX, pointerId: e.pointerId, moved: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* jsdom or synthetic pointer */
    }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 6) {
      d.moved = true;
      setSwiping(true);
      setSwipeX(dx);
    }
  };
  const endSwipe = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const moved = d.moved;
    dragRef.current = null;
    setSwiping(false);
    if (moved) suppressClickRef.current = true;
    if (moved && Math.abs(dx) > 64) {
      setSwipeX(dx > 0 ? 180 : -180);
      setExiting(true);
    } else {
      setSwipeX(0);
    }
  };

  const tone = TOAST_TONE[toast.tone];
  const stacked = !fanned && depth > 0;
  const clampedDepth = Math.min(2, depth);
  const stackStyle: React.CSSProperties = {
    zIndex: 20 - depth,
    ...(swipeX !== 0
      ? { transform: `translateX(${Math.round(swipeX)}px)`, transition: swiping ? "none" : undefined }
      : stacked
        ? {
            marginTop: "-34px",
            transform: `scale(${1 - clampedDepth * 0.045})`,
            opacity: Math.max(0.6, 1 - clampedDepth * 0.2),
          }
        : undefined),
  };

  return (
    <button
      type="button"
      data-toast={exiting ? "exit" : "open"}
      onClick={() => {
        if (suppressClickRef.current) {
          suppressClickRef.current = false;
          return;
        }
        setExiting(true);
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endSwipe}
      onPointerCancel={endSwipe}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={stackStyle}
      title="Dismiss"
      className={`toast pointer-events-auto flex max-w-full touch-pan-y items-center gap-2 rounded-xl border-[3px] border-ink px-3 py-2 text-left text-sm font-medium ${tone.cls}`}
    >
      <tone.Icon weight="fill" size={18} className="shrink-0" aria-hidden />
      <span>{toast.text}</span>
    </button>
  );
}
