"use client";
/**
 * The Collector’s Tabletop Parlor Lamp button (Part 4D · Daylight Linen ↔ Night Table).
 * Flips the entire site between Daylight Engraved Cross-Twill (#eae0c7) and Night Table (#14212b),
 * persisted in `localStorage` via `lib/theme.ts`.
 */
import { useAppTheme } from "@/lib/theme";
import { MomentIcon } from "./MomentIcon";

export function ParlorLampButton({
  size = "md",
  className = "",
  suppressTitle = false,
}: {
  size?: "sm" | "md";
  className?: string;
  /** Suppress native browser `title` when wrapped in our instant tabletop `<Tooltip />`. */
  suppressTitle?: boolean;
}) {
  const { isNight, toggle } = useAppTheme();
  const dim = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  const iconSize = size === "sm" ? 18 : 20;
  const label = isNight ? "Lights on" : "Lights off";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isNight}
      aria-label={label}
      title={suppressTitle ? undefined : label}
      className={`hit-44 hud-circle-btn flex shrink-0 items-center justify-center rounded-full ${dim} ${className}`}
    >
      {/* A1: the icon is the state, so it plays on every change of light, both ways. */}
      <MomentIcon
        name={isNight ? "lampLit" : "lamp"}
        size={iconSize}
        surface={isNight ? "dark" : "light"}
        place="button"
        playOn={isNight ? "on" : "off"}
      />
    </button>
  );
}
