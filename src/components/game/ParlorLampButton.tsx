"use client";
/**
 * The Collector’s Tabletop Parlor Lamp button (Part 4D · Daylight Linen ↔ Night Table).
 * Flips the entire site between Daylight Engraved Cross-Twill (#eae0c7) and Night Table (#14212b),
 * persisted in `localStorage` via `lib/theme.ts`.
 */
import { useAppTheme } from "@/lib/theme";
import { GameIcon } from "./GameIcon";

export function ParlorLampButton({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const { isNight, toggle } = useAppTheme();
  const dim = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  const iconSize = size === "sm" ? 18 : 20;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isNight}
      aria-label={isNight ? "Switch to Daylight tabletop" : "Switch to Night Table"}
      title={isNight ? "Daylight tabletop" : "Night Table"}
      className={`hit-44 hud-circle-btn flex shrink-0 items-center justify-center rounded-full ${dim} ${className}`}
    >
      <GameIcon name={isNight ? "lampLit" : "lamp"} size={iconSize} surface={isNight ? "dark" : "light"} />
    </button>
  );
}
