/**
 * Zero-JS Server Component version of the static Lexigotchi lockup for non-animated surfaces
 * (`/privacy`, `/terms`) so static pages never ship client-side lockup/cardArt JS bundles.
 * Uses `currentColor` for the wordmark so it adapts to Daylight & Night Table via `text-ink`.
 */
import { lockup } from "@/lib/cardArt/logo";

export function StaticLockup({
  height,
  prefix = "lks-",
  className = "",
}: {
  height: number;
  prefix?: string;
  className?: string;
}) {
  const art = lockup({ tone: "current", alive: false, prefix });
  return (
    <svg
      className={className ? `lk text-ink ${className}` : "lk text-ink"}
      viewBox={`0 0 ${art.width} ${art.height}`}
      width={Math.round((height * art.width) / art.height)}
      height={height}
      role="img"
      aria-label="Lexigotchi"
      dangerouslySetInnerHTML={{ __html: art.markup }}
    />
  );
}
