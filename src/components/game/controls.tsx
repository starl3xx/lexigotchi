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
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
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

/** An interactive filter or choice chip: 2 px ink border at rest, vertical bounce on hover. */
export function FilterChip({
  active,
  size = "md",
  className = "",
  children,
  ...rest
}: {
  active: boolean;
  size?: "sm" | "md";
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const pad = size === "sm" ? "min-h-7 px-2.5 text-xs" : "min-h-8 px-3 text-xs";
  const ariaState = rest.role === "radio" ? { "aria-checked": active } : { "aria-pressed": active };
  return (
    <button
      type="button"
      {...ariaState}
      className={`chip-bounce inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-2 border-ink font-medium disabled:cursor-not-allowed disabled:opacity-40 ${pad} ${
        active ? "bg-ink text-paper" : "bg-card text-ink/70 hover:text-ink"
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * How many a filter chip holds, in brackets after its name: "Mythic (46)" (starl3xx, 2026-11-30:
 * "the numbers in the pills should be parenthetical instead of dot(#)", in "a lighter weight of
 * font"). Regular against the chip's medium (the lightest of the three weights the game uses), in
 * the secondary grey, so the name leads. Every chip with a count shows it through this, on Spell,
 * the Dictionary, the Market, and the Collection. Pass the chip's own `active`: the grey is ink's
 * on a paper chip and paper's on the chosen (ink) one.
 */
export function ChipCount({ n, active }: { n: number; active: boolean }) {
  return <span className={`font-normal ${active ? "text-paper/70" : "text-ink/70"}`}>({n.toLocaleString("en-US")})</span>;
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
        className={`min-h-9 cursor-pointer appearance-none rounded-xl border-2 border-ink bg-card pl-3 pr-8 text-xs font-medium text-ink disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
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
  "min-h-10 rounded-xl border-2 border-ink bg-card px-3 text-sm font-medium text-ink placeholder:text-ink/40 disabled:cursor-not-allowed disabled:bg-paper-dark disabled:text-ink/40";

/** A text, search, email, or amount input sharing the game's ink border and global focus ring. */
export function TextInput({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${INPUT_CLS} ${className}`} {...rest} />;
}
