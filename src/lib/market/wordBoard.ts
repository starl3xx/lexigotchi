/**
 * The words for sale on the Market, as they can be bought NOW (decisions.md #18): moved here from
 * `/api/swap/words` so the board the Market shows and the wishlist's "NIGHT is for sale" alert
 * (lib/notify/wishes, decisions.md #92) read one rule. A listing shows while its order can still
 * fill (not filled, cancelled, expired, or superseded by a counter bump), its seller still holds
 * the word, unstaked and approved, and it is the same claim it was. Spent rows are pruned as they
 * are found. Kept 8 s, so a burst of readers reads the chain once.
 */
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { wordListings } from "@/lib/db/schema";
import { getPublicClient } from "@/lib/onchain/reads";
import { SEAPORT, seaportAbi } from "@/lib/onchain/seaport";
import { addressOf, wordTokenAddress } from "@/lib/onchain/addresses";
import { prestigeAbi, stakingAbi, wordsAbi } from "@/lib/onchain/abis";
import type { SeaportOrder } from "@/lib/onchain/wordSale";
import { lastWordSales } from "@/lib/db/market";
import { NETWORK } from "@/lib/onchain/network";

export type Row = typeof wordListings.$inferSelect;
type Status = readonly [boolean, boolean, bigint, bigint]; // isValidated, isCancelled, totalFilled, totalSize

/** Rows whose order can never fill again: filled, cancelled, expired, or superseded by a counter bump. */
export function spent(row: Row, status: Status | undefined, counter: bigint | undefined, now: number): boolean {
  const o = JSON.parse(row.orderJson) as SeaportOrder;
  if (!status) return false; // couldn't read: keep, decide next time
  const [, cancelled, filled] = status;
  return cancelled || filled > 0n || Number(o.endTime) <= now || (counter !== undefined && counter !== BigInt(o.counter));
}

export async function readStatus(rows: Row[]) {
  const client = getPublicClient();
  const makers = [...new Set(rows.map((r) => r.maker))] as `0x${string}`[];
  const [status, counters] = await Promise.all([
    client.multicall({
      allowFailure: true,
      contracts: rows.map((r) => ({
        address: SEAPORT, abi: seaportAbi, functionName: "getOrderStatus" as const, args: [r.orderHash as `0x${string}`],
      })),
    }),
    client.multicall({
      allowFailure: true,
      contracts: makers.map((m) => ({ address: SEAPORT, abi: seaportAbi, functionName: "getCounter" as const, args: [m] })),
    }),
  ]);
  const counterOf = new Map(makers.map((m, i) => [m, counters[i].status === "success" ? (counters[i].result as bigint) : undefined]));
  return rows.map((r, i) => ({
    status: status[i].status === "success" ? (status[i].result as unknown as Status) : undefined,
    counter: counterOf.get(r.maker as `0x${string}`),
  }));
}

const MAX_ROWS = 1_500;
const BOARD_TTL_MS = 8_000;
/** One word for sale, as the board serves it. */
export interface BoardListing {
  maker: string;
  word: string;
  tokenId: string;
  priceWei: string;
  orderHash: string;
  upper: boolean[];
  prestigeLevel: number;
  prestigePity: number;
  lastFedAt: number;
  listedAt: string;
  lastSale?: { price: number; at: number };
}

let board: { at: number; listings: BoardListing[]; makers: string[] } | null = null;

const WEI = 10n ** 18n;
const same = (a: string | undefined, b: string) => (a ?? "").toLowerCase() === b.toLowerCase();

/** Signed for these contracts? A shared database may hold another network's rows: never shown, never pruned. */
export function ours(o: SeaportOrder): boolean {
  return same(o.offer?.[0]?.token, addressOf("words")) && same(o.consideration?.[1]?.recipient, addressOf("saleFees")) && same(o.consideration?.[0]?.token, wordTokenAddress());
}

