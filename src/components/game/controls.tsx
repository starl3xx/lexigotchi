"use client";
/**
 * The game's own tick box, radio button, and switch (decisions.md #66, part 5; the design audit's
 * 6C, starl3xx, 2026-11-28: "also implement 6C"). They were the browser's own, 16 px and tinted
 * teal: the one thing in the game the browser drew, and in the colour that means grow and care.
 * Now they are ink and paper, and ink is "on", as on the game's tabs and filters.
 *
 * Which one:
 * - a SWITCH for one setting that takes effect at once (sound, my picture on my cards, email me);
 * - a TICK box for a list where several may be chosen (what to tell me), or one choice that waits
 *   for a button (also move my $WORD);
 * - a RADIO button for one of a few (how often by email, which wallet to move to).
 * The Segmented control (primitives) stays for views and filters.
 *
 * Each is a real <input> laid over its drawing, invisible, so a click, a tap, the keyboard, a
 * screen reader, and a wrapping <label> all work as they do for the browser's own. The drawing is
 * `.ctl-*` in globals.css. `tests/own-controls.test.tsx` holds that nothing else draws one.
 */
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { CaretDown } from "./ui/icons";

type ControlProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role" | "children">;

/** A tick box: one of a list where several may be chosen. */
export function Tick({ className = "", ...input }: ControlProps) {
  return (
    <span className={`ctl ctl-tick ${className}`}>
      <input {...input} type="checkbox" className="ctl-input" />
      <span className="ctl-mark" aria-hidden>
        <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 7.4l3 3 6-7" />
        </svg>
      </span>
    </span>
  );
}

/** A radio button: one of a few. Give the group's buttons one `name`. */
export function Radio({ className = "", ...input }: ControlProps) {
  return (
    <span className={`ctl ctl-radio ${className}`}>
      <input {...input} type="radio" className="ctl-input" />
      <span className="ctl-mark" aria-hidden />
    </span>
  );
}

/** A switch: one setting that takes effect the moment it is flipped. */
export function Switch({ className = "", ...input }: ControlProps) {
  return (
    <span className={`ctl ctl-switch ${className}`}>
      <input {...input} type="checkbox" role="switch" className="ctl-input" />
      <span className="ctl-mark" aria-hidden />
    </span>
  );
}

/**
 * An interactive filter or choice chip: 2 px ink border at rest, vertical bounce on hover.
 *
 * A disabled chip fades whole, unless it carries a mark that must stay as supplied (a collab set's
 * logo: only ever scaled, never faded; starl3xx, 2026-11-30, "Full-strength logo"). `keepMarks`
 * fades only its text and border, so the mark keeps its full strength. Its count fades with it
 * (`ChipCount` reads the chip's `group/chip`).
 */
