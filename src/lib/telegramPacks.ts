/**
 * The game's two Telegram packs, as a plan: what is in each, Telegram's rules for the files, and the
 * timing that makes a moving sticker loop. `scripts/telegram-stickers.tsx` draws and uploads from
 * it (`npm run telegram:stickers`); `tests/telegram-packs.test.ts` holds it to Telegram's rules.
 *
 * - **The emoji pack** (custom emoji): logo A, the round seal B, then every letter tile, plain (no
 *   rarity, no gilding), in both cases. Still pictures, 100 × 100.
 * - **The sticker pack**: a handful of moving words (the rig's own loops, as WEBM video) and the two
 *   logos (still).
 *
 * Not part of the game: only the script and its test read it.
 *
 * **A sticker's word is never a dictionary word unless the owner names it** (`OWNER_WORDS`): the
 * dictionary holds words that are held back for themed sets, and which ones is private (decisions.md
 * #97).
 */
import type { TilePose, TileState } from "@/components/game/TileCharacter";

/** Telegram's rules for the files (core.telegram.org/stickers; Bot API createNewStickerSet). */
export const TELEGRAM = {
  /** A sticker: one side exactly this, the other no more. */
  stickerSide: 512,
  /** A custom emoji: exactly this square. */
  emojiSide: 100,
  /** A video sticker or emoji: no longer than 3 seconds, no more than 30 frames a second, no sound. */
  maxVideoMs: 3000,
  maxFps: 30,
  /** "256 KB": read as 256,000 bytes, the stricter of the two ways to read it. */
  maxVideoBytes: 256_000,
  /** A still sticker or emoji (PNG). */
  maxStillBytes: 512 * 1024,
  /** createNewStickerSet takes 1 to 50 to begin with; addStickerToSet adds the rest. */
  firstCall: 50,
  maxEmoji: 200,
  maxStickers: 120,
  /** Emoji a sticker stands for: 1 to 20. */
  maxEmojiPerSticker: 20,
  /** A set's short name: letters, digits, and single underscores, begins with a letter, ends in `_by_<bot>`, 64 at most. */
  maxNameLength: 64,
  maxTitleLength: 64,
} as const;

/** The frames of a moving sticker: 30 a second for just under three seconds (a clip of exactly 3.000 s can read as longer). */
export const CLIP = { fps: 30, frames: 88 } as const;
export const CLIP_MS = (CLIP.frames / CLIP.fps) * 1000;

/**
 * How fast to run one of the rig's loops so it ends the clip where it began: a whole number of its
 * cycles (at least one) in `clipMs`. A loop whose cycle doesn't divide the clip is sped up or slowed
 * a little; Telegram plays the clip round and round, so a loop that ended part way would jump.
 */
export function loopRate(periodMs: number, clipMs: number = CLIP_MS): number {
  const cycles = Math.max(1, Math.round(clipMs / periodMs));
  return (cycles * periodMs) / clipMs;
}

/**
 * The raised letter's rays (`tcRay`, a full turn in 18 s) are a glory of twelve wedges with the
 * rays between them the same in each (TileCharacter, `GLORY`: a wedge at every tenth of 120 rays),
 * so the picture repeats every twelfth of a turn, and a clip may end there.
 */
export const RAY_SYMMETRY = 12;

/** A loop's cycle as the picture repeats: the animation's own, or a twelfth of it for the rays' turn. */
export function pictureCycleMs(animationName: string, durationMs: number): number {
  return animationName === "tcRay" ? durationMs / RAY_SYMMETRY : durationMs;
}

/**
 * Sticker words the owner named himself. Any other sticker word must not be a dictionary word: which
 * dictionary words are held back for themed sets is private (decisions.md #97), and a public pack
 * would show one. `tests/telegram-packs.test.ts` holds it.
 */
export const OWNER_WORDS: readonly string[] = ["GRAIL"];

export interface WordSticker {
  kind: "word";
  /** what is spelled: a capital is an UPPERCASE letter, a small letter a lowercase one */
  text: string;
  state: TileState;
  /** "hero": a hand on the hip and the other raised (a hello) */
  pose?: TilePose;
  /** the emoji it stands for (the first is the one a reader without the pack sees) */
  emoji: string[];
  keywords: string[];
}
export interface LogoSticker {
  kind: "logo";
  logo: "a" | "b";
  emoji: string[];
  keywords: string[];
}
export interface LetterEmoji {
  kind: "letter";
  char: string;
  upper: boolean;
  emoji: string[];
  keywords: string[];
}
export type EmojiItem = LetterEmoji | LogoSticker;
export type StickerItem = WordSticker | LogoSticker;

const LOGOS: LogoSticker[] = [
  { kind: "logo", logo: "a", emoji: ["🔤"], keywords: ["lexigotchi", "logo"] },
  { kind: "logo", logo: "b", emoji: ["🏅"], keywords: ["lexigotchi", "seal"] },
];

const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

/** The emoji pack: the two logos first (the pack's face), then a to z, then A to Z. */
export const EMOJI: EmojiItem[] = [
  ...LOGOS,
  ...[...ALPHABET].map((c): LetterEmoji => ({ kind: "letter", char: c, upper: false, emoji: ["🔡"], keywords: [c, `letter ${c}`] })),
  ...[...ALPHABET].map((c): LetterEmoji => ({ kind: "letter", char: c, upper: true, emoji: ["🔠"], keywords: [c.toUpperCase(), `letter ${c}`] })),
];

/** The sticker pack: moving words, then the two logos. */
export const STICKERS: StickerItem[] = [
  { kind: "word", text: "HEYOO", state: "celebrate", emoji: ["👋", "🎉"], keywords: ["hello", "hi", "heyoo"] },
  { kind: "word", text: "gm", state: "glad", pose: "hero", emoji: ["☀️"], keywords: ["gm", "good morning"] },
  { kind: "word", text: "gn", state: "hungry", emoji: ["😴", "🌙"], keywords: ["gn", "good night", "sleep"] },
  { kind: "word", text: "GRAIL", state: "upgrade", emoji: ["🏆", "💎"], keywords: ["grail", "rare"] },
  { kind: "word", text: "GG", state: "celebrate", emoji: ["🤝", "🎉"], keywords: ["gg", "good game"] },
  { kind: "word", text: "oops", state: "rolling", emoji: ["😅"], keywords: ["oops", "nervous"] },
  ...LOGOS,
];

/** The packs' short names before Telegram's `_by_<bot>` and their titles. */
export const PACKS = {
  emoji: { name: "lexigotchi_letters", title: "Lexigotchi letters" },
  stickers: { name: "lexigotchi", title: "Lexigotchi" },
} as const;

/** A pack's full short name for the bot that owns it (Telegram's rule: it ends in `_by_<bot username>`). */
export const packName = (base: string, botUsername: string) => `${base}_by_${botUsername.toLowerCase()}`;

/** A picture's file name in the output folder. */
export function fileOf(item: EmojiItem | StickerItem): string {
  if (item.kind === "logo") return `logo-${item.logo}`;
  if (item.kind === "letter") return `${item.upper ? "upper" : "lower"}-${item.char}`;
  return `word-${item.text}`;
}
