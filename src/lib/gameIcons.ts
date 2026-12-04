/**
 * Pure tokens and metadata for Lexigotchi's bespoke game-object icons (`components/game/GameIcon`).
 *
 * Three-Tier Color Ladder (approved Parts 5 & 6 spec):
 * - Tier 0: Monochrome utility grammar (Phosphor `currentColor` in `ui/icons.tsx`).
 * - Tier 1: Neutral tabletop material (ink + cream paper / warm wood, zero bright hues).
 * - Tier 2: Semantic objects with at most two accent hues on top of neutral materials (starl3xx,
 *   2026-12-04: "I'm okay with icons having 2 accents (max)"; `tests/game-icons.test.tsx` counts
 *   them). Most carry one; `rulesCard` and `docs` carry two.
 *     Gold (#e0a93b)  = money, winnings & rank (the lamp's amber light counts as gold)
 *     Teal (#2a9d8f)  = home, care & earning
 *     Candy (#d8463f) = spend, urgency & gifts
 *     Sky (#bbd1fd)   = letters, cards & collectibles
 *   Two golds, one meaning each: amber (`lampLit`) is light and the letters, gold is metal.
 *
 * Reuses `MARK_BOX` (24), `SHADE_FROM` (20), `markStroke`, and `markHairline` from `engravedMark.ts`
 * so every icon matches `EngravedMark`, `TierMark`, and `MailboxGlyph` without any clipPath, id,
 * gradient, filter, or `<text>`.
 */
export const CORE_GAME_ICONS = [
  "pot",
  "awake",
  "sleepy",
  "asleep",
  "wake",
  "wordCoin",
  "cardFace",
  "idle",
  "coins",
  "wish",
  "wishOn",
  "burn",
] as const;

export const ROOM_GAME_ICONS = [
  "today",
  "collection",
  "pack",
  "spell",
  "leaderboard",
  "dictionary",
  "market",
  "shop",
  "letterpress",
  "roll",
  "bounty",
  "cardCase",
  "gift",
  "lamp",
  "lampLit",
  "rulesCard",
  "docs",
  "stall",
] as const;

export const GAME_ICONS = [...CORE_GAME_ICONS, ...ROOM_GAME_ICONS] as const;

export type GameIconName = (typeof GAME_ICONS)[number];
export type GameIconSurface = "light" | "dark";

export const GAME_ICON_COLORS = {
  ink: "#1b1714",
  paper: "#f4ead2",
  card: "#fbf4e3",
  tile: "#f8efdd",
  wood: "#e8c98a",
  stone: "#e4ded2",
  mutedFill: "#d4cbb8",
  gold: "#e0a93b",
  goldGlint: "#f9e29c",
  silver: "#d8dfe6",
  silverGlint: "#f6f8fa",
  teal: "#2a9d8f",
  candy: "#d8463f",
  sky: "#bbd1fd",
  white: "#ffffff",
  lampShade: "#e9ddc2",
  lampLit: "#f0a617",
} as const;

/**
 * Night Table Lamplight Tabletop tokens (locked 1A + 2A + 3A):
 * - Deep espresso-midnight `outline` (#0d161e) on filled bodies eliminates bright cream halation.
 * - Dedicated brushed brass-linen `wire` (#b6ab94) keeps bare un-backed strokes (handles, strings,
 *   stems, rails, sparkles) crisp on dark slate without haloing solid shapes.
 * - Preserves distinct `paper` (#e7ddc6) vs. `wood` (#cfa563) material hierarchy and calibrates
 *   semantic accents for dark ambient lighting.
 */
export const GAME_ICON_DARK_COLORS = {
  outline: "#0d161e",
  wire: "#b6ab94",
  inner: "#182129",
  paper: "#e7ddc6",
  tile: "#e0d4ba",
  cardPage: "#ebe1cc",
  wood: "#cfa563",
  stone: "#97a6b3",
  mutedFill: "#5b6b78",
  gold: "#e5b74a",
  goldGlint: "#fae6a8",
  silver: "#c6d1dc",
  silverGlint: "#eef3f8",
  teal: "#3bb2a3",
  candy: "#e15d56",
  sky: "#98baf0",
  white: "#f6efe0",
  hole: "#1a2a37",
  lampShade: "#ded2b8",
  lampLit: "#f2ae29",
  stallStripe: "#ebe1cc",
} as const;

/** Icons that carry bare un-backed linework stroked with the `wire` token on dark surfaces. */
export const WIRE_GAME_ICONS: readonly GameIconName[] = [
  "pot",
  "asleep",
  "wake",
  "today",
  "spell",
  "market",
  "shop",
  "letterpress",
  "lamp",
  "lampLit",
  "stall",
] as const;