export function FilterChip({
  active,
  size = "md",
  keepMarks = false,
  className = "",
  children,
  ...rest
}: {
  active: boolean;
  size?: "sm" | "md";
  keepMarks?: boolean;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const pad = size === "sm" ? "min-h-7 px-2.5 text-xs" : "min-h-8 px-3 text-xs";
  const ariaState = rest.role === "radio" ? { "aria-checked": active } : { "aria-pressed": active };
  const fade = keepMarks ? "group/chip disabled:border-ink/40 disabled:text-ink/40" : "disabled:opacity-40";
  return (
    <button
      type="button"
      {...ariaState}
      className={`chip-bounce inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-2 border-ink font-medium disabled:cursor-not-allowed ${fade} ${pad} ${
        active ? "bg-ink text-paper" : "bg-card text-ink/70 hover:text-ink"
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * A row of filter chips with a small label in front ("Show", "Rarity", "Bounty", "Sets"; starl3xx,
 * 2026-11-30: "Label the pill rows", so the Dictionary's two "All" chips don't read as one control).
 * `name` is the group's name for a screen reader when it should say more than the label.
 *
 * `scroll`: on a phone the chips stay on ONE line that scrolls sideways, as the Market's row does
 * (starl3xx, 2026-11-30: "Scroll sideways"; the Dictionary showed 7 to 8 rows of chips before its
 * first word), and from sm they wrap (from sm to md the game is a centred column, where a line
 * cut at its edge would end in the middle of the screen). The line runs to the screen's right
 * edge (main's 16 px padding), and has room above and below for a chip's hover lift: a box that
 * scrolls sideways clips up and down too. The label stands beside the row's first line.
 */
export function ChipRow({
  label,
  name,
  scroll = false,
  labelClassName = "",
  className = "",
  children,
  ...rest
}: {
  label: string;
  name?: string;
  scroll?: boolean;
  /** e.g. a width, so the chips of several rows start in one column */
  labelClassName?: string;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "role" | "aria-label">) {
  const line = scroll
    ? "-my-2 -mr-4 flex gap-1.5 overflow-x-auto overflow-y-hidden py-2 pr-4 sm:my-0 sm:mr-0 sm:flex-wrap sm:overflow-visible sm:py-0 sm:pr-0"
    : "flex flex-wrap gap-1.5";
  return (
    <div role="group" aria-label={name ?? label} className={`flex items-start gap-2 ${className}`} {...rest}>
      {/* as tall as a chip (min-h-8), so it reads beside the first line however many lines follow */}
      <span aria-hidden className={`shrink-0 text-xs leading-8 text-ink/70 ${labelClassName}`}>
        {label}
      </span>
      <div className={`min-w-0 flex-1 ${line}`}>{children}</div>
    </div>
  );
}

/**
 * How many a filter chip holds, in brackets after its name: "Mythic (46)" (starl3xx, 2026-11-30:
 * "the numbers in the pills should be parenthetical instead of dot(#)", in "a lighter weight of
 * font"). Regular against the chip's medium (the lightest of the three weights the game uses), in
 * the secondary grey, so the name leads. Every chip with a count shows it through this, on Spell,
 * the Dictionary, the Market, and the Collection. Pass the chip's own `active`: the grey is ink's
 * on a paper chip and paper's on the chosen (ink) one, and it fades with a `keepMarks` chip.
 */
export function ChipCount({ n, active }: { n: number; active: boolean }) {
  return (
    <span className={`font-normal ${active ? "text-paper/70" : "text-ink/70 group-disabled/chip:text-ink/40"}`}>({n.toLocaleString("en-US")})</span>
  );
}

/** A styled native select: keeps mobile wheel pickers and browser accessibility with ink-and-paper chrome. */
export function Select({
  className = "",
  wrapperClassName = "",
  children,
  ...rest
}: {
  wrapperClassName?: string;
} & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={`relative inline-flex items-center ${wrapperClassName}`}>
      <select
        className={`min-h-9 cursor-pointer appearance-none rounded-xl border-2 border-ink bg-card pl-3 pr-8 text-base font-medium text-ink disabled:cursor-not-allowed disabled:opacity-40 md:text-xs ${className}`}
        {...rest}
      >
        {children}
      </select>
      <CaretDown weight="bold" size={14} aria-hidden className="pointer-events-none absolute right-2.5 text-ink" />
    </span>
  );
}

/** Shared ink-and-paper styling for text, search, email, and amount inputs (uses the single global :focus-visible ring). */
export const INPUT_CLS =
  "min-h-10 rounded-xl border-2 border-ink bg-card px-3 text-base font-medium text-ink placeholder:text-ink/40 disabled:cursor-not-allowed disabled:bg-paper-dark disabled:text-ink/40 md:text-sm";

/** A text, search, email, or amount input sharing the game's ink border and global focus ring. */
export function TextInput({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${INPUT_CLS} ${className}`} {...rest} />;
}

/**
 * Tactile hold-to-confirm button for irreversible actions (Delight & Motion System #6).
 *
 * - Press and hold for `holdMs` (default 800ms) to fill the cel bar left-to-right and confirm in
 *   one gesture.
 * - Any quick tap, click, keyboard Enter/Space, or assistive-tech activation (VoiceOver, TalkBack,
 *   NVDA) uses a deliberate 2-step arm → confirm flow (auto-resets after 3s), so a single accidental
 *   tap or held key repeat can never fire the destructive action.
 */
export function HoldButton({
  onConfirm,
  holdMs = 800,
  armedLabel = "Tap again to confirm",
  full = false,
  disabled = false,
  className = "",
  children,
}: {
  onConfirm: () => void;
  holdMs?: number;
  armedLabel?: string;
  full?: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [holding, setHolding] = useState(false);
  const [armed, setArmed] = useState(false);
  const holdTimer = useRef<number | undefined>(undefined);
  const armTimer = useRef<number | undefined>(undefined);
  const holdCompleted = useRef(false);
  const suppressClickUntil = useRef(0);
  const releaseCleanup = useRef<(() => void) | null>(null);

  const clearReleaseWatch = () => {
    releaseCleanup.current?.();
    releaseCleanup.current = null;
  };

  useEffect(
    () => () => {
      window.clearTimeout(holdTimer.current);
      window.clearTimeout(armTimer.current);
      releaseCleanup.current?.();
      releaseCleanup.current = null;
    },
    [],
  );

  const fire = (fromHold: boolean) => {
    window.clearTimeout(holdTimer.current);
    window.clearTimeout(armTimer.current);
    setHolding(false);
    setArmed(false);
    if (fromHold) {
      // The pointer is still down; suppress the trailing click whenever the user eventually
      // releases on this button (even >400ms later), while clearing if they release outside
      // or a wallet modal steals focus.
      holdCompleted.current = true;
      clearReleaseWatch();
      const onOutsideRelease = () => {
        holdCompleted.current = false;
        clearReleaseWatch();
      };
      window.addEventListener("pointerup", onOutsideRelease);
      window.addEventListener("pointercancel", onOutsideRelease);
      window.addEventListener("blur", onOutsideRelease);
      releaseCleanup.current = () => {
        window.removeEventListener("pointerup", onOutsideRelease);
        window.removeEventListener("pointercancel", onOutsideRelease);
        window.removeEventListener("blur", onOutsideRelease);
      };
    }
    onConfirm();
  };

  const cancelHold = () => {
    window.clearTimeout(holdTimer.current);
    setHolding(false);
  };

  const startHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || (e.button !== 0 && e.pointerType === "mouse")) return;
    holdCompleted.current = false;
    suppressClickUntil.current = 0;
    clearReleaseWatch();
    setHolding(true);
    holdTimer.current = window.setTimeout(() => fire(true), holdMs);
  };

  const onPointerUp = () => {
    cancelHold();
    if (holdCompleted.current) {
      holdCompleted.current = false;
      clearReleaseWatch();
      suppressClickUntil.current = Date.now() + 400;
    }
  };

  const onPointerCancel = () => {
    cancelHold();
    holdCompleted.current = false;
    clearReleaseWatch();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    // Prevent a held Enter/Space key from auto-repeating into a second synthetic click.
    if (e.repeat) {
      e.preventDefault();
      return;
    }
    holdCompleted.current = false;
    suppressClickUntil.current = 0;
    clearReleaseWatch();
  };

  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    // Suppress the trailing click emitted after a completed pointer hold so we never re-arm or fire twice.
    if (holdCompleted.current || Date.now() < suppressClickUntil.current) {
      holdCompleted.current = false;
      suppressClickUntil.current = 0;
      clearReleaseWatch();
      e.preventDefault();
      return;
    }
    if (armed) {
      fire(false);
    } else {
      setArmed(true);
      window.clearTimeout(armTimer.current);
      armTimer.current = window.setTimeout(() => setArmed(false), 3000);
    }
  };

  const label = armed ? armedLabel : children;

  return (
    <button
      type="button"
      disabled={disabled}
      data-holding={holding ? "true" : "false"}
      data-armed={armed ? "true" : "false"}
      onPointerDown={startHold}
      onPointerUp={onPointerUp}
      onPointerLeave={cancelHold}
      onPointerCancel={onPointerCancel}
      onKeyDown={onKeyDown}
      onClick={onClick}
      className={`hold-btn press relative inline-flex select-none items-center justify-center overflow-hidden rounded-xl border-[3px] border-ink bg-card px-4 py-2.5 font-display text-sm font-extrabold text-candy-ink [--sh:3px] [box-shadow:3px_3px_0_#1b1714] disabled:cursor-not-allowed disabled:border-ink/25 disabled:bg-paper-dark disabled:text-ink/40 disabled:shadow-none ${
        full ? "w-full" : ""
      } ${className}`}
    >
      <span className="relative z-[1]">{label}</span>
      {/* Clipped fill overlay: sweeps cream-on-candy across the button at the exact leading edge
          of the progress wave so contrast stays 100% crisp on both Daylight and Night Table. */}
      <span
        aria-hidden="true"
        className="hold-fill-overlay"
        style={{ transitionDuration: holding ? `${holdMs}ms` : "180ms" }}
      >
        {label}
      </span>
    </button>
  );
}
