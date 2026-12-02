/**
 * A cosmetic's ERC-1155 token metadata (`Cosmetics.uri` = `GET /api/cosmetic/{id}`).
 * Pure builder: the route reads `shop_items` and (when listed) `Shop.item(id)` and hands them in.
 */
import type { ItemMeta } from "./shop/rules";
import { GIFT_SCENES, parseLinkScene, SCENES, type SceneId } from "./scenes";

/**
 * First ERC-1155 token id reserved for gift-only cosmetics (`Cosmetics.mintGift`), kept in a
 * high range disjoint from Shop `itemId`s (1..N) so a gift-only face can never collide with a Shop
 * listing or be offered for sale.
 */
export const GIFT_COSMETIC_ID_START = 1001;

/**
 * Canonical registry of gift-only ERC-1155 cosmetics derived from `GIFT_SCENES`. Holding balance >= 1
 * of token id `1001 + index` unlocks that gift face in both `facesOf` and `useShopScenes`.
 */
export const GIFT_COSMETICS: ReadonlyMap<number, ItemMeta & { scene: SceneId }> = new Map(
  GIFT_SCENES.map((scene, i) => {
    const entry = SCENES.find((s) => s.id === scene);
    return [
      GIFT_COSMETIC_ID_START + i,
      { name: entry?.name ?? scene, kind: "scene" as const, art: scene, scene },
    ];
  }),
);

/** Gift-only card faces unlocked by ERC-1155 balances in `owned` (`tokenId -> balance`). */
export function giftedCosmeticScenes(owned: ReadonlyMap<number, number>): Set<SceneId> {
  const out = new Set<SceneId>();
  for (const [id, gift] of GIFT_COSMETICS) {
    if ((owned.get(id) ?? 0) > 0) out.add(gift.scene);
  }
  return out;
}

export interface CosmeticMetadata {
  name: string;
  description: string;
  image: string;
  external_url: string;
  attributes: (
    | { trait_type: string; value: string }
    | { trait_type: string; value: number; display_type?: "number" }
  )[];
}

const MAX_COSMETIC_ID = 999_999_999;

/**
 * A cosmetic token id as a client asks for it: 64 lowercase hex digits (ERC-1155's `{id}`), or
 * plain positive decimal digits. Null for zero, negative, non-lowercase hex, or overflow.
 */
export function parseCosmeticId(raw: string): number | null {
  let id: bigint;
  if (/^[0-9a-f]{64}$/.test(raw)) id = BigInt(`0x${raw}`);
  else if (/^[1-9]\d{0,8}$/.test(raw)) id = BigInt(raw);
  else return null;
  return id >= 1n && id <= BigInt(MAX_COSMETIC_ID) ? Number(id) : null;
}

/** Preview picture URL for a cosmetic item: a clean 2048x2048 house card for scenes, or the app icon. */
export function cosmeticPictureUrl(meta: ItemMeta, site: string): string {
  if (meta.kind === "scene" && meta.art) {
    const scene = parseLinkScene(meta.art);
    if (scene) return `${site}/s/HEYOO/card?square=1&scene=${scene}`;
  }
  if (meta.art && meta.art.startsWith("/")) return `${site}${meta.art}`;
  return `${site}/icon-512.png`;
}

export type CosmeticEdition = { kind: "gift" } | { kind: "shop"; maxSupply: number };

export function cosmeticMetadata(
  id: number,
  meta: ItemMeta,
  editionInfo: CosmeticEdition,
  site: string,
): CosmeticMetadata {
  const category = meta.kind === "scene" ? "Card face" : meta.kind === "case" ? "Case" : "Accessory";
  const maxSupply = editionInfo.kind === "shop" ? editionInfo.maxSupply : 0;
  const edition =
    editionInfo.kind === "gift"
      ? "Gift edition"
      : maxSupply > 0
        ? `Limited edition of ${maxSupply.toLocaleString("en-US")}`
        : "Open edition";

  const description =
    meta.kind === "scene"
      ? `${meta.name} card face for Lexigotchi. Hold it in your wallet to dress any word in your collection with this face.`
      : meta.kind === "case"
        ? `${meta.name} for Lexigotchi. Hold it in your wallet and put any of your words in it: each word costs a one-time fee in $WORD, then goes in and out for free.`
        : `${meta.name} accessory for Lexigotchi. Hold it in your wallet to use it in the game.`;

  const attributes: CosmeticMetadata["attributes"] = [
    { trait_type: "Category", value: category },
    { trait_type: "Edition", value: edition },
    { trait_type: "Item ID", value: id, display_type: "number" },
  ];
  if (maxSupply > 0) {
    attributes.push({ trait_type: "Supply cap", value: maxSupply, display_type: "number" });
  }

  return {
    name: meta.name,
    description,
    image: cosmeticPictureUrl(meta, site),
    external_url: `${site}/play`,
    attributes,
  };
}
