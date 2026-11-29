/**
 * Let’s Have A Word!’s official icon (`public/lhaw-icon.png`, from letshaveaword.fun/LHAW-icon-192.png).
 * Used everywhere the game or site points to its sibling in the $WORD universe (landing page,
 * collab pitch, `/play` sidebar, mobile More grid, and `$WORD` screen).
 */
export function LhawMark({
  size = 20,
  className = "",
  rounded = true,
}: {
  size?: number;
  /** Accepted so LhawMark fits Phosphor Icon slots (`SideRail`, `QuickGrid`) without wrappers. */
  weight?: string;
  className?: string;
  /** Rounded corners when standing alone (sidebar, buttons); false inside a framed container. */
  rounded?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- local 192px PNG mark, sized inline
    <img
      src="/lhaw-icon.png"
      alt=""
      aria-hidden
      width={size}
      height={size}
      style={rounded ? { width: size, height: size } : undefined}
      className={`shrink-0 object-cover ${rounded ? "rounded-[5px]" : ""} ${className}`}
      draggable={false}
    />
  );
}
