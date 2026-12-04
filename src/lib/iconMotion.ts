/**
 * The icon moments' one list (decisions.md #123; `.claude/rules/design.md`, "Icon moments").
 *
 * An icon moves only when something happens: it is touched, its tab opens, or the thing it draws
 * changes on screen. Where it sits (its place) decides which of those may start it. Each icon with
 * a moment names its review card, its timing token, and whether a hover plays a shorter version.
 * The CSS is `src/styles/icon-motion.css`; `tests/icon-motion.test.tsx` holds the three together.
 *
 * To give an icon a moment: name the moving part in `GameIcon` (`<g className="gi-…">`), add its
 * block to `icon-motion.css`, and add its line to `ICON_MOMENTS`. A new place is one line in
 * `ICON_PLACES`.
 */
import type { GameIconName } from "@/lib/gameIcons";

/** No icon moves below this size: under it a moment is a twitch, not a picture. */
export const MOTION_MIN_SIZE = 18;

/** No more than this many icons move at once (the player counts `[data-gi-play]`). */
export const MAX_PLAYING = 3;

/**
 * What may start a moment.
 * - `hover`: a mouse over the icon's host (`.press`, a rail row, or a `.gi-host`), CSS only.
 * - `touch`: a change that plays only on a touch screen, where there was no hover to play it first
 *   (a phone's tab opening, a phone's pot tile growing). `MomentIcon`'s `touchPlayOn`.
 * - `arrival`: the thing the icon draws changes on screen (`MomentIcon`'s `playOn`): a note lands,
 *   the light changes, a word is cased.
 */
export type IconTrigger = "hover" | "touch" | "arrival";

/** Where the icon sits. An icon with no place stays still. */
export type IconPlace = "nav" | "button" | "tile" | "badge" | "row" | "picture";

type PlaceRule = {
  /** Where the game draws it (for people; the placement table in design.md says the same). */
  where: string;
  triggers: readonly IconTrigger[];
  /**
   * How a hover reaches it: through its host (`.press`, a rail row, a `.gi-host`), or on the icon
   * itself (a picture, which sits in no button). From `hoverFrom` px up.
   */
  hover?: { via: "host" | "self"; from?: number };
};

export const ICON_PLACES: Record<IconPlace | "inline", PlaceRule> = {
  nav: {
    where: "The rail's rows and the phone dock",
    triggers: ["hover", "touch", "arrival"],
    hover: { via: "host" },
  },
  button: {
    // The button lifts on hover and pushes in on press; its icon answers only when the action lands.
    where: "Case, Face, the lamp, the wishlist heart, and Your Stall (still: see `stall`)",
    triggers: ["arrival"],
  },
  tile: {
    where: "Today's pots, the quick grid, More's rows, and Today's Collection button",
    triggers: ["hover", "touch"],
    hover: { via: "host" },
  },
  badge: {
    // Hover only where a host exists: the player's face blinks; the inbox's notes do not.
    where: "Inbox notes in their round frames and the player's face",
    triggers: ["arrival", "hover"],
    hover: { via: "host" },
  },
  row: {
    // Hover only where a host exists: the Cheat sheet's steps, where the row explains its icon.
    where: "Status marks, Next steps, the Cheat sheet's steps, and the LHAW page's lines",
    triggers: ["arrival", "hover"],
    hover: { via: "host" },
  },
  picture: {
    // Arriving at a page plays nothing; empty states have no place, so they stay still.
    where: "Page and card titles and feature pictures (Mint's pack, the bounty, Letterpress)",
    triggers: ["arrival", "hover"],
    hover: { via: "self", from: 30 },
  },
  inline: {
    // Text holds still while you read it: pills, filter chips, word buttons, and the token chip.
    where: "Pills, filter chips, word buttons, and the $WORD token chip (no `place`)",
    triggers: [],
  },
};

/**
 * The timing tokens in `globals.css`: four for icons, plus the game's `--t-turn` for the lamp's off
 * moment, a dip and a fade shorter than any moment.
 */
export type IconToken = "quick" | "icon" | "long" | "story" | "turn";
export const ICON_TOKENS: Record<IconToken, string> = {
  quick: "--t-icon-quick",
  icon: "--t-icon",
  long: "--t-icon-long",
  story: "--t-icon-story",
  turn: "--t-turn",
};

