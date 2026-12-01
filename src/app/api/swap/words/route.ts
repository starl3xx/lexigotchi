import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { getDb } from "@/lib/db/client";
import { wordListings } from "@/lib/db/schema";
import { isMissingTable } from "@/lib/db/profiles";
import { getPublicClient } from "@/lib/onchain/reads";
import { SEAPORT, seaportAbi, orderComponentsArg, orderTypedData } from "@/lib/onchain/seaport";
import { addressOf, isSuiteDeployed, wordTokenAddress } from "@/lib/onchain/addresses";
import { wordsAbi } from "@/lib/onchain/abis";
import { tokenIdOf } from "@/lib/onchain/tokenId";
import { checkWordSaleOrder, type SeaportOrder } from "@/lib/onchain/wordSale";
import { marketFaces } from "@/lib/market/faces";
import { forgetWordBoard, ours, readStatus, readWordBoard, spent, wordBoardAge } from "@/lib/market/wordBoard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Words for sale (decisions.md #18): Seaport orders offering one Word for $WORD, 10% to SaleFees.
 *
 * POST `{ order, signature, word }`: list. The kind comes from the order's content
 * (`checkWordSaleOrder`: the fixed shape and the fee), and unlike the letter board this route also
 * checks the SIGNATURE (a forged listing would put a fake price on someone's word), that the
 * offerer owns the word and approved it to Seaport, and the counter. One live listing per word per
 * seller: an earlier one must be cancelled onchain first (`cancel_first`), so a new price never
 * leaves the old one fillable.
 *
 * GET: what's for sale, each with the word's state read live (its case, prestige, pity, hunger),
 * never from the listing, and what the word last sold for. Spent rows are pruned; rows that can't
 * fill right now are hidden but kept. The whole board is one answer (a word has one owner, so it is
 * never longer than the dictionary), kept in memory for a few seconds, and it carries no orders or
 * signatures, so it stays small.
 * GET `?order=<hash>`: one listing's signed order, to buy or to take off sale.
 * GET `?stale=<maker>:<tokenId>`: that seller's orders for that word that could still fill, for
 * the client to cancel before listing it again.
 */


const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });


