/**
 * Proof: the case's storage against a real Postgres (lib/db/wordCases.ts; decisions.md #42). The
 * unit tests stand a map in for the database, so they can't show that the SQL runs, that a row
 * saved under a linked wallet's own key counts for its profile, or that two requests at once for
 * one word make one row (the advisory lock). This does. (Since decisions.md #90 there is no count
 * here: one case goes on any number of words, and the route checks the case and the fee first.)
 *
 * It empties `word_picks` and `wallet_links`, so it refuses any database that isn't on this
 * machine. A throwaway one:
 *
 *   createdb lexi_case_check && for f in drizzle/0*.sql; do sed 's/--> statement-breakpoint//g' "$f" | psql -q -d lexi_case_check; done
 *   DATABASE_URL=postgresql://localhost/lexi_case_check npx tsx scripts/case-db-check.ts
 *
 * It also proves `caseOfWord`, the server pictures' question (decisions.md #110), with a stand-in
 * for the chain's count of cases.
 *
 * Rerun it after touching lib/db/wordCases.ts or the picks table.
 */
import { sql } from "drizzle-orm";
import { getDb, closeDb } from "@/lib/db/client";
import { caseOfWord, casesFor, setCase } from "@/lib/db/wordCases";
import { clearPicksOffLeftWords, saveScenePicks, scenePicksFor } from "@/lib/db/wordPicks";

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/^[a-z]+:\/\/([^@/]*@)?(localhost|127\.0\.0\.1)([:/]|$)/.test(url)) throw new Error("DATABASE_URL must be on this machine");

  const A = "0x00000000000000000000000000000000000000a1";
  const B = "0x00000000000000000000000000000000000000b2";
  const C = "0x00000000000000000000000000000000000000c3";
  let failed = 0;
  const check = (name: string, ok: boolean, got?: unknown) => {
    if (!ok) failed++;
    console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " → " + JSON.stringify(got)}`);
  };
  const words = async (w: string[]) => (await casesFor(w)).map((c) => `${c.wallet.slice(-2)}:${c.word}`).sort();

  const db = getDb();
  await db.execute(sql`delete from word_picks`);
  await db.execute(sql`delete from wallet_links`);

  // no count here: the route checks the case and the fee first (decisions.md #90)
  check("a word goes in", (await setCase(A, "CRANE", true)) === "ok");
  const first = (await casesFor([A]))[0];
  check("it is listed, with when it went in", first?.word === "CRANE" && first.since instanceof Date, first);
  await new Promise((r) => setTimeout(r, 30));
  check("the same word again is fine", (await setCase(A, "CRANE", true)) === "ok");
  const again = (await casesFor([A]))[0];
  check("and keeps its date and its one row", again.since.getTime() === first.since.getTime() && (await casesFor([A])).length === 1, again);

  // one case, any number of words; two requests at once for the same word make one row
  const race = await Promise.all([setCase(A, "VIVID", true), setCase(A, "VIVID", true), setCase(A, "MOTEL", true)]);
  check("three at once: all ok", race.every((r) => r === "ok"), race);
  check("three words in cases, one row each", JSON.stringify(await words([A])) === '["a1:CRANE","a1:MOTEL","a1:VIVID"]', await words([A]));

  // a scene pick of the same word is another row, and is left alone
  await saveScenePicks(A, [{ word: "CRANE", scene: "stage", at: new Date() }], new Map());
  check("a scene read lists no case", JSON.stringify((await scenePicksFor([A])).map((p) => `${p.word}:${p.scene}`)) === '["CRANE:stage"]', await scenePicksFor([A]));
  check("taking the word out", (await setCase(A, "CRANE", false)) === "ok");
  check("takes it out and keeps the scene", !(await words([A])).includes("a1:CRANE") && (await scenePicksFor([A])).length === 1);
  check("taking out a word that isn't in one is fine", (await setCase(A, "PLUMB", false)) === "ok");

  // a linked wallet: B joins A's profile; a row saved under B's own key before it joined counts
  await db.execute(sql`delete from word_picks where kind = 'case'`);
  await db.execute(sql`insert into word_picks (profile, word, kind, value) values (${B}, 'TEASE', 'case', 'slab')`);
  await db.execute(sql`insert into wallet_links (address, account) values (${B}, ${A})`);
  check("the profile sees a case saved under a member's own key, for each wallet named", JSON.stringify(await words([A, B])) === '["a1:TEASE","b2:TEASE"]', await words([A, B]));
  check("it is already in a case: no second row", (await setCase(A, "TEASE", true)) === "ok" && (await casesFor([A])).length === 1);
  check("it comes out, whichever key it sits under", (await setCase(A, "TEASE", false)) === "ok" && (await words([A])).length === 0);
  check("another profile's cases are its own", (await setCase(C, "TEASE", true)) === "ok" && (await words([A, C])).join() === "c3:TEASE", await words([A, C]));

  // the keeper takes a case off a word another profile holds now, with its scene
  await setCase(A, "CRANE", true);
  const cleared = await clearPicksOffLeftWords(new Map([["CRANE", C]]), (k) => (k === B ? A : k));
  check("the keeper clears the case (and the scene) off a word that left the profile", cleared === 2 && !(await words([A])).includes("a1:CRANE") && (await scenePicksFor([A])).length === 0, cleared);

  // the server's pictures: does one word show a case, and since when (decisions.md #110)
  await db.execute(sql`delete from word_picks`);
  await db.execute(sql`delete from wallet_links`);
  const asked: string[][] = [];
  const holding = (who: Set<string>) => async (wallets: string[]) => (asked.push([...wallets].sort()), wallets.some((w) => who.has(w)) ? 1 : 0);
  check("a word in no case shows none, and no count is asked", (await caseOfWord("TEASE", holding(new Set([A])))) === null && asked.length === 0, asked);
  await db.execute(sql`insert into wallet_links (address, account) values (${B}, ${A})`);
  await db.execute(sql`insert into word_picks (profile, word, kind, value, updated_at) values (${B}, 'TEASE', 'case', 'slab', '2026-12-01T10:00:00Z'), (${A}, 'TEASE', 'case', 'slab', '2026-12-02T10:00:00Z')`);
  const since = await caseOfWord("tease", holding(new Set([B])));
  check("a profile that holds a case shows it, since its earliest row, whichever key", since?.toISOString() === "2026-12-01T10:00:00.000Z", since);
  check("its count is asked once, over every wallet of the profile", JSON.stringify(asked) === JSON.stringify([[A, B].sort()]), asked);
  check("a profile that holds no case shows none", (await caseOfWord("TEASE", holding(new Set()))) === null);
  // a row left on a word another profile had (until the keeper takes it off) counts only while that profile holds a case
  await db.execute(sql`insert into word_picks (profile, word, kind, value, updated_at) values (${C}, 'TEASE', 'case', 'slab', '2026-11-20T10:00:00Z')`);
  check("another profile's row, with no case, is left out", (await caseOfWord("TEASE", holding(new Set([A]))))?.toISOString() === "2026-12-01T10:00:00.000Z");
  check("another profile's row, with a case, is the earliest", (await caseOfWord("TEASE", holding(new Set([A, C]))))?.toISOString() === "2026-11-20T10:00:00.000Z");
  check("a scene pick is not a case", (await saveScenePicks(A, [{ word: "MOTEL", scene: "stage", at: new Date() }], new Map()), (await caseOfWord("MOTEL", holding(new Set([A])))) === null));

  await closeDb();
  console.log(failed ? `${failed} FAILED` : "all ok");
  process.exit(failed ? 1 : 0);
}

void main();
