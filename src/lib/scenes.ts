/**
 * Scenes: what a word's card shows behind it. A word stands in its scene on the Today stage, on
 * its card in the Bag, and on the picture a share links to (`/s/<word>?scene=<id>`).
 *
 * The line-up, and how a player gets each face (decisions.md #81 and #86). This is the owner's
 * plan, in his words (starl3xx, 2026-11-29, with every face now drawn; he first set it out on
 * 2026-11-28, when seven of these faces did not exist yet): "Account creation: Stock (light),
 * Stock (dark) / Unlocked at 3 words
 * spelled: Stage, Bookshelf, Writer’s desk / Unlocked at 5 words spelled: Bedtime, Spring, Winter
 * hill / Unlocked at 10 words spelled: Trophy case, Marquee, Telephone wire / Shop ($5 USDC each):
 * Outer space, Sea floor, Night rooftop, Zen garden, Synthwave, Gondola". Harbor Sunset joined the
 * Shop's faces on 2026-12-23 ("gondola and harbor sunset can go into the shop for $5"; decisions.md
 * #144). Two faces are outside that list, and are only given: New Year 2027 (below), and Holidays 2026, of
 * which he said, on 2026-11-28, "Given to everyone for free
 * (airdrop/airmail)".
 *
 * - **Every player, from the start** (FREE_SCENES): the stock card, where every word starts (no
 *   place at all, the card's own engraving in grey with the word's rarity as an overtone), and the
 *   dark stock face, its other side (decisions.md #57). The id "darkstock" is in share links and
 *   saved picks, so it never changes. The same is true of every id here. ("winter" is a RETIRED
 *   id, below, and reads as the stock card: it is not "winterhill".)
 * - **By words spelled** (SCENE_WORDS): the Stage, the Bookshelf, and the Writer's Desk at 3;
 *   Bedtime, Spring, and Winter Hill at 5; the Trophy Case, the Marquee, and the Telephone Wire at
 *   10. Once open, a face stays open.
 *   **The count is the words the player has SPELLED:** words their own profile claimed, each
 *   counted once. A word they bought on the Market, or were sent, does not count (the owner,
 *   2026-11-28, of a count that took every word ever held: "bought words shouldn't count"). A word
 *   they spelled and then dissolved or sold still counts (starl3xx, 2026-11-24: "unlock should
 *   stay open after 3 words, even if one is dissolved"). The profile's wallets count together,
 *   because "you" is the player: a word spelled in one of them and moved to another was spelled
 *   once. The chain game reads it from the claims themselves (lib/onchain/reads `readWordsHeld`,
 *   `spelled`); the practice game counts in its own store.
 * - **Bought in the Shop** (SHOP_SCENES; decisions.md #41): Outer Space, the Sea Floor, Night
 *   Rooftop, the Zen Garden, Synthwave, the Gondola, Harbor Sunset. A player has one only once their profile has
 *   bought it (lib/shop/scenes says what "bought" is). Until the Shop lists one, nobody has it and
 *   the picker doesn't show it. **Which of them the Shop lists is the owner's, a step at a
 *   time** (2026-11-29): "keep Outer space in the shop as it is (5 only), and only add Sea floor
 *   and Synthwave for $5 USDC but don't cap them at 5 each; they should be unlimited. Then on
 *   Tuesday we'll redeploy with all 6 in the shop ($5, unlimited)." Since the reset of 2026-12-02, Base
 *   Sepolia's Shop lists five (no supply limit), and the Gondola is switched off (the owner, that
 *   day: "let's not release gondola in the shop yet"). On 2026-12-23 the owner approved the
 *   Gondola and Harbor Sunset, $5 each. Until Base mainnet's Shop lists the two, nobody can get
 *   them and nothing a player reads names them (tests/faces-not-out-yet.test.ts). A bought face is the PROFILE's, for every word it holds,
 *   and never the word's: a word that is sold reaches its buyer on the stock card.
 * - **Given by mail, never sold** (GIFT_SCENES): Holidays 2026 and New Year 2027. A profile has one
 *   only when the owner's console GAVE it (decisions.md #77, part 4: lib/inbox/gifts, table
 *   `gift_faces`), or when it holds the face's token. New Year 2027 (decisions.md #143) goes to every
 *   wallet that has connected by 6pm ET / 23:00 UTC on December 31, 2026; until then nobody has it.
 * - **A gift is a gift, of any face.** The Bookshelf was the Shop's until 2026-11-28, never
 *   listed, and the console could give it. A profile that was given a face that now opens by
 *   words has it at any count (`canUseScene`).
 * - **Retired:** Picture Day, Summer, Fall, and Winter. They were free, so nobody lost a purchase.
 *   A saved pick or a link that names one reads as the stock card (`storedScene`).
 *
 * These rules say what a PLAYER may put on their own word. They never say what a link shows: a
 * share link or a picture draws whatever face it names, whoever looks.
 *
 * A scene is cosmetic and offchain. Each word's choice is saved in the browser at once, and to the
 * player's profile (table word_scenes, /api/scenes) under a profile session they already have, so
 * it follows them to every device and host; useWordScene says how the two agree. The share link
 * carries the scene, so a share shows the scene the player chose wherever it is opened.
 *
 * Pure (no React), so the server's share picture and the client read the same list.
 */