export async function POST(req: Request) {
  if (!(await allow("market-list", clientIp(req)))) return json({ ok: false, error: "rate_limited" }, 429);
  if (!isSuiteDeployed()) return json({ ok: false, error: "not_deployed" }, 503);
  const body = (await req.json().catch(() => null)) as { order?: SeaportOrder; signature?: string; word?: string } | null;
  const order = body?.order;
  const signature = body?.signature;
  const word = typeof body?.word === "string" ? body.word.trim().toUpperCase() : "";
  if (!order || typeof signature !== "string" || !/^0x[0-9a-fA-F]+$/.test(signature) || !/^[A-Z]{5}$/.test(word)) {
    return json({ ok: false, error: "bad_request" }, 400);
  }
  const now = Math.floor(Date.now() / 1000);
  const words = addressOf("words");
  const check = checkWordSaleOrder(order, { words, word: wordTokenAddress(), saleFees: addressOf("saleFees"), nowSeconds: now });
  if (!check.ok) return json({ ok: false, error: check.error }, 400);
  if (tokenIdOf(word) !== check.tokenId) return json({ ok: false, error: "bad_word" }, 400);

  const client = getPublicClient();
  const maker = order.offerer.toLowerCase() as `0x${string}`;
  try {
    const signed = await client.verifyTypedData({
      ...orderTypedData(order),
      message: orderComponentsArg(order),
      address: maker,
      signature: signature as `0x${string}`,
    });
    if (!signed) return json({ ok: false, error: "bad_signature" }, 400);

    const id = check.tokenId;
    const [owner, approved, all, counter, claimedAt, orderHash] = await client.multicall({
      allowFailure: true,
      contracts: [
        { address: words, abi: wordsAbi, functionName: "ownerOf", args: [id] },
        { address: words, abi: wordsAbi, functionName: "getApproved", args: [id] },
        { address: words, abi: wordsAbi, functionName: "isApprovedForAll", args: [maker, SEAPORT] },
        { address: SEAPORT, abi: seaportAbi, functionName: "getCounter", args: [maker] },
        { address: words, abi: wordsAbi, functionName: "claimedAt", args: [id] },
        { address: SEAPORT, abi: seaportAbi, functionName: "getOrderHash", args: [orderComponentsArg(order)] },
      ],
    });
    if (owner.status !== "success" || String(owner.result).toLowerCase() !== maker) return json({ ok: false, error: "not_owner" }, 409);
    const isApproved =
      (approved.status === "success" && String(approved.result).toLowerCase() === SEAPORT.toLowerCase()) ||
      (all.status === "success" && all.result === true);
    if (!isApproved) return json({ ok: false, error: "not_approved" }, 409);
    if (counter.status !== "success" || counter.result !== BigInt(order.counter)) return json({ ok: false, error: "bad_counter" }, 409);
    if (claimedAt.status !== "success" || orderHash.status !== "success") return json({ ok: false, error: "try_again" }, 503);

    // One live listing per word per seller: a price change cancels the old one first.
    const db = getDb();
    const earlier = await db
      .select()
      .from(wordListings)
      .where(and(eq(wordListings.maker, maker), eq(wordListings.tokenId, id.toString())));
    const others = earlier.filter((r) => r.orderHash !== orderHash.result);
    if (others.length > 0) {
      const states = await readStatus(others);
      if (others.some((r, i) => !spent(r, states[i].status, states[i].counter, now))) return json({ ok: false, error: "cancel_first" }, 409);
    }

    await db
      .insert(wordListings)
      .values({
        maker,
        tokenId: id.toString(),
        word,
        priceWei: check.priceWei.toString(),
        claimedAt: Number(claimedAt.result),
        orderJson: JSON.stringify(order),
        signature,
        orderHash: orderHash.result as string,
      })
      .onConflictDoNothing();
    forgetWordBoard();
    return json({ ok: true, orderHash: orderHash.result });
  } catch (err) {
    if (isMissingTable(err)) return json({ ok: false, error: "not_configured" }, 503);
    console.error("[words-board] list failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return json({ ok: false, error: "list_failed" }, 502);
  }
}

/** The most rows one board read takes, newest first. Far above the Market's size; a guard, not a page. */

export async function GET(req: Request) {
  if (!(await allow("market-read", clientIp(req)))) return json({ ok: false, error: "rate_limited" }, 429);
  if (!isSuiteDeployed()) return json({ ok: true, listings: [], profiles: {} });
  const now = Math.floor(Date.now() / 1000);
  const url = new URL(req.url);
  const staleArg = url.searchParams.get("stale");
  const orderArg = url.searchParams.get("order");
  try {
    const db = getDb();
    if (orderArg !== null) {
      if (!/^0x[0-9a-fA-F]{64}$/.test(orderArg)) return json({ ok: false, error: "bad_request" }, 400);
      const rows = await db.select().from(wordListings).where(eq(wordListings.orderHash, orderArg.toLowerCase())).limit(1);
      const order = rows[0] ? (JSON.parse(rows[0].orderJson) as SeaportOrder) : null;
      if (!rows[0] || !order || !ours(order)) return json({ ok: false, error: "gone" }, 404);
      const [state] = await readStatus(rows);
      if (spent(rows[0], state.status, state.counter, now)) {
        await db.delete(wordListings).where(eq(wordListings.id, rows[0].id));
        forgetWordBoard();
        return json({ ok: false, error: "gone" }, 404);
      }
      return json({ ok: true, order, signature: rows[0].signature, word: rows[0].word });
    }
    if (staleArg) {
      const [maker, tokenId] = staleArg.toLowerCase().split(":");
      if (!/^0x[0-9a-f]{40}$/.test(maker ?? "") || !/^\d{1,78}$/.test(tokenId ?? "")) return json({ ok: false, error: "bad_request" }, 400);
      const rows = await db.select().from(wordListings).where(and(eq(wordListings.maker, maker), eq(wordListings.tokenId, tokenId)));
      const states = rows.length > 0 ? await readStatus(rows) : [];
      const live = rows.filter((r, i) => !spent(r, states[i].status, states[i].counter, now));
      return json({ ok: true, stale: live.map((r) => ({ order: JSON.parse(r.orderJson), orderHash: r.orderHash })) });
    }

    // After a purchase or a cancel: read the chain again, unless the kept board is under 2 s old.
    if (url.searchParams.get("fresh") === "1" && wordBoardAge() >= 2_000) forgetWordBoard();
    const { listings, makers } = await readWordBoard(now);
    return json({ ok: true, listings, profiles: await marketFaces(makers) });
  } catch (err) {
    if (isMissingTable(err)) return json({ ok: true, listings: [], profiles: {} });
    console.error("[words-board] read failed:", String((err as Error)?.message ?? err).slice(0, 160));
    return json({ ok: false, error: "board_unavailable" }, 502);
  }
}
