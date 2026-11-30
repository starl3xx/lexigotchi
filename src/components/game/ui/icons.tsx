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
  Fire,
  SkipForward,
  ArrowsLeftRight,
  Eye,
  // No Star and no Crown: the game draws its own (EngravedMark; decisions.md #66, part 2).
  // No game-object icons here: GameIcon draws all 19 bespoke objects (Parts 5 & 6).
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
  Check,
  Plus,
  Lock,
  Question,
  SealCheck,
  ArrowRight,
  Bell,
  BellSlash,
  SpeakerHigh,
  SpeakerSlash,
  EnvelopeSimple,
  TelegramLogo,
  CheckCircle,
  Copy,
  BookBookmark,
  WarningCircle,
  Info,
} from "@phosphor-icons/react";