async function readBoard(now: number): Promise<{ at: number; listings: BoardListing[]; makers: string[] }> {
  if (board && Date.now() - board.at < BOARD_TTL_MS) return board;
  const db = getDb();
  const all = await db.select().from(wordListings).orderBy(desc(wordListings.createdAt)).limit(MAX_ROWS);
  const rows = all.filter((r) => ours(JSON.parse(r.orderJson) as SeaportOrder));
  if (rows.length === 0) return (board = { at: Date.now(), listings: [], makers: [] });
  const states = await readStatus(rows);
  const open: Row[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (spent(rows[i], states[i].status, states[i].counter, now)) {
      await db.delete(wordListings).where(eq(wordListings.id, rows[i].id));
    } else {
      open.push(rows[i]);
    }
  }
  if (open.length === 0) return (board = { at: Date.now(), listings: [], makers: [] });

  // The word's state, live: a listing's snapshot could be days old.
  const words = addressOf("words");
  const staking = addressOf("staking");
  const prestige = addressOf("prestige");
  const makers = [...new Set(open.map((r) => r.maker))] as `0x${string}`[];
  const client = getPublicClient();
  const PER = 11;
  const [detail, alls, lastSales] = await Promise.all([
    client.multicall({
      allowFailure: true,
      batchSize: 8_192,
      contracts: open.flatMap((r) => {
        const id = BigInt(r.tokenId);
        return [
          { address: words, abi: wordsAbi, functionName: "ownerOf" as const, args: [id] },
          { address: words, abi: wordsAbi, functionName: "getApproved" as const, args: [id] },
          { address: words, abi: wordsAbi, functionName: "claimedAt" as const, args: [id] },
          { address: words, abi: wordsAbi, functionName: "prestigeLevel" as const, args: [id] },
          { address: prestige, abi: prestigeAbi, functionName: "prestigePity" as const, args: [id] },
          { address: staking, abi: stakingAbi, functionName: "lastFed" as const, args: [id] },
          ...Array.from({ length: 5 }, (_, pos) => ({
            address: words, abi: wordsAbi, functionName: "escrowLetter" as const, args: [id, pos] as const,
          })),
        ];
      }),
    }),
    client.multicall({
      allowFailure: true,
      contracts: makers.map((m) => ({ address: words, abi: wordsAbi, functionName: "isApprovedForAll" as const, args: [m, SEAPORT] })),
    }),
    // A word's last sale is a reference beside its price; without the sales table there is none.
    lastWordSales(NETWORK.id, [...new Set(open.map((r) => r.word))]).catch(() => new Map<string, { priceWei: string; soldAt: Date }>()),
  ]);
  const allOf = new Map(makers.map((m, i) => [m, alls[i].status === "success" && alls[i].result === true]));

  const listings: BoardListing[] = [];
  for (let i = 0; i < open.length; i++) {
    const r = open[i];
    const d = detail.slice(i * PER, i * PER + PER);
    const ok = (k: number) => d[k].status === "success";
    const owner = ok(0) ? String(d[0].result).toLowerCase() : null;
    const approved = (ok(1) && String(d[1].result).toLowerCase() === SEAPORT.toLowerCase()) || allOf.get(r.maker as `0x${string}`) === true;
    const claimedAt = ok(2) ? Number(d[2].result) : -1;
    // Fillable now: the seller still holds it, unstaked, approved, and it's the same claim it was.
    if (owner !== r.maker || !approved || claimedAt !== r.claimedAt) continue;
    const lastFedRaw = ok(5) ? Number(d[5].result) : 0;
    const lastFedAt = lastFedRaw < claimedAt ? 0 : lastFedRaw;
    const last = lastSales.get(r.word);
    listings.push({
      maker: r.maker,
      word: r.word,
      tokenId: r.tokenId,
      priceWei: r.priceWei,
      orderHash: r.orderHash,
      upper: Array.from({ length: 5 }, (_, pos) => {
        const e = d[6 + pos];
        return e.status === "success" ? Boolean((e.result as unknown as readonly [number, boolean])[1]) : false;
      }),
      prestigeLevel: ok(3) ? Number(d[3].result) : 0,
      prestigePity: ok(4) ? Number(d[4].result) : 0,
      lastFedAt,
      listedAt: r.createdAt.toISOString(),
      lastSale: last ? { price: Number(BigInt(last.priceWei) / WEI), at: last.soldAt.getTime() } : undefined,
    });
  }
  return (board = { at: Date.now(), listings, makers: [...new Set(listings.map((l) => l.maker))] });
}

/** The board as it can be bought now (see the top); `now` in seconds. */
export const readWordBoard = (now: number) => readBoard(now);
/** Forget the kept board: after a purchase, a cancel, or a new listing. */
export function forgetWordBoard() {
  board = null;
}
/** How old the kept board is, in ms (Infinity with none). */
export const wordBoardAge = (): number => (board ? Date.now() - board.at : Infinity);
