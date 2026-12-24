/**
 * Gift a card face from the console (the owner, 2026-12-22: "send card faces (including from the
 * Shop and bonus ones like Holidays) to a wallet or list of wallet addresses"; the Shop tab's card).
 *
 * A gift is `Cosmetics.mintGift(address[], id)`: the same token a Shop purchase mints, so the game
 * finds it the same way (lib/shop/onchainWardrobe) and a player who has it sees no Buy. That is why
 * a face that is ON SALE may be given here and not from the mailbox (lib/inbox/gifts), whose gift is
 * a database row the Shop knows nothing about.
 *
 * `mintGift` checks nothing: it mints a second copy to a wallet that has one, and ONE wallet that
 * can't take the token (a contract with no ERC-1155 receiver) reverts everyone's. So a list is
 * checked first (`checkGift`), and only a wallet with a clean answer is sent anything.
 *
 * A list may name players too (the owner, 2026-12-23: "so much nicer if I could just type a player's
 * name"): `resolveRecipients` turns each name into the wallet that player plays from. A gift can't be
 * taken back, so a name is used only when it is exactly one player's; nothing is guessed.
 */
import { BaseError, encodeFunctionData, ExecutionRevertedError, isAddress, zeroAddress } from "viem";
import { cosmeticsAbi } from "@/lib/onchain/abis";
import { GIFT_COSMETICS } from "@/lib/cosmeticMetadata";
import { sceneOfItem } from "@/lib/shop/scenes";
import type { ItemMeta } from "@/lib/shop/rules";
import { CONTRACT_BY_KEY } from "./contracts";
import type { PlayerGroup } from "./playerRows";
import { buildIntent, type TxIntent } from "./tx";

/** Wallets in one transaction (the run sheet's batch size, rehearsed on a fork). */
export const GIFT_BATCH = 100;
/** Wallets in one check. More is a mistake in the paste, or a drop that wants its own script. */
export const GIFT_MAX = 500;

export interface GiftChoice {
  /** The token id: the Shop item's own id, or a bonus face's (1001 and up). */
  id: number;
  name: string;
  from: "bonus" | "shop";
  /** A limited edition's size (0: no limit). A gift is not a sale, so it never counts toward it. */
  maxSupply: number;
}

/** A Shop item as `/api/admin/shop` lists it; the name, kind, and art are null with no `shop_items` row. */
export interface GiftItem {
  id: number;
  maxSupply: number;
  name: string | null;
  kind: string | null;
  art: string | null;
}

/** Every face that is a token: the bonus ones first, then each Shop item that is a card face. */
export function giftChoices(items: readonly GiftItem[]): GiftChoice[] {
  return [
    ...[...GIFT_COSMETICS].map(([id, g]) => ({ id, name: g.name, from: "bonus" as const, maxSupply: 0 })),
    ...items.flatMap((it) =>
      it.name && it.kind && sceneOfItem({ name: it.name, kind: it.kind, art: it.art } as ItemMeta)
        ? [{ id: it.id, name: it.name, from: "shop" as const, maxSupply: it.maxSupply }]
        : [],
    ),
  ];
}

