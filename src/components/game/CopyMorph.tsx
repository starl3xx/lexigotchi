"use client";
/**
 * Morphing copy-to-check micro-interaction (Delight & Motion System #3).
 *
 * Cross-scales any idle Phosphor icon (`Copy`, `LinkSimple`, etc.) into a crisp teal `Check` right
 * under the player's cursor/finger for `durationMs` so clipboard feedback is immediate without
 * making eyes hunt for a distant toast.
 */
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { Check } from "./ui/icons";

export function useCopied(durationMs = 1600): { copied: boolean; markCopied: () => void } {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const markCopied = useCallback(() => {
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), durationMs);
  }, [durationMs]);

  return { copied, markCopied };
}

export function CopyMorphIcon({
  copied,
  Icon,
  size = 16,
}: {
  copied: boolean;
  Icon: ComponentType<{ size?: number; weight?: "bold" | "regular" | "fill"; className?: string; "aria-hidden"?: boolean }>;
  size?: number;
}) {
  return (
    <span
      aria-hidden
      data-copied={copied ? "true" : "false"}
      className="copy-morph-ic relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <span className="copy-morph-idle absolute inset-0 inline-flex items-center justify-center">
        <Icon size={size} weight="bold" aria-hidden />
      </span>
      <span className="copy-morph-done absolute inset-0 inline-flex items-center justify-center text-teal-ink">
        <Check size={size} weight="bold" aria-hidden />
      </span>
    </span>
  );
}