/**
 * Every face, in the picker's order: by how a face is got, then by how many words it takes, and
 * within one count in the order the owner's plan names them (the header quotes it). An id is
 * forever: share links and saved picks carry it.
 */
export const SCENE_IDS = [
  "stock",
  "darkstock",
  "stage",
  "bookshelf",
  "writersdesk",
  "bedtime",
  "spring",
  "winterhill",
  "trophy",
  "marquee",
  "telephonewire",
  "space",
  "seafloor",
  "rooftop",
  "zengarden",
  "synthwave",
  "gondola",
  "harborsunset",
  "holidays2026",
  "newyear2027",
] as const;
export type SceneId = (typeof SCENE_IDS)[number];

/** Where a word stands when nobody picked a scene for it: the stock card. */
export const DEFAULT_SCENE: SceneId = "stock";

/**
 * What a share link with no `scene` in it means: the Stage. Links were made that way before the
 * stock card existed (the Stage was the default and took no parameter), and they are posted for
 * good, so they keep their meaning. Every scene but the Stage is written into its link. This is
 * about what a LINK shows, to anyone: the Stage opening at 3 words changes nothing here.
 */
export const LINK_DEFAULT_SCENE: SceneId = "stage";

/** The faces every player has from the start. */
export const FREE_SCENES: readonly SceneId[] = ["stock", "darkstock"];

/**
 * The faces that open by words: each face, and how many words the player must have SPELLED (the
 * header says what counts). Open for good once reached.
 */
export const SCENE_WORDS: Readonly<Partial<Record<SceneId, number>>> = {
  stage: 3,
  bookshelf: 3,
  writersdesk: 3,
  bedtime: 5,
  spring: 5,
  winterhill: 5,
  trophy: 10,
  marquee: 10,
  telephonewire: 10,
};

/** How many words spelled open this face, or null for a face that words never open. */
export function wordsToOpen(id: SceneId): number | null {
  return SCENE_WORDS[id] ?? null;
}

/** The scenes the Shop sells: a player's only once their profile has bought one. */
export const SHOP_SCENES: readonly SceneId[] = ["space", "seafloor", "rooftop", "zengarden", "synthwave", "gondola", "harborsunset"];

export function isShopScene(id: SceneId): boolean {
  return SHOP_SCENES.includes(id);
}

/**
 * The faces that are only ever GIVEN: sent to players' mailboxes from the owner's console, and a
 * profile's only when a gift row says so. A class of its own, apart from the Shop's, because such a
 * face is never sold: no Shop item can grant it (lib/shop/scenes `sceneOfItem` reads SHOP_SCENES
 * alone), the Shop never offers it, and the console can always give it (a Shop face can be given
 * only while the Shop doesn't list it: lib/inbox/gifts). **A new one goes at the END:** a face's
 * place here is its token id (lib/cosmeticMetadata `GIFT_COSMETICS`: 1001, 1002, and on).
 */
