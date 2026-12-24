"use client";
/**
 * Instant Collector’s Tabletop tooltip (Delight & Motion System #7a).
 *
 * Renders into a viewport-positioned top-layer portal (`popover="manual"` inside the closest
 * `<dialog>` or `document.body`, with `position: fixed` fallback) so tooltips never clip against
 * `overflow-hidden` cards (Leaderboard), scrollable `<dialog>` Sheets (Profile, Collector, Player),
 * or narrow viewport edges. Automatically flips `top ↔ bottom` / `right ↔ left` and clamps inside
 * the viewport. Only opens on fine-pointer hover or keyboard `:focus-visible`, so touch taps never
 * leave a stuck tooltip behind.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Side = "top" | "right" | "bottom";
type Align = "center" | "start" | "end";

const GAP = 8;
const RIGHT_GAP = 10;
const EDGE = 8;

function hasFineHover(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

function isSmUp(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(min-width: 640px)").matches;
}

function isFocusVisible(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  try {
    return target.matches(":focus-visible");
  } catch {
    return false;
  }
}

export interface TooltipCoords {
  left: number;
  top: number;
  side: "top" | "bottom" | "right" | "left";
}

/** Pure viewport placement with automatic edge flip and horizontal/vertical clamping. */
export function computeTooltipCoords(
  host: { left: number; right: number; top: number; bottom: number; width: number; height: number },
  tip: { width: number; height: number },
  viewport: { width: number; height: number },
  side: Side,
  align: Align,
): TooltipCoords {
  let resolvedSide: TooltipCoords["side"] = side;
  let x = 0;
  let y = 0;

  if (side === "right") {
    const rightX = host.right + RIGHT_GAP;
    const leftX = host.left - RIGHT_GAP - tip.width;
    if (rightX + tip.width > viewport.width - EDGE && leftX >= EDGE) {
      resolvedSide = "left";
      x = leftX;
    } else {
      x = rightX;
    }
    y = host.top + (host.height - tip.height) / 2;
  } else {
    const topY = host.top - GAP - tip.height;
    const bottomY = host.bottom + GAP;
    const fitsTop = topY >= EDGE;
    const fitsBottom = bottomY + tip.height <= viewport.height - EDGE;

    if (side === "top") {
      if (!fitsTop && (fitsBottom || viewport.height - host.bottom > host.top)) {
        resolvedSide = "bottom";
        y = bottomY;
      } else {
        y = topY;
      }
    } else {
      if (!fitsBottom && (fitsTop || host.top > viewport.height - host.bottom)) {
        resolvedSide = "top";
        y = topY;
      } else {
        y = bottomY;
      }
    }

    if (align === "start") {
      x = host.left;
    } else if (align === "end") {
      x = host.right - tip.width;
    } else {
      x = host.left + (host.width - tip.width) / 2;
    }
  }

  const maxLeft = Math.max(EDGE, viewport.width - tip.width - EDGE);
  const maxTop = Math.max(EDGE, viewport.height - tip.height - EDGE);
  return {
    left: Math.round(Math.max(EDGE, Math.min(x, maxLeft))),
    top: Math.round(Math.max(EDGE, Math.min(y, maxTop))),
    side: resolvedSide,
  };
}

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
  side?: Side;
  align?: Align;
  /** Optional alignment override at Tailwind's `sm` breakpoint (`>= 640px`), e.g. for grids that change column counts. */
  smAlign?: Align;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);

  const active = (hovered || focused) && !dismissed && !disabled && Boolean(label);

  // Reset trigger state if disabled or label clears while hovered/focused, since the early return omits handlers.
  useEffect(() => {
    if (disabled || !label) {
      setHovered(false);
      setFocused(false);
      setDismissed(false);
      setCoords(null);
    }
  }, [disabled, label]);

  const syncPortalRoot = useCallback(() => {
    const host = hostRef.current;
    if (!host) return;
    const dialog = host.closest("dialog");
    setPortalRoot(dialog instanceof HTMLElement ? dialog : document.body);
  }, []);

  const dismissTooltip = useCallback(() => {
    setDismissed(true);
    setCoords(null);
  }, []);

  const handleMouseEnter = useCallback(() => {
    if (!hasFineHover() || disabled || !label) return;
    syncPortalRoot();
    setDismissed(false);
    setHovered(true);
  }, [disabled, label, syncPortalRoot]);

  const handleMouseLeave = useCallback(() => {
    setHovered(false);
    if (!focused) {
      setDismissed(false);
      setCoords(null);
    }
  }, [focused]);

  const handleFocusCapture = useCallback(
    (e: FocusEvent<HTMLSpanElement>) => {
      if (!isFocusVisible(e.target) || disabled || !label) return;
      syncPortalRoot();
      setDismissed(false);
      setFocused(true);
    },
    [disabled, label, syncPortalRoot],
  );

  const handleBlurCapture = useCallback(
    (e: FocusEvent<HTMLSpanElement>) => {
      if (!hostRef.current?.contains(e.relatedTarget as Node | null)) {
        setFocused(false);
        if (!hovered) {
          setDismissed(false);
          setCoords(null);
        }
      }
    },
    [hovered],
  );

  // Promote into top layer via popover="manual" (when supported) and measure exact viewport coords.
  useLayoutEffect(() => {
    if (!active) return;
    const host = hostRef.current;
    const tip = tipRef.current;
    if (!host || !tip) return;

    const popoverEl = tip as HTMLSpanElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    };
    if (typeof popoverEl.showPopover === "function") {
      try {
        if (!tip.matches(":popover-open")) popoverEl.showPopover();
      } catch {
        // Ignore if already open or detached.
      }
    }

    const hostRect = host.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const effectiveAlign = smAlign && isSmUp() ? smAlign : align;
    setCoords(
      computeTooltipCoords(
        hostRect,
        { width: tipRect.width, height: tipRect.height },
        { width: window.innerWidth, height: window.innerHeight },
        side,
        effectiveAlign,
      ),
    );

    return () => {
      if (typeof popoverEl.hidePopover === "function") {
        try {
          if (tip.matches(":popover-open")) popoverEl.hidePopover();
        } catch {
          // Ignore if already closed or detached.
        }
      }
    };
  }, [active, label, side, align, smAlign]);

  // Dismiss immediately on any scroll, resize, or Escape so the tooltip never drifts or lingers.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismissTooltip();
    };
    window.addEventListener("scroll", dismissTooltip, { capture: true, passive: true });
    window.addEventListener("resize", dismissTooltip);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", dismissTooltip, true);
      window.removeEventListener("resize", dismissTooltip);
      window.removeEventListener("keydown", onKey);
    };
  }, [active, dismissTooltip]);

  if (disabled || !label) return <>{children}</>;

  const bubble =
    active && portalRoot
      ? createPortal(
          <span
            ref={tipRef}
            aria-hidden="true"
            popover="manual"
            data-side={coords?.side ?? side}
            data-ready={coords ? "true" : "false"}
            className="tt-bubble tt-floating"
            style={
              coords
                ? { left: `${coords.left}px`, top: `${coords.top}px` }
                : { left: "-9999px", top: "-9999px" }
            }
          >
            {label}
          </span>,
          portalRoot,
        )
      : null;

  return (
    <span
      ref={hostRef}
      className={`tt-host relative inline-flex ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onPointerDownCapture={dismissTooltip}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
    >
      {children}
      {bubble}
    </span>
  );
}
