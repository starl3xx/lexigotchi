/**
 * Let’s Have A Word!’s mark.
 *
 * - `variant="tile"` (default): Lexigotchi's crisp cel-bordered blue W tile icon for headers,
 *   sidebar (`SideRail`), mobile `More` (`QuickGrid`), and inline sibling mentions (`WordScreen`).
 *   Draws pure vector shapes with no SVG IDs or `<text>`, so multiple instances never collide and
 *   both Daylight and Night Table outlines adapt cleanly via `--gi-outline`.
 * - `variant="logo"`: Let’s Have A Word!’s official icon (`public/lhaw-icon.png`), used on the
 *   LHAW page title (`LhawScreen`) and large framed showcase plaques (`LandingPage`, `CollabPage`).
 */
export function LhawMark({
  size = 20,
  variant = "tile",
  className = "",
  rounded = true,
}: {
  size?: number;
  variant?: "tile" | "logo";
  /** Accepted so LhawMark fits Phosphor Icon slots (`SideRail`, `QuickGrid`) without wrappers. */
  weight?: string;
  className?: string;
  /** Rounded corners when standing alone (`variant="logo"` only); false inside a framed container. */
  rounded?: boolean;
}) {
  if (variant === "logo") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- local 192px PNG mark, sized inline
      <img
        src="/lhaw-icon.png"
        alt=""
        aria-hidden
        width={size}
        height={size}
        style={rounded ? { width: size, height: size } : undefined}
        className={`shrink-0 object-cover ${rounded ? "rounded-[8px]" : ""} ${className}`}
        draggable={false}
      />
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      data-lhaw-tile
      style={{ flex: "none" }}
      className={className}
    >
      {/* Rich blue tile body with cel-ink border */}
      <rect
        x="1.5"
        y="1.5"
        width="21"
        height="21"
        rx="5.2"
        fill="#2e83f7"
        stroke="var(--gi-outline, #1b1714)"
        strokeWidth="2.1"
      />
      {/* Lower bevel depth */}
      <path d="M3 16.4c0 2.5 1.3 4.1 3.7 4.1h10.6c2.4 0 3.7-1.6 3.7-4.1V17.4c0 2-1.4 3.6-3.6 3.6H6.6C4.4 21 3 19.4 3 17.4z" fill="#1a63d6" />
      {/* Subtle glossy top rim highlight */}
      <path d="M5.4 3.7h13.2c.9 0 1.6.4 2 1.1H3.4c.4-.7 1.1-1.1 2-1.1z" fill="#ffffff" fillOpacity="0.34" />
      {/* Bold geometric W */}
      <path
        d="M5.7 7.6 8.2 16.4h2.1l1.7-5.6 1.7 5.6h2.1l2.5-8.8h-2.3l-1.3 5.4-1.6-5.4h-2.2l-1.6 5.4L8 7.6H5.7z"
        fill="#ffffff"
      />
    </svg>
  );
}