export const GIFT_SCENES: readonly SceneId[] = ["holidays2026", "newyear2027"];

export function isGiftScene(id: SceneId): boolean {
  return GIFT_SCENES.includes(id);
}

/**
 * Whether a face is a profile's ONLY when a record says so: a purchase (a Shop face) or a gift (a
 * gift-only face). No count of words opens one. Everything that guards such a face asks this one
 * question: the server's save check (/api/scenes), the picker's list, `canUseScene`, `sceneShows`.
 */
export function needsRecord(id: SceneId): boolean {
  return isShopScene(id) || isGiftScene(id);
}

export interface SceneMeta {
  id: SceneId;
  name: string;
  /** One short line for the picker. */
  blurb: string;
  /** The name inside a sentence, where it isn't the name as it stands ("the Stage"). */
  inline?: string;
}

export const SCENES: readonly SceneMeta[] = [
  { id: "stock", name: "Stock (light)", blurb: "The card’s own engraving, in the word’s rarity." },
  { id: "darkstock", name: "Stock (dark)", blurb: "The same engraving, on a pewter plate." },
  { id: "stage", name: "Stage", blurb: "Curtains up, lights on.", inline: "the Stage" },
  { id: "bookshelf", name: "Bookshelf", blurb: "A shelf of its own, among the books.", inline: "the Bookshelf" },
  { id: "writersdesk", name: "Writer’s Desk", blurb: "On the blotter, under the lamp.", inline: "the Writer’s Desk" },
  { id: "bedtime", name: "Bedtime", blurb: "On the quilt, by the bedside lamp." },
  { id: "spring", name: "Spring", blurb: "A green hill under the blossom." },
  { id: "winterhill", name: "Winter Hill", blurb: "A snowy hill under the northern lights." },
  { id: "trophy", name: "Trophy Case", blurb: "On the shelf with the cups.", inline: "the Trophy Case" },
  { id: "marquee", name: "Marquee", blurb: "Up in lights, at the theater.", inline: "the Marquee" },
  { id: "telephonewire", name: "Telephone Wire", blurb: "Perched on the line at sunset.", inline: "the Telephone Wire" },
  { id: "space", name: "Outer Space", blurb: "A small world under the stars." },
  { id: "seafloor", name: "Sea Floor", blurb: "Pale sand under shafts of light.", inline: "the Sea Floor" },
  { id: "rooftop", name: "Night Rooftop", blurb: "A city roof under a string of lights." },
  { id: "zengarden", name: "Zen Garden", blurb: "A rope bridge over raked sand.", inline: "the Zen Garden" },
  { id: "synthwave", name: "Synthwave", blurb: "A grid road into a setting sun." },
  { id: "gondola", name: "Gondola", blurb: "Along a gondola, on a Venetian canal.", inline: "the Gondola" },
  { id: "harborsunset", name: "Harbor Sunset", blurb: "Two boats, and the sun going down." },
  { id: "holidays2026", name: "Holidays 2026", blurb: "A rug by the fire, snow at the window." },
  { id: "newyear2027", name: "New Year 2027", blurb: "Fireworks over the harbor at midnight." },
];

/**
 * The side a face comes in from when a word's face changes in the face picker (starl3xx,
 * 2026-11-27: "when switching faces, the faces should have a nice swipe animation/transition
 * rather than just appearing/disappearing"): a face later in the picker's order comes in from
 * the right ("next"), an earlier one from the left ("prev"), as the faces of a row would if the
 * row were pulled across. The picker lists the faces in SCENE_IDS' order.
 */
export function swapSide(from: SceneId, to: SceneId): "next" | "prev" {
  return SCENE_IDS.indexOf(to) >= SCENE_IDS.indexOf(from) ? "next" : "prev";
}

