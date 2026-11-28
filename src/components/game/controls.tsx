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
import type { InputHTMLAttributes } from "react";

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
