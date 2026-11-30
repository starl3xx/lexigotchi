/**
 * The Shop's scenes (decisions.md #41): which scenes a profile has bought, and which are on sale.
 * Pure, so the rule that says what grants a paid scene is tested.
 *
 * **What grants a scene:** an item in the profile's wardrobe whose `shop_items` row says it is a
 * scene (`kind` "scene") and names the scene in `art` (a Shop scene's id: lib/scenes, SHOP_SCENES).
 * Nothing else in the Shop does. (The one other way a profile has one is a gift sent to its mailbox,
 * decisions.md #77, part 4: lib/db/gifts, read beside this wherever a face's owner is asked, in
 * lib/shop/owned `facesOf` and the game's `useShopScenes`.) An item with no row grants nothing (the test network's placeholder "Test
 * item" has none), nor does a row of another kind, nor a row that names a scene the Shop doesn't
 * sell: a free face or one that opens by words can't be "sold", a typo grants nothing, and **the
 * gift-only face is never sold** (lib/scenes GIFT_SCENES: Holidays 2026 is given by mail, so a row
 * that names it grants nothing and puts nothing on sale).
 */
import { SCENES, SHOP_SCENES, isGiftScene, isShopScene, needsRecord, type SceneId, type SceneMeta } from "../scenes";
import { availability, type ItemMeta, type RegistryItem } from "./rules";

/** The Shop scene an item is, or null when it isn't one. */
export function sceneOfItem(meta: ItemMeta | null | undefined): SceneId | null {
  if (!meta || meta.kind !== "scene" || !meta.art) return null;
  return (SHOP_SCENES as readonly string[]).includes(meta.art) ? (meta.art as SceneId) : null;
}

/** The Shop scenes a wardrobe holds: `owned` is item id → how many the profile has bought. */
export function boughtScenes(owned: ReadonlyMap<number, number>, metaOf: (itemId: number) => ItemMeta | null | undefined): Set<SceneId> {
  const out = new Set<SceneId>();
  for (const [itemId, count] of owned) {
    if (count <= 0) continue;
    const scene = sceneOfItem(metaOf(itemId));
    if (scene) out.add(scene);
  }
  return out;
}

/**
 * What the scene picker does with one Shop scene, for one player:
 * - "pick": it is theirs, so it is picked like any scene;
 * - "buy": they don't have it (a positive answer) and it can be bought now, so its tile shows the
 *   price and opens the Shop;
 * - null: it isn't listed.
 * While what they have isn't known (`known` false: the wardrobe is loading, a read failed), a scene
 * is never offered for sale: they may own it, and paying twice for a scene gets them nothing. The
 * one their word is showing then (lib/scenes, sceneShows) stays in the list, as picked.
 *
 * The gift-only face asks the same question with `onSale` always false and `known` = the gifts are
 * known: "pick" when it was given to them (or while that can't be read and their word shows it),
 * and otherwise it isn't in the picker at all. It is never "buy".
 */
export function shopSceneOffer(a: { bought: boolean; known: boolean; onSale: boolean; showing: boolean }): "pick" | "buy" | null {
  if (a.bought) return "pick";
  if (!a.known) return a.showing ? "pick" : null;
  return a.onSale ? "buy" : null;
}

/**
 * Whether the Shop sells a scene to one player now:
 * - "have": their profile has it. A scene is bought once (a second purchase gets them nothing),
 *   so there is no Buy;
 * - "sell": a positive answer that they don't have it;
 * - "checking": what they have is still being read;
 * - "unknown": it couldn't be read. No Buy either: selling a scene to someone who may own it is
 *   the mistake to avoid, and a purchase couldn't be shown to them anyway.
 */
export function sceneSale(a: { known: boolean; bought: boolean; checking: boolean }): "have" | "sell" | "checking" | "unknown" {
  if (a.bought) return "have";
  if (a.known) return "sell";
  return a.checking ? "checking" : "unknown";
}

/**
 * The Shop scenes that can be bought right now, each with its item (the cheapest, when two items
 * sell the same scene): what the scene picker offers a player who doesn't have the scene.
 */
export function scenesOnSale(items: readonly RegistryItem[], metaOf: (itemId: number) => ItemMeta | null | undefined, nowSec: number): Map<SceneId, RegistryItem> {
  const out = new Map<SceneId, RegistryItem>();
  for (const item of items) {
    const scene = sceneOfItem(metaOf(item.id));
    if (!scene || availability(item, nowSec) !== "on_sale") continue;
    const had = out.get(scene);
    if (!had || item.priceUsdc < had.priceUsdc) out.set(scene, item);
  }
  return out;
}

/**
 * Split the face picker's faces into two disjoint lists:
 * - `pickable`: every face the player owns, unlocks by spelling, or currently has on this word
 *   (including any Shop face they already bought or were gifted). Shown in the main grid.
 * - `inShop`: unowned Shop faces currently on sale, shown in their own "In the Shop" section
 *   underneath so they never share a row with 1-line owned tiles and the name never collides with
 *   the price. A purchased face always lands in `pickable` and is never duplicated here.
 */
export function splitPickerScenes(a: {
  bought: ReadonlySet<SceneId>;
  known: boolean;
  giftsKnown: boolean;
  onSale: ReadonlyMap<SceneId, RegistryItem>;
  showing: SceneId;
}): { pickable: SceneMeta[]; inShop: { scene: SceneMeta; item: RegistryItem }[] } {
  const pickable: SceneMeta[] = [];
  const inShop: { scene: SceneMeta; item: RegistryItem }[] = [];
  for (const s of SCENES) {
    if (!needsRecord(s.id)) {
      pickable.push(s);
      continue;
    }
    const offer = shopSceneOffer({
      bought: a.bought.has(s.id),
      known: isGiftScene(s.id) ? a.giftsKnown : a.known,
      onSale: isShopScene(s.id) && a.onSale.has(s.id),
      showing: a.showing === s.id,
    });
    if (offer === "pick") {
      pickable.push(s);
    } else if (offer === "buy") {
      const item = a.onSale.get(s.id);
      if (item) inShop.push({ scene: s, item });
    }
  }
  return { pickable, inShop };
}