type Moment = {
  /** The review card that drew it (starl3xx's picks, 2026-12-04). */
  card: string;
  token: IconToken;
  /** A hover plays a shorter version (the pack's seal wiggle, the coin's glint), on this token. */
  hover?: IconToken;
  /** What it shows, in a few words. */
  does: string;
};

export const ICON_MOMENTS: Partial<Record<GameIconName, Moment>> = {
  lamp: { card: "A1", token: "turn", does: "off: the light fades and the lamp dips on its chain" },
  lampLit: { card: "A1", token: "icon", does: "on: two flickers, then a steady glow; the lamp dips on its chain" },
  wake: { card: "A2-A", token: "icon", does: "the clock rings: it shakes on its feet, its bells chatter, two sound lines flare" },
  awake: { card: "A3", token: "icon", hover: "icon", does: "its eyes open wide and it hops; on hover it blinks twice" },
  sleepy: { card: "A3", token: "long", does: "its lids sink halfway and lift" },
  asleep: { card: "A3", token: "story", does: "it rocks on its feet as a z drifts in; on hover a z floats off" },
  idle: { card: "M3-B", token: "icon", does: "it blinks twice" },
  pack: { card: "A4", token: "story", hover: "quick", does: "the seal pops, the flap folds back, a letter peeks out; on hover the seal wiggles" },
  pot: { card: "A6", token: "long", does: "a coin drops in, the pot thunks, the coins jump, the sparkles turn" },
  wordCoin: { card: "A7", token: "icon", hover: "icon", does: "the coin turns on its edge; on hover only its glint sweeps" },
  market: { card: "B1", token: "long", does: "the tag swings on its string" },
  collection: { card: "B2", token: "icon", does: "the cards fan out and close" },
  spell: { card: "B3", token: "quick", does: "the three tiles hop in turn" },
  gift: { card: "B4", token: "icon", does: "the lid lifts and lands, the bow puffs" },
  bounty: { card: "B5", token: "long", does: "the rosette swings from its pin, the tails a beat behind" },
  letterpress: { card: "B6", token: "icon", does: "the head presses down, the plate gives, the glow warms" },
  shop: { card: "B7", token: "icon", does: "the bag lifts and the star turns" },
  cardCase: { card: "B8", token: "story", does: "the case lifts and tips to the light, its glass gleams" },
  cardFace: { card: "B9", token: "quick", does: "the three letters hop in turn" },
  today: { card: "B10-A", token: "icon", does: "the roof lifts and lands" },
  leaderboard: { card: "B11", token: "quick", does: "third, second, then first hops highest" },
  dictionary: { card: "B12", token: "icon", does: "the book tips back and settles" },
  docs: { card: "B13", token: "icon", does: "the ribbon tugs down (no live place yet)" },
  rulesCard: { card: "B14", token: "long", does: "the card tilts in and its lines write themselves (no live place yet)" },
  // No trigger yet: stepping into the stall swaps the button for "Back to Market", and the Market
  // has no "loaded" signal, so a listing going live can't be told from the first load.
  stall: { card: "B15", token: "icon", does: "the valance flutters and the awning lifts (no live trigger yet)" },
  wishOn: { card: "M1", token: "icon", does: "the heart pops with three small rays" },
  wish: { card: "M1", token: "quick", does: "the heart gives a small squeeze" },
  burn: { card: "M2", token: "icon", does: "the flame flickers once" },
  coins: { card: "M5-A", token: "icon", does: "the back coin slides up and the front one clinks" },
};

/** The asleep face may loop on a status mark (A3's "Asleep loops", picked): the one loop. */
export const LOOPING_ICONS: readonly GameIconName[] = ["asleep"];

/** Whether an icon at this size and state can move at all (`GameIcon` emits `data-gi-place` only then). */
export function canMove(size: number, muted: boolean): boolean {
  return size >= MOTION_MIN_SIZE && !muted;
}

/** How a hover reaches an icon in this place at this size, if it does. */
export function hoverVia(place: IconPlace | undefined, size: number): "host" | "self" | undefined {
  const h = place ? ICON_PLACES[place].hover : undefined;
  if (!h || size < (h.from ?? 0)) return undefined;
  return h.via;
}