export function isSceneId(raw: unknown): raw is SceneId {
  return typeof raw === "string" && (SCENE_IDS as readonly string[]).includes(raw);
}

/** The scenes that were retired (decisions.md #34). Kept by name, because picks of them are still stored. */
export const RETIRED_SCENES: readonly string[] = ["portrait", "summer", "fall", "winter"];

/**
 * A stored pick's scene, as it reads today: a scene as itself, a retired scene as the stock card,
 * anything else (a mangled value) as nothing.
 *
 * A retired pick is still a PICK, made at its own time: the player chose to leave whatever they
 * had before it. Dropping it would bring that older scene back (a Stage pick in this browser, then
 * Picture Day picked on another device, would show the Stage again: Bugbot on #226). So it keeps
 * its place in time and shows the stock card.
 */
export function storedScene(raw: unknown): SceneId | null {
  if (isSceneId(raw)) return raw;
  return typeof raw === "string" && RETIRED_SCENES.includes(raw) ? DEFAULT_SCENE : null;
}

/** A scene from storage. Anything unknown (a retired scene, a mangled value) is the stock card. */
export function parseScene(raw: unknown): SceneId {
  return isSceneId(raw) ? raw : DEFAULT_SCENE;
}

/**
 * A scene from a share link's `scene`. None at all is the Stage (LINK_DEFAULT_SCENE says why);
 * one that isn't a scene any more (a link to a retired scene) is the stock card.
 */
export function parseLinkScene(raw: unknown): SceneId {
  if (raw === undefined || raw === null || raw === "") return LINK_DEFAULT_SCENE;
  return parseScene(Array.isArray(raw) ? raw[0] : raw);
}

const NONE: ReadonlySet<SceneId> = new Set();

export function sceneMeta(id: SceneId): SceneMeta {
  return SCENES.find((s) => s.id === id) ?? SCENES[0];
}

/** A face's name inside a sentence: "the Stage", "Spring". */
export function sceneInline(id: SceneId): string {
  const meta = sceneMeta(id);
  return meta.inline ?? meta.name;
}

/**
 * The next count of words that opens something for a player who has spelled `wordsSpelled`, and
 * the faces it opens, in the picker's order: what the picker tells a player to aim for. A face the
 * profile already has (`has`: one it was given) is not something to aim for. Null once every face
 * that opens by words is open.
 */
export function nextWordFaces(wordsSpelled: number, has: ReadonlySet<SceneId> = NONE): { need: number; faces: SceneId[] } | null {
  const locked = SCENE_IDS.filter((id) => (wordsToOpen(id) ?? 0) > wordsSpelled && !has.has(id));
  if (locked.length === 0) return null;
  const need = Math.min(...locked.map((id) => wordsToOpen(id) ?? 0));
  return { need, faces: locked.filter((id) => wordsToOpen(id) === need) };
}

