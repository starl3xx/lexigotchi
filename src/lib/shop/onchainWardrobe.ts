/**
 * Live onchain ERC-1155 wardrobe reader (`Cosmetics.balanceOfBatch`).
 *
 * When the active deployment has a `Cosmetics` contract (`cosmeticsAddress()`), ownership of Shop
 * items (card faces, plastic cases, and any gifted ERC-1155 items) is read straight from Base
 * across every wallet linked to a player's profile. Transfers, secondary trades, and gifts take
 * effect immediately with zero indexer lag. On older deployments without `Cosmetics`, callers fall
 * back transparently to the Postgres `wardrobe` table (`lib/db/shop`).
 */
import { cosmeticsAbi, shopAbi } from "@/lib/onchain/abis";
import { cosmeticsAddress, shopAddress } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { getPublicClient } from "@/lib/onchain/reads";
import { itemMetadata, wardrobeOf, type OwnedItem } from "@/lib/db/shop";
import { GIFT_COSMETICS, giftedCosmeticScenes } from "@/lib/cosmeticMetadata";
import type { SceneId } from "@/lib/scenes";
import { MAX_ITEMS_READ } from "./registry";
import type { ItemMeta } from "./rules";

const BATCH_LIMIT = 400;

/**
 * Read ERC-1155 balances for `(wallets × itemIds)` in one `balanceOfBatch` call (chunked only if a
 * profile ever exceeds `BATCH_LIMIT` pairs) and sum quantities per `itemId`.
 */
export async function readCosmeticsBalances(
  cosmetics: `0x${string}`,
  itemIds: readonly number[],
  wallets: readonly string[],
): Promise<OwnedItem[]> {
  const uniqueWallets = [...new Set(wallets.map((w) => w.toLowerCase()))] as `0x${string}`[];
  const uniqueIds = [...new Set(itemIds.filter((id) => Number.isInteger(id) && id > 0))].sort((a, b) => a - b);
  if (uniqueWallets.length === 0 || uniqueIds.length === 0) return [];

  const accounts: `0x${string}`[] = [];
  const ids: bigint[] = [];
  for (const w of uniqueWallets) {
    for (const id of uniqueIds) {
      accounts.push(w);
      ids.push(BigInt(id));
    }
  }

  const client = getPublicClient();
  const totals = new Map<number, number>();
  for (let offset = 0; offset < accounts.length; offset += BATCH_LIMIT) {
    const end = Math.min(accounts.length, offset + BATCH_LIMIT);
    const balances = (await client.readContract({
      address: cosmetics,
      abi: cosmeticsAbi,
      functionName: "balanceOfBatch",
      args: [accounts.slice(offset, end), ids.slice(offset, end)],
    })) as readonly bigint[];
    for (let i = 0; i < balances.length; i++) {
      const n = Number(balances[i]);
      if (n <= 0) continue;
      const itemId = Number(ids[offset + i]);
      totals.set(itemId, (totals.get(itemId) ?? 0) + n);
    }
  }

  const epoch = new Date(0);
  return [...totals.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([itemId, count]) => ({ itemId, count, firstAt: epoch }));
}

/**
 * Read a profile's wardrobe across `wallets`: live ERC-1155 `balanceOfBatch` when `Cosmetics` is
 * deployed on this network, or the Postgres `Purchased`-indexed wardrobe on older deployments.
 * Throws on RPC/DB error so callers never guess "owns nothing".
 */
export async function readWardrobe(
  wallets: readonly string[],
  meta?: ReadonlyMap<number, ItemMeta>,
): Promise<OwnedItem[]> {
  const shop = shopAddress();
  if (!shop || wallets.length === 0) return [];
  const cosmetics = cosmeticsAddress();
  if (!cosmetics) return wardrobeOf(NETWORK.id, shop, wallets);

  const client = getPublicClient();
  const [rawCount, resolvedMeta] = await Promise.all([
    client.readContract({ address: shop, abi: shopAbi, functionName: "itemCount" }),
    meta ? Promise.resolve(meta) : itemMetadata(NETWORK.id, shop).catch(() => new Map<number, ItemMeta>()),
  ]);
  const n = Math.min(Number(rawCount), MAX_ITEMS_READ);
  const idSet = new Set<number>();
  for (let i = 1; i <= n; i++) idSet.add(i);
  for (const id of resolvedMeta.keys()) if (id > 0) idSet.add(id);
  for (const id of GIFT_COSMETICS.keys()) idSet.add(id);
  return readCosmeticsBalances(cosmetics, [...idSet], wallets);
}

/**
 * Read gift-only ERC-1155 card faces held by `wallets` directly from `Cosmetics` (independent of
 * whether the Shop UI is enabled). Returns an empty set when no `Cosmetics` contract is deployed;
 * throws on RPC outage so callers treat gifts as unknown rather than "none".
 */
export async function readGiftCosmeticScenes(wallets: readonly string[]): Promise<Set<SceneId>> {
  const cosmetics = cosmeticsAddress();
  if (!cosmetics || wallets.length === 0 || GIFT_COSMETICS.size === 0) return new Set();
  const owned = await readCosmeticsBalances(cosmetics, [...GIFT_COSMETICS.keys()], wallets);
  return giftedCosmeticScenes(new Map(owned.map((o) => [o.itemId, o.count])));
}