/** What stands between two entries of a list. */
const BETWEEN = /[\s,;"'[\]]/;
const partsOf = (text: string) => text.split(BETWEEN).filter(Boolean);

/**
 * The wallets in a paste: one a line, or separated by commas or spaces, or a JSON list. Lowercase,
 * each once. `bad` holds what isn't a wallet address, including one whose capitals don't match its
 * checksum (a mistyped character) and the zero address.
 */
export function parseRecipients(text: string): { wallets: `0x${string}`[]; repeats: number; bad: string[] } {
  const parts = partsOf(text);
  const wallets = new Set<`0x${string}`>();
  const bad: string[] = [];
  let repeats = 0;
  for (const p of parts) {
    const w = p.toLowerCase() as `0x${string}`;
    if (!isAddress(p) || w === zeroAddress) bad.push(p);
    else if (wallets.has(w)) repeats++;
    else wallets.add(w);
  }
  return { wallets: [...wallets], repeats, bad };
}

/** A player as a name search needs one (the Players route's rows). */
export type GiftPlayer = Pick<PlayerGroup, "address" | "name" | "nameSource" | "xUsername" | "pfpUrl" | "mainWallet" | "wallets">;

const bare = (typed: string) => typed.replace(/^@/, "").toLowerCase();
const namesOf = (p: GiftPlayer) => [p.name, p.xUsername].filter((x): x is string => !!x).map((x) => x.toLowerCase());

/** Every player who goes by exactly this name: the one the game shows, or their linked X account. */
export function playersNamed(players: readonly GiftPlayer[], typed: string): GiftPlayer[] {
  const name = bare(typed);
  return name ? players.filter((p) => namesOf(p).includes(name)) : [];
}

/** Players to offer for a name being typed: the exact name, then names that start with it, then the rest. "@" alone offers the latest. */
export function suggestPlayers(players: readonly GiftPlayer[], typed: string, max = 6): GiftPlayer[] {
  const name = bare(typed);
  if (!name && typed !== "@") return [];
  const rank = (p: GiftPlayer) => Math.min(...namesOf(p).map((x) => (x === name ? 0 : x.startsWith(name) ? 1 : x.includes(name) ? 2 : 9)));
  return players
    .map((p) => ({ p, at: rank(p) }))
    .filter((x) => x.at < 9)
    .sort((a, b) => a.at - b.at)
    .slice(0, max)
    .map((x) => x.p);
}

/** The entry of a list the caret is in or at the end of, with where it starts and ends. */
export function entryAt(text: string, caret: number): { typed: string; start: number; end: number } {
  let start = caret;
  let end = caret;
  while (start > 0 && !BETWEEN.test(text[start - 1])) start--;
  while (end < text.length && !BETWEEN.test(text[end])) end++;
  return { typed: text.slice(start, end), start, end };
}

/** One wallet a gift would go to, and whose it is when that is known. */
export interface Recipient {
  wallet: `0x${string}`;
  player: GiftPlayer | null;
}

export interface Recipients {
  to: Recipient[];
  repeats: number;
  /** Not a wallet address, and nothing a player could be called. */
  bad: string[];
  /** Names that can't be used: nobody's, or more than one player's. */
  nobody: string[];
  several: { typed: string; players: GiftPlayer[] }[];
  /** Names, while the players aren't known (`players` null): not looked up, never "nobody". */
  unread: string[];
}

/**
 * The people in a list that holds wallets, names, or both, each PLAYER once: two wallets of one
 * player, or a name and a wallet of theirs, are one gift. A name (any case, "@" or not) goes to that
 * player's main wallet; a pasted wallet is used as it is. Anything as long as a mistyped address
 * stays a bad address, never a name.
 */
export function resolveRecipients(text: string, players: readonly GiftPlayer[] | null): Recipients {
  const out: Recipients = { to: [], repeats: 0, bad: [], nobody: [], several: [], unread: [] };
  const ownerOf = new Map((players ?? []).flatMap((p) => p.wallets.map((w) => [w.address, p] as const)));
  const seen = new Set<string>();
  const add = (wallet: `0x${string}`, player: GiftPlayer | null) => {
    const who = player?.address ?? wallet;
    if (seen.has(who)) return void out.repeats++;
    seen.add(who);
    out.to.push({ wallet, player });
  };
  for (const typed of partsOf(text)) {
    const [wallet] = parseRecipients(typed).wallets;
    if (wallet) add(wallet, ownerOf.get(wallet) ?? null);
    else if (/^0x[0-9a-f]{20,}$/i.test(typed) || !bare(typed)) out.bad.push(typed);
    else if (!players) out.unread.push(typed);
    else {
      const who = playersNamed(players, typed);
      if (who.length === 1) add(who[0].mainWallet as `0x${string}`, who[0]);
      else if (who.length > 1) out.several.push({ typed, players: who });
      else (/^0x/i.test(typed) ? out.bad : out.nobody).push(typed);
    }
  }
  return out;
}

const chunks = <T>(list: readonly T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

export interface GiftCheck {
  /** Holds the face already, or a player whose other linked wallet does: sent nothing. */
  held: string[];
  /** Can't take the token (its contract refuses it): sent nothing. */
  refuses: string[];
  /** Everyone else, in the order pasted. */
  send: `0x${string}`[];
}

/** The two reads the check needs, so it is tested without a chain. */
export interface GiftReader {
  readContract: (a: { address: `0x${string}`; abi: typeof cosmeticsAbi; functionName: "owner" | "balanceOfBatch"; args?: readonly unknown[] }) => Promise<unknown>;
  call: (a: { account: `0x${string}`; to: `0x${string}`; data: `0x${string}` }) => Promise<unknown>;
}

/** Whether a dry run failed because the contract said no. Anything else is a read that failed. */
function isRevert(err: unknown): boolean {
  return err instanceof BaseError && err.walk((e) => e instanceof ExecutionRevertedError) !== null;
}

/**
 * Who on the list has the face, and who can't take it. THROWS when a read fails (never "nobody has
 * it": that would send second copies). Each batch is dry-run from the contract's owner, whoever is
 * connected; only a batch that reverts is asked again wallet by wallet. `alsoOf` gives a known
 * player's other wallets: the game counts a face in any linked wallet as theirs, so one there is enough.
 */
export async function checkGift(
  client: GiftReader,
  a: { cosmetics: `0x${string}`; id: number; wallets: readonly `0x${string}`[]; alsoOf?: ReadonlyMap<string, readonly `0x${string}`[]> },
): Promise<GiftCheck> {
  const { cosmetics, id } = a;
  const owner = (await client.readContract({ address: cosmetics, abi: cosmeticsAbi, functionName: "owner" })) as `0x${string}`;
  const also = (w: string) => a.alsoOf?.get(w) ?? [];
  const has = new Set<string>();
  for (const part of chunks([...new Set(a.wallets.flatMap((w) => [w, ...also(w)]))], GIFT_BATCH)) {
    const balances = (await client.readContract({
      address: cosmetics,
      abi: cosmeticsAbi,
      functionName: "balanceOfBatch",
      args: [part, part.map(() => BigInt(id))],
    })) as readonly bigint[];
    if (balances.length !== part.length) throw new Error("The balances came back incomplete.");
    part.forEach((w, i) => balances[i] > 0n && has.add(w));
  }
  const holds = (w: string) => [w, ...also(w)].some((x) => has.has(x));
  const held = a.wallets.filter(holds);
  const open = a.wallets.filter((w) => !holds(w));
  const takes = async (wallets: readonly `0x${string}`[]): Promise<boolean> => {
    try {
      await client.call({ account: owner, to: cosmetics, data: encodeFunctionData({ abi: cosmeticsAbi, functionName: "mintGift", args: [wallets, BigInt(id)] }) });
      return true;
    } catch (err) {
      if (isRevert(err)) return false;
      throw err;
    }
  };
  const refuses: string[] = [];
  for (const part of chunks(open, GIFT_BATCH)) {
    if (await takes(part)) continue;
    // a few at a time: the RPC limits how fast it is asked
    for (const few of chunks(part, 5)) {
      const ok = await Promise.all(few.map((w) => takes([w])));
      few.forEach((w, i) => !ok[i] && refuses.push(w));
    }
  }
  const no = new Set(refuses);
  return { held, refuses, send: open.filter((w) => !no.has(w)) };
}

/**
 * The send: ONE `mintGift`, for the first hundred of these wallets, or null for nobody. Never several
 * in one batch: a wallet can land the first and fail the second, and sending the batch again would
 * mint second copies. One transaction lands whole or not at all, so trying it again is always safe,
 * and the check after it offers the next hundred.
 */
export function giftIntent(cosmetics: string | null, id: number, wallets: readonly string[]): TxIntent | null {
  if (wallets.length === 0) return null;
  const def = CONTRACT_BY_KEY.cosmetics;
  const fn = def.fns.find((f) => f.fn === "mintGift")!;
  return buildIntent(def, fn, cosmetics, { recipients: `[${wallets.slice(0, GIFT_BATCH).join(",")}]`, id: String(id) });
}