/** "the Stage and the Bookshelf"; "a, b, and c". */
const andList = (names: readonly string[]) => (names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`);

/** A word-count milestone that unlocks a trio of card faces permanently (3, 5, and 10 words spelled). */
export interface FaceMilestone {
  words: number;
  faces: SceneId[];
}

/** Every word-count milestone, lowest first, derived directly from SCENE_IDS and SCENE_WORDS. */
export const FACE_MILESTONES: readonly FaceMilestone[] = Array.from(
  new Set(Object.values(SCENE_WORDS).filter((n): n is number => typeof n === "number")),
)
  .sort((a, b) => a - b)
  .map((words) => ({
    words,
    faces: SCENE_IDS.filter((id) => wordsToOpen(id) === words),
  }));

/** The milestone unlocked at exactly `wordsSpelled` (3, 5, or 10), or null. */
export function milestoneAt(wordsSpelled: number): FaceMilestone | null {
  return FACE_MILESTONES.find((m) => m.words === wordsSpelled) ?? null;
}

/** Every milestone reached at `wordsSpelled`, highest first (10, then 5, then 3). */
export function reachedMilestones(wordsSpelled: number): FaceMilestone[] {
  return FACE_MILESTONES.filter((m) => wordsSpelled >= m.words).reverse();
}

/** Capitalized face list for a sentence: "Stage, Bookshelf, and Writer’s Desk". */
export function faceListText(faces: readonly SceneId[]): string {
  return andList(faces.map((id) => sceneMeta(id).name));
}

/**
 * The picker's line about the faces that open by words: the next count to reach and the faces it
 * opens, by name ("Spell 5 words to unlock Bedtime, Spring, and Winter Hill for good. You’ve
 * spelled 3."). There are three counts (3, 5, 10), each of three faces, so the line names the next
 * count only, and each locked tile says its own. It says SPELL, never own or collect: a bought
 * word doesn't count. (The line once said "every scene", which stopped being true the day the Shop
 * listed one: words never open a Shop face.) Null once nothing is left to open by words.
 */
export function wordsNotice(wordsSpelled: number, has: ReadonlySet<SceneId> = NONE): string | null {
  const next = nextWordFaces(wordsSpelled, has);
  if (!next) return null;
  return `Spell ${next.need} words to unlock ${andList(next.faces.map(sceneInline))} for good. You’ve spelled ${wordsSpelled}.`;
}

/**
 * Can this player use `id` now?
 * - a free face: always;
 * - a face their profile HAS (`has`: bought in the Shop, or given by mail): yes, whatever kind it
 *   is. A gift is a gift: a profile that was given the Bookshelf keeps it with no words at all;
 * - a face that opens by words: once they have spelled that many (`wordsSpelled`);
 * - a Shop face or a gift-only face they don't have: no, however many words they have spelled.
 */
export function canUseScene(id: SceneId, wordsSpelled: number, has: ReadonlySet<SceneId> = NONE): boolean {
  if (FREE_SCENES.includes(id)) return true;
  if (has.has(id)) return true;
  const need = wordsToOpen(id);
  return need !== null && wordsSpelled >= need;
}

/**
 * Whether a word's saved pick SHOWS, in the running game, where an answer may not be in yet.
 * Unknown is not "no", for the answer a face depends on:
 * - a free face always, and any face the profile has (`has`);
 * - a face that opens by words: once the player has spelled enough, or while the count isn't known
 *   (`wordsKnown` false: still loading, or the read failed; "0 words" would be wrong). A player
 *   short of the words sees it only on a positive "it was given to you": while the gifts can't be
 *   read, it does NOT show. Showing it then would hand the Stage to every player under 3 words
 *   whenever that read is slow or down, and the plan is that they wait for 3;
 * - a Shop face: when the profile has it, or while that isn't known (`shopKnown` false: the
 *   wardrobe or the gifts are loading, a read failed, or the Shop is switched off). Taking a paid
 *   face off a buyer's card because a read failed would be the worse mistake;
 * - a gift-only face: when the profile was given it, or while the gifts aren't known (`giftsKnown`
 *   false). The Shop has no say in it.
 * What the picker OFFERS is stricter: a Shop or gift-only face only on a positive answer.
 */
export function sceneShows(id: SceneId, a: { wordsSpelled: number; wordsKnown: boolean; has: ReadonlySet<SceneId>; shopKnown: boolean; giftsKnown: boolean }): boolean {
  if (FREE_SCENES.includes(id) || a.has.has(id)) return true;
  const need = wordsToOpen(id);
  if (need !== null) return !a.wordsKnown || a.wordsSpelled >= need;
  return isGiftScene(id) ? !a.giftsKnown : !a.shopKnown;
}

/**
 * The scene to draw for a word: the player’s choice if they can use it, else the stock card
 * (before the words are spelled, without the purchase or the gift).
 */
export function shownScene(chosen: SceneId | null | undefined, wordsSpelled: number, has: ReadonlySet<SceneId> = NONE): SceneId {
  return chosen && canUseScene(chosen, wordsSpelled, has) ? chosen : DEFAULT_SCENE;
}
