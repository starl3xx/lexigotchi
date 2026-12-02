/**
 * What a profile has bought in the Shop, on the server (decisions.md #41, #42): the Shop scenes its
 * wardrobe holds, and how many cases. `/api/scenes` asks before it saves a pick of a Shop scene, and
 * `/api/cases` before it puts a word in a case, so neither can be had without the purchase.
 *
 * Reads the wardrobe and what each item is (`shop_items`) whether or not the Shop's switch is on:
 * a purchase stays the buyer's after the Shop is hidden. No Shop on this network means nobody has
 * bought anything. A database error throws: the caller must not guess.
 */
import { NETWORK } from "@/lib/onchain/network";
import { shopAddress } from "@/lib/onchain/addresses";
import { itemMetadata } from "@/lib/db/shop";
import { giftedCosmeticScenes } from "@/lib/cosmeticMetadata";
import type { SceneId } from "@/lib/scenes";
import { casesBought, isCaseItem } from "./cases";
import { readGiftCosmeticScenes, readWardrobe } from "./onchainWardrobe";
import { boughtScenes } from "./scenes";

export async function boughtScenesOf(wallets: readonly string[]): Promise<Set<SceneId>> {
  const shop = shopAddress();
  if (!shop || wallets.length === 0) return new Set();
  const meta = await itemMetadata(NETWORK.id, shop);
  const owned = await readWardrobe(wallets, meta);
  return boughtScenes(new Map(owned.map((o) => [o.itemId, o.count])), (id) => meta.get(id) ?? null);
}

/**
 * The faces a profile HAS on a record: the Shop faces its wallets bought, and the faces it was
 * given as gifts (decisions.md #77, part 4; lib/db/gifts). The one question for "may this face be
 * saved". A gift is reported whatever kind of face it is: a Shop face, the gift-only face
 * (lib/scenes GIFT_SCENES), or one that now opens by words (a profile given the Bookshelf while it
 * was the Shop's still has it here). Throws on a database error, as `boughtScenesOf` does.
 */
export async function facesOf(account: string, wallets: readonly string[]): Promise<Set<SceneId>> {
  const { giftedFacesOf } = await import("@/lib/db/gifts");
  const shop = shopAddress();
  const [meta, gifted] = await Promise.all([
    shop && wallets.length > 0 ? itemMetadata(NETWORK.id, shop) : Promise.resolve(new Map()),
    giftedFacesOf([account, ...wallets]),
  ]);
  if (shop && wallets.length > 0) {
    const owned = await readWardrobe(wallets, meta);
    const ownedMap = new Map(owned.map((o) => [o.itemId, o.count]));
    return new Set([
      ...boughtScenes(ownedMap, (id) => meta.get(id) ?? null),
      ...giftedCosmeticScenes(ownedMap),
      ...gifted,
    ]);
  }
  const giftTokens = await readGiftCosmeticScenes(wallets);
  return new Set([...giftTokens, ...gifted]);
}

/** The Shop's case items, by id (a `shop_items` row of kind "case"). Throws on a database error. */
export async function caseItemIds(): Promise<number[]> {
  const shop = shopAddress();
  if (!shop) return [];
  const meta = await itemMetadata(NETWORK.id, shop);
  return [...meta].filter(([, m]) => isCaseItem(m)).map(([id]) => id);
}

/** How many cases these wallets hold (lib/shop/cases). Throws on a database error. */
export async function casesBoughtBy(wallets: readonly string[]): Promise<number> {
  const shop = shopAddress();
  if (!shop || wallets.length === 0) return 0;
  const meta = await itemMetadata(NETWORK.id, shop);
  const owned = await readWardrobe(wallets, meta);
  return casesBought(new Map(owned.map((o) => [o.itemId, o.count])), (id) => meta.get(id) ?? null);
}
