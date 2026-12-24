"use client";
/**
 * Instant Collector’s Tabletop tooltip (Delight & Motion System #7a).
 *
 * Replaces sluggish ~800ms OS-grey browser `title` popups on icon docks and collapsed rail buttons
 * with crisp ink-and-paper tooltips (Daylight & Night Table aware via `--active-bg` / `--active-fg`).
 * Only opens on fine-pointer hover or keyboard `:focus-visible`, so touch taps never leave a stuck
 * tooltip behind.
 */
import type { ReactNode } from "react";

export function Tooltip({
  label,
  side = "top",
  align = "center",
  smAlign,
  disabled = false,
  className = "",
  children,
}: {
  label: string;
  side?: "top" | "right" | "bottom";
  align?: "center" | "start" | "end";
  /** Optional alignment override at Tailwind's `sm` breakpoint (`>= 640px`), e.g. for grids that change column counts. */
  smAlign?: "center" | "start" | "end";
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  if (disabled || !label) return <>{children}</>;
  return (
    <span className={`tt-host relative inline-flex ${className}`}>
      {children}
      {/* Purely visual caption for icon controls that already carry their own aria-label. */}
      <span
        aria-hidden="true"
        data-side={side}
        data-align={align}
        data-align-sm={smAlign}
        className="tt-bubble"
      >
        {label}
      </span>
    </span>
  );
}
