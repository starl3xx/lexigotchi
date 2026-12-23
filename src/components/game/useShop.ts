"use client";
/**
 * What the Shop sells and what the player has bought (decisions.md #22, #41, #42), read once for
 * the page: the Shop's screen, the face picker, every word's face, and the cases share these reads.
 *
 * Both are silent where there is no Shop to ask (the switch is off, or the practice game, which
 * has no chain): their `data` stays undefined, and a caller must treat that as "not known", never
 * as "nothing bought". A wardrobe that answers with an error is `null`, for the same reason.
 */
import { useCallback, useMemo } from "react";
import { useMutation, useMutationState, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { erc20Abi } from "@/lib/onchain/abis";
import { shopAddress, usdcAddress } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { getPublicClient } from "@/lib/onchain/reads";
import { caseSale, casesBought, casesState, isCaseItem, type CaseFee, type CasesState } from "@/lib/shop/cases";
import { readCaseFee } from "@/lib/shop/caseFee";
import { itemFeesAddress } from "@/lib/onchain/addresses";
import { shopEnabled } from "@/lib/shop/config";
import { SHOP_BUY_LABEL } from "@/lib/shop/buy";
import { buyOffer, type BuyOffer } from "@/lib/shop/offer";
import { availability, edition, shopCards, type Availability, type ItemMeta, type RegistryItem, type ShopCard } from "@/lib/shop/rules";
import { boughtScenes, sceneOfItem, sceneSale, scenesOnSale } from "@/lib/shop/scenes";
import { SCENE_IDS, type SceneId } from "@/lib/scenes";
import { useGame, type ShopBuyRequest } from "./state";
import { usePlayerWallets } from "./usePlayerWallets";

interface ShopJson {
  ok: boolean;
  revenueBps?: number;
  paused?: boolean;
  metaKnown?: boolean;
  items?: (Omit<RegistryItem, "priceUsdc"> & { priceUsdc: string; meta: ItemMeta | null })[];
}
export type ShopItem = RegistryItem & { meta: ItemMeta | null };
export interface ShopRegistry {
  paused: boolean;
  revenueBps: number;
  /** False when the server couldn't read what the items are (every `meta` is null then): what an
   *  item is, and so what the player owns, is not known. */
  metaKnown: boolean;
  items: ShopItem[];
}

/** The Shop's items, with what each is. Null when the Shop didn't answer. */
export function useShopRegistry() {
  const { state } = useGame();
  return useQuery({
    queryKey: ["shop", "registry"],
    enabled: state.chainBacked && shopEnabled(),
    staleTime: 15_000,
    queryFn: async (): Promise<ShopRegistry | null> => {
      const r = await fetch("/api/shop");
      const d = (await r.json().catch(() => null)) as ShopJson | null;
      if (!r.ok || !d?.ok) return null;
      return {
        paused: d.paused === true,
        revenueBps: d.revenueBps ?? 8_000,
        metaKnown: d.metaKnown !== false,
        items: (d.items ?? []).map((it) => ({ ...it, priceUsdc: BigInt(it.priceUsdc) })),
      };
    },
  });
}

/**
 * Seed a freshly bought Shop item into any loaded wardrobe cache right away so `useShopScenes` /
 * `useWordScene` recognizes the new face immediately (before the background wardrobe refetch
 * returns). Leaves `null` / `undefined` ("unknown") entries untouched.
 */
export function recordBoughtItemInCache(qc: QueryClient, itemId: number) {
  qc.setQueriesData<Map<number, number> | null>({ queryKey: ["shop", "wardrobe"] }, (prev) => {
    if (!(prev instanceof Map)) return prev;
    const next = new Map(prev);
    next.set(itemId, (next.get(itemId) ?? 0) + 1);
    return next;
  });
}

/**
 * Seed an opened airmail gift face into any loaded gifts cache right away so equipping it from
 * the gift celebration never flashes the stock card while the background gifts refetch is in
 * flight. Leaves `null` / `undefined` ("unknown") entries untouched.
 */
export function recordGiftedFaceInCache(qc: QueryClient, face: SceneId) {
  qc.setQueriesData<ReadonlySet<SceneId> | null>({ queryKey: ["gifts"] }, (prev) => {
    if (!(prev instanceof Set) || prev.has(face)) return prev;
    const next = new Set(prev);
    next.add(face);
    return next;
  });
}

/** What the player's profile has bought: item id → how many. Null when the wardrobe didn't answer. */
export function useWardrobe() {
  const { state } = useGame();
  const wallets = usePlayerWallets();
  return useQuery({
    queryKey: ["shop", "wardrobe", wallets.join(",")],
    enabled: state.chainBacked && shopEnabled() && wallets.length > 0,
    staleTime: 15_000,
    queryFn: async (): Promise<Map<number, number> | null> => {
      const r = await fetch(`/api/shop/wardrobe?wallets=${wallets.join(",")}`);
      const d = (await r.json().catch(() => null)) as { ok: boolean; items?: { itemId: number; count: number }[] } | null;
      if (!r.ok || !d?.ok) return null;
      return new Map((d.items ?? []).map((i) => [i.itemId, i.count]));
    },
  });
}

/**
 * The card faces the player's profile was given as gifts (decisions.md #77, part 4; /api/inbox/gifts).
 * Null when the read failed: what they have is then unknown, never "none".
 */
export function useGiftedFaces() {
  const { state } = useGame();
  const wallets = usePlayerWallets();
  return useQuery({
    queryKey: ["gifts", NETWORK.id, wallets.join(",")],
    enabled: state.chainBacked && wallets.length > 0,
    staleTime: 60_000,
    queryFn: async (): Promise<ReadonlySet<SceneId> | null> => {
      const r = await fetch(`/api/inbox/gifts?wallets=${wallets.join(",")}`);
      const d = (await r.json().catch(() => null)) as { ok?: boolean; faces?: unknown } | null;
      if (!r.ok || !d?.ok || !Array.isArray(d.faces)) return null;
      return new Set(d.faces.filter((f): f is SceneId => (SCENE_IDS as readonly string[]).includes(f as string)));
    },
  });
}

const NO_SCENES: ReadonlySet<SceneId> = new Set();
const NOTHING_BOUGHT: ReadonlyMap<number, number> = new Map();
const NONE_ON_SALE: ReadonlyMap<SceneId, ShopItem> = new Map();

/**
 * The faces this player's profile HAS on a record, and the Shop's faces on sale (lib/shop/scenes
 * says what grants a Shop face):
 * - `bought`: the faces their profile has, as far as a positive answer says: a Shop face bought, or
 *   ANY face given as a gift (decisions.md #77, part 4; `useGiftedFaces`). A gift can be of a Shop
 *   face, of the gift-only face (lib/scenes GIFT_SCENES: Holidays 2026), or of a face that now
 *   opens by words (the Bookshelf, which the console could give while it was the Shop's): a gift
 *   is a gift, so each is theirs. A gifted face is never offered for sale (lib/inbox/gifts gives a
 *   Shop face only while the Shop doesn't list it), and it is "have" wherever Buy is asked.
 * - `known`: whether that whole answer is in, the wardrobe AND the gifts. While it isn't (still
 *   loading, a failed read, the Shop switched off), a word's saved pick of a Shop face keeps
 *   showing: taking a paid face off a buyer's card because a read failed would be the worse
 *   mistake (the words count treats "unknown" the same way). The picker offers a Shop face only on
 *   a positive answer, and offers one FOR SALE only when `known` (lib/shop/scenes,
 *   shopSceneOffer): `onSale` can be in before the wardrobe is, and a face the player owns must
 *   never be sold to them again.
 * - `giftsKnown`: whether the gifts alone are in. The gift-only face asks this and never `known`:
 *   the Shop has no say in a face it can't sell, and on a network with no Shop `known` is never
 *   true.
 * - `onSale`: the Shop faces that can be bought now, each with its item.
 * The practice game has no Shop and no mail: nothing bought, nothing given, nothing on sale, and
 * all of that is known.
 */
export interface ShopScenes {
  bought: ReadonlySet<SceneId>;
  known: boolean;
  giftsKnown: boolean;
  onSale: ReadonlyMap<SceneId, ShopItem>;
}

export function useShopScenes(): ShopScenes {
  const { state } = useGame();
  const registry = useShopRegistry().data;
  const read = useWardrobe().data;
  const giftRead = useGiftedFaces().data;
  // With no wallet there is no wardrobe to read, and nothing bought or given: that is an answer.
  const noWallet = usePlayerWallets().length === 0;
  const wardrobe = noWallet ? NOTHING_BOUGHT : read;
  const gifted = noWallet ? NO_SCENES : giftRead;
  return useMemo(() => shopScenesFrom({ chainBacked: state.chainBacked, registry, wardrobe, gifted }), [state.chainBacked, registry, wardrobe, gifted]);
}

/**
 * The rule behind `useShopScenes`, pure, so it is tested with each read loading, empty, and failed.
 * `wardrobe` and `gifted` are undefined while loading and null when the read failed; `registry` is
 * undefined until it answers.
 */
export function shopScenesFrom(a: {
  chainBacked: boolean;
  registry: { items: readonly ShopItem[]; metaKnown: boolean; paused: boolean } | null | undefined;
  wardrobe: ReadonlyMap<number, number> | null | undefined;
  gifted: ReadonlySet<SceneId> | null | undefined;
}): ShopScenes {
  if (!a.chainBacked) return { bought: NO_SCENES, known: true, giftsKnown: true, onSale: NONE_ON_SALE };
  // What was given counts whatever the Shop says (a gift needs no Shop); unknown while it loads or failed.
  const given = a.gifted ?? NO_SCENES;
  const giftsKnown = a.gifted != null;
  const registry = a.registry;
  // No registry, or one that couldn't say what its items are: nothing is known, and nothing is
  // offered (an item whose row couldn't be read looks like "not a scene").
  if (!registry || !registry.metaKnown) return { bought: given, known: false, giftsKnown, onSale: NONE_ON_SALE };
  const metaOf = (id: number) => registry.items.find((it) => it.id === id)?.meta ?? null;
  const onSale = registry.paused ? NONE_ON_SALE : (scenesOnSale(registry.items, metaOf, Math.floor(Date.now() / 1000)) as Map<SceneId, ShopItem>);
  if (!a.wardrobe) return { bought: given, known: false, giftsKnown, onSale };
  // known only when the gifts are too: a saved gifted face keeps showing while they can't be read
  return { bought: new Set([...boughtScenes(a.wardrobe, metaOf), ...given]), known: giftsKnown, giftsKnown, onSale };
}

const NO_CASES: ReadonlyMap<string, number> = new Map();
/** The profile session's header (lib/profile/session.ts, a server module: named again here). */
const SESSION_HEADER = "x-lexigotchi-session";

export interface WordCases extends CasesState<ShopItem> {
  /** The words that show a case (`shown`, under the name a card asks by) and when each went in (ms). */
  cased: ReadonlyMap<string, number>;
  /** The Shop's case items, by id (empty while the Shop's items aren't known). */
  caseItemIds: readonly number[];
  /**
   * Put a word in a case, or take it out, under the profile session's token. "no_case": the profile
   * holds no case; "not_paid": none of its wallets has paid this word's fee (decisions.md #90).
   */
  set: (word: string, on: boolean, token: string) => Promise<"ok" | "no_case" | "not_paid" | "no_session" | "failed">;
}

/**
 * The player's cases (decisions.md #42, #90; lib/shop/cases says what a case is, that it is bought
 * once and each word it goes on costs a one-time fee, and how the three reads here are put
 * together: `casesState`).
 *
 * - **Which words are in a case is the server's answer** (`/api/cases`), and nothing here adds to
 *   it: the server checks the case and the fee before a word goes in. It is read wherever this
 *   network has a Shop, even while the Shop is switched off: a buyer's words keep their cases.
 * - **A read that is missing is never read as zero.** While the list is loading or failed, no word
 *   shows a case and nothing is offered; while the count isn't known (the wardrobe, or a Shop that
 *   couldn't say what its items are), every listed word keeps its case and no word is offered one.
 * The practice game has no Shop: no cases, and that is known.
 */
export function useWordCases(): WordCases {
  const { state } = useGame();
  const wallets = usePlayerWallets();
  const qc = useQueryClient();
  const registry = useShopRegistry().data;
  const wardrobe = useWardrobe().data;
  const key = wallets.join(",");
  const list = useQuery({
    queryKey: ["shop", "cases", key],
    enabled: state.chainBacked && !!shopAddress() && wallets.length > 0,
    staleTime: 60_000,
    queryFn: async (): Promise<Map<string, number> | null> => {
      const r = await fetch(`/api/cases?wallets=${key}`);
      const d = (await r.json().catch(() => null)) as { ok: boolean; cases?: { word: string; since: number }[] } | null;
      if (!r.ok || !d?.ok) return null;
      // a profile's cases repeat for each of its wallets named: one entry a word, the oldest
      const out = new Map<string, number>();
      for (const c of d.cases ?? []) out.set(c.word, Math.min(c.since, out.get(c.word) ?? Infinity));
      return out;
    },
  });
  const set = useCallback<WordCases["set"]>(
    async (word, on, token) => {
      const r = await fetch("/api/cases", {
        method: "PUT",
        headers: { "content-type": "application/json", [SESSION_HEADER]: token },
        body: JSON.stringify({ word, on }),
      }).catch(() => null);
      if (r?.status === 401) return "no_session";
      if (r?.status === 409) {
        const d = (await r.json().catch(() => null)) as { error?: string } | null;
        return d?.error === "not_paid" ? "not_paid" : "no_case";
      }
      if (!r?.ok) return "failed";
      // show it at once, then read the server's own list again
      qc.setQueryData<Map<string, number> | null>(["shop", "cases", key], (had) => {
        const next = new Map(had ?? []);
        if (on) next.set(word, next.get(word) ?? Date.now());
        else next.delete(word);
        return next;
      });
      void qc.invalidateQueries({ queryKey: ["shop", "cases"] });
      return "ok";
    },
    [qc, key],
  );

  const listed = list.data;
  return useMemo(() => {
    // The practice game: no cases, nothing to buy, and all of that known.
    const known = state.chainBacked
      ? casesState({ list: listed, shop: registry, wardrobe, nowSec: Math.floor(Date.now() / 1000) })
      : { held: NO_CASES, shown: NO_CASES, bought: 0, left: 0, onSale: null };
    const caseItemIds = (registry?.metaKnown ? registry.items : []).filter((it) => isCaseItem(it.meta)).map((it) => it.id);
    return { ...known, cased: known.shown, caseItemIds, set };
  }, [state.chainBacked, registry, wardrobe, listed, set]);
}

/**
 * One word's case fee (decisions.md #90; lib/shop/caseFee): paid by one of the player's wallets, or
 * the fee to pay. `undefined` while loading, `null` when it is unknown or there is no fee to pay:
 * the Case button offers nothing then. Read only while `enabled` (the Case panel is open), and
 * read again after a payment (its query key starts `["shop", "caseFee"]`).
 */
export function useCaseFee(word: string, caseItemIds: readonly number[], enabled: boolean): CaseFee | null | undefined {
  const { state } = useGame();
  const wallets = usePlayerWallets();
  const ids = caseItemIds.join(",");
  return useQuery({
    queryKey: ["shop", "caseFee", word, ids, wallets.join(",")],
    enabled: enabled && state.chainBacked && !!itemFeesAddress() && caseItemIds.length > 0 && wallets.length > 0,
    staleTime: 15_000,
    // a failed read is unknown: null, never "not paid"
    queryFn: () => readCaseFee({ caseItemIds, word, wallets }).catch(() => null),
  }).data;
}

/** The connected wallet's USDC (6-decimal units): one read for the Shop's screen and an item's view. */
export function useUsdcBalance() {
  const { address } = useAccount();
  const usdc = usdcAddress();
  return useQuery({
    queryKey: ["shop", "usdc", address],
    enabled: !!address && !!usdc,
    staleTime: 10_000,
    queryFn: async () =>
      (await getPublicClient().readContract({ address: usdc!, abi: erc20Abi, functionName: "balanceOf", args: [address!] })) as bigint,
  });
}

const BUY_KEY = ["shop", "buy"] as const;

/**
 * Buy a thing from the Shop, from wherever it is shown. `buyingId` is the item being bought NOW,
 * known to every Buy on the page: an item's card and its own view both show one, the view is a
 * sheet that can be closed mid-purchase, and the card behind it must not offer a second Buy then.
 * (The action gate would refuse the second send; the button should not offer it.) What the Shop
 * and the player hold is read again when the purchase settles, even if its sheet has gone.
 *
 * **In flight means the action gate says so** (`g.busy`, lib/onchain/actionGate), never the
 * purchase's own promise alone. A wallet that never answers leaves that promise pending for
 * good; the player presses Hide on the status pill, which releases the gate, and Buy must be
 * live again then. Counting the pending promise by itself left every Buy disabled until a reload.
 * The promise only says WHICH item (the newest one started).
 */
export function useShopBuy(): { buyingId: number | null; buy: (item: ShopBuyRequest) => Promise<boolean> } {
  const g = useGame();
  const qc = useQueryClient();
  const inFlight = useMutationState({
    filters: { mutationKey: BUY_KEY, status: "pending" },
    select: (m) => (m.state.variables as ShopBuyRequest | undefined)?.id ?? null,
  });
  const { mutateAsync } = useMutation({
    mutationKey: BUY_KEY,
    // A purchase runs AT THE TAP or not at all. By default a mutation waits while the browser is
    // offline and runs when the network returns: a tap made offline showed nothing, and seconds
    // after the network came back the wallet was asked to pay, with no new tap (seen in review).
    // "always" runs it at once, as the direct call did: offline, its first read fails and says so.
    networkMode: "always",
    retry: false,
    mutationFn: (item: ShopBuyRequest) => g.buyShopItem(item),
    onSettled: (ok) => {
      if (ok) {
        void qc.invalidateQueries({ queryKey: ["shop", "wardrobe"] });
        void qc.invalidateQueries({ queryKey: ["shop", "registry"] });
      }
      void qc.invalidateQueries({ queryKey: ["shop", "usdc"] });
    },
  });
  const { toast } = g;
  // The purchase says for itself how it ended (a toast for each outcome it knows). What it can't
  // say is that it never got going: its first read threw (offline, or the RPC didn't answer).
  // That used to be silent: a tap on Buy with nothing after it.
  const buy = useCallback(
    (item: ShopBuyRequest) =>
      mutateAsync(item).catch(() => {
        toast("Couldn’t reach the Shop. Check your connection and try again.", "bad");
        return false;
      }),
    [mutateAsync, toast],
  );
  const buying = g.busy?.label === SHOP_BUY_LABEL;
  const started = inFlight.filter((id): id is number => id !== null);
  return { buyingId: buying ? (started.at(-1) ?? null) : null, buy };
}

/** One shown item, as this player sees it: what it is, what they have, and what the Shop offers. */
export interface ItemAbout {
  name: string;
  status: Availability;
  /** How many of this item the profile's wardrobe holds, as far as it has answered. */
  owned: number;
  /** They have it: this item in their wardrobe, or (a card face) the face from any item. */
  have: boolean;
  /** The card face it is, or null. */
  scene: SceneId | null;
  isCase: boolean;
  limited: { made: number; left: number } | null;
  offer: BuyOffer;
}

/**
 * The Shop as this player sees it: the shown items, whether the Shop could say what they are, and
 * each item's `about`. One place for the Shop's screen and an item's view (sheets/ShopItemSheet),
 * so a card and the view it opens can never say different things about the same item.
 *
 * `known` is false with no answer, or one that couldn't say what the items are (`metaKnown`):
 * nothing is listed then. Listing would show a real item as the test network's placeholder, and
 * sell a face to someone who has it (decisions.md #41).
 */
export function useShopView() {
  const { address } = useAccount();
  // the wallets the wardrobe is read for: a linked wallet counts with none connected
  const wallets = usePlayerWallets();
  const shopQ = useShopRegistry();
  const wardrobeQ = useWardrobe();
  const scenes = useShopScenes();
  // the gifts are part of "what they have" (useShopScenes): while that read is on its way, a face is "checking", never "unknown"
  const giftsQ = useGiftedFaces();
  const balanceQ = useUsdcBalance();
  const testnet = NETWORK.isTestnet;
  const shop = shopQ.data;
  const balance = balanceQ.data;
  const paused = shop?.paused === true;
  const now = Math.floor(Date.now() / 1000);
  const cards = useMemo(() => {
    const items = shop?.items ?? [];
    const meta = new Map(items.map((it) => [it.id, it.meta]));
    return shopCards(items, (id) => meta.get(id) ?? null, testnet);
  }, [shop, testnet]);
  const checking = wardrobeQ.isLoading || shopQ.isLoading || giftsQ.isLoading;
  const wardrobe = wardrobeQ.data;
  // How many cases the profile holds, across every item that sells one, or null while unknown.
  const casesHeld = useMemo(() => {
    if (!shop?.metaKnown || !wardrobe) return null;
    const meta = new Map(shop.items.map((it) => [it.id, it.meta]));
    return casesBought(wardrobe, (id) => meta.get(id) ?? null);
  }, [shop, wardrobe]);

  const about = (card: ShopCard): ItemAbout => {
    const status = availability(card.item, now);
    const owned = wardrobe?.get(card.item.id) ?? 0;
    const scene = card.kind === "item" ? sceneOfItem(card.meta) : null;
    // A face is bought once: a second one gets the player nothing. So it is sold only on a
    // positive "you don't have it" (lib/shop/scenes, sceneSale), from the wardrobe AND from every
    // item that sells this face, not this item alone. A case is bought once too (decisions.md #90:
    // one case goes on any number of words), counted across every item that sells one.
    const isCase = card.kind === "item" && isCaseItem(card.meta);
    const sale = scene
      ? sceneSale({ known: scenes.known, bought: scenes.bought.has(scene), checking })
      : isCase
        ? caseSale({ held: casesHeld, checking, wallets: wallets.length })
        : "sell";
    return {
      name: card.kind === "item" ? card.meta.name : card.name,
      status,
      owned,
      have: owned > 0 || sale === "have",
      scene,
      isCase,
      limited: edition(card.item),
      offer: buyOffer({ sale, status, wallet: !!address, paused, short: balance !== undefined && balance < card.item.priceUsdc }),
    };
  };

  return {
    loading: shopQ.isLoading,
    known: !!shop && shop.metaKnown,
    paused,
    cards,
    about,
    now,
    /** The connected wallet's USDC; undefined with no wallet or before the read. */
    balance,
    refetchBalance: balanceQ.refetch,
    wallet: !!address,
    testnet,
    /** The share of a purchase that buys $WORD for the Rewards Pool, in percent. */
    poolPct: Math.round((10_000 - (shop?.revenueBps ?? 8_000)) / 100),
  };
}
