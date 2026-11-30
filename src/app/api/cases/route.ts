import { NextResponse } from "next/server";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth/clientIp";
import { isWord } from "@/lib/dictionary";
import { casesFor, setCase } from "@/lib/db/wordCases";
import { isMissingTable } from "@/lib/db/profiles";
import { walletsOfAccount } from "@/lib/db/walletLinks";
import { sessionAccountOf } from "@/lib/profile/account";
import { profilesEnabled, sessionAddress } from "@/lib/profile/session";
import { parseWallets } from "@/lib/sceneSaves";
import { caseItemIds, casesBoughtBy } from "@/lib/shop/owned";
import { readCaseFee } from "@/lib/shop/caseFee";

/**
 * Words in cases (decisions.md #42, #90; lib/shop/cases, lib/db/wordCases).
 *
 * GET `?wallets=a,b` — the cased words of those wallets' profiles, one row per wallet named. Public,
 * like saved scenes: a case is for showing.
 * PUT `{ word, on }` — put one word in a case, or take it out, under a profile session
 * (`x-lexigotchi-session`). A word goes in only while the profile HOLDS a case (409 `no_case`) and
 * one of its wallets has paid that word's fee on the chain (409 `not_paid`; ItemFees, decisions.md
 * #90). Taking a word out checks neither. A case is never saved from the browser alone.
 *
 * Like `/api/scenes`, this doesn't ask the chain who holds the word: a case on a word the profile
 * doesn't hold shows nowhere (the game only draws the player's own words), still uses up one of
 * the profile's own cases, and the keeper takes it off once another profile holds the word.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: Request) {
  if (!profilesEnabled()) return json({ ok: false, error: "disabled" }, 404);
  const wallets = parseWallets(new URL(req.url).searchParams.get("wallets"));
  if (!wallets) return json({ ok: false, error: "bad_wallets" }, 400);
  if (!(await allow("cases-read", clientIp(req)))) return json({ ok: false, error: "rate_limited" }, 429);
  try {
    const rows = await casesFor(wallets);
    return json({ ok: true, cases: rows.map((r) => ({ wallet: r.wallet, word: r.word, since: r.since.getTime() })) });
  } catch (err) {
    if (isMissingTable(err)) return json({ ok: false, error: "not_configured" }, 503);
    throw err;
  }
}

export async function PUT(req: Request) {
  if (!profilesEnabled()) return json({ ok: false, error: "disabled" }, 404);
  const wallet = sessionAddress(req);
  const account = await sessionAccountOf(req);
  if (!wallet || !account) return json({ ok: false, error: "no_session" }, 401);
  if (!(await allow("cases", account))) return json({ ok: false, error: "rate_limited" }, 429);
  const body = (await req.json().catch(() => null)) as { word?: unknown; on?: unknown } | null;
  const word = typeof body?.word === "string" ? body.word.toUpperCase() : "";
  if (!isWord(word) || typeof body?.on !== "boolean") return json({ ok: false, error: "bad_request" }, 400);
  try {
    // Taking a word out needs nothing checked. Putting one in asks two things of every wallet in the
    // profile: does it hold a case, and has it paid this word's fee. A read that fails refuses: a
    // case is never given on a guess.
    if (body.on) {
      const mine = new Set((await walletsOfAccount(account)).map((w) => w.toLowerCase()));
      mine.add(wallet.toLowerCase());
      const wallets = [...mine];
      const held = await casesBoughtBy(wallets).catch(() => null);
      if (held === null) return json({ ok: false, error: "try_again" }, 503);
      if (held < 1) return json({ ok: false, error: "no_case" }, 409);
      const ids = await caseItemIds().catch(() => null);
      const fee = ids && (await readCaseFee({ caseItemIds: ids, word, wallets }).catch(() => undefined));
      if (ids === null || fee === undefined) return json({ ok: false, error: "try_again" }, 503);
      if (!fee?.paid) return json({ ok: false, error: "not_paid" }, 409);
    }
    await setCase(account, word, body.on);
    return json({ ok: true });
  } catch (err) {
    if (isMissingTable(err)) return json({ ok: false, error: "not_configured" }, 503);
    throw err;
  }
}
