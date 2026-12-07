"use client";
/**
 * The icon set the game draws from — Phosphor Icons (the same set the griddle app uses),
 * re-exported here so components import from one place and styling stays consistent.
 * Default weight/size is set once via <IconContext.Provider> in GameApp.
 */
export {
  IconContext,
  FilmStrip,
  DotsThree,
  SkipForward,
  ArrowsLeftRight,
  Eye,
  // No Star and no Crown: the game draws its own (EngravedMark; decisions.md #66, part 2).
  // No game-object icons here: GameIcon draws every game object (Parts 5 & 6), the wishlist's
  // heart and the burn's flame too (the icon review, 2026-12-04).
  MagnifyingGlass,
  ShareNetwork,
  XLogo,
  DownloadSimple,
  LinkSimple,
  X,
  Wallet,
  CircleNotch,
  Warning,
  CaretDown,
  CaretRight,
  CaretLeft,
  CaretDoubleLeft,
  CaretDoubleRight,
  Check,
  Plus,
  Lock,
  Question,
  SealCheck,
  ArrowRight,
  ArrowClockwise,
  Bell,
  BellSlash,
  SpeakerHigh,
  SpeakerSlash,
  EnvelopeSimple,
  TelegramLogo,
  CheckCircle,
  Copy,
  WarningCircle,
  Info,
  SlidersHorizontal,
  SquaresFour,
  Rows,
} from "@phosphor-icons/react";

/**
 * Farcaster's arch, beside "Cast" as Phosphor's XLogo stands beside "Post on X" (starl3xx,
 * 2026-11-30: "'Cast' should use the Farcaster arch instead of the share icon"). Phosphor has no
 * Farcaster logo, so this is the game's own white arch (`public/fc-arch-icon.png`, as the connect
 * panel shows it) used as a MASK: it draws in the text's colour (`currentColor`), one ink like
 * every icon here. Until the picture loads the mask hides it, so it never shows as a square.
 * Its box is the icons' size (`size`, 18 as the IconContext sets), the arch a little inside it.
 */
export function FarcasterArch({ size = 18, className = "" }: { size?: number; className?: string }) {
  const mask = "url(/fc-arch-icon.png) center / 80% auto no-repeat";
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 ${className}`}
      style={{ width: size, height: size, backgroundColor: "currentColor", WebkitMask: mask, mask }}
    />
  );
}
