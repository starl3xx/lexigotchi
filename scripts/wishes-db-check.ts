/**
 * Proof: the wishlist's storage against a real Postgres (lib/db/wordWishes.ts; decisions.md #92).
 * The unit tests stand a map in for the database, so they can't show that the SQL runs, that a row
 * saved under a linked wallet's own key counts for its profile, or that two requests at once can't
 * both take the last of the twelve places (the advisory lock). This does.
 *
 * It empties `word_wishes` and `wallet_links`, so it refuses any database that isn't on this
 * machine. A throwaway one:
 *
 *   createdb lexi_wish_check && for f in drizzle/0*.sql; do sed 's/--> statement-breakpoint//g' "$f" | psql -q -d lexi_wish_check; done
 *   DATABASE_URL=postgresql://localhost/lexi_wish_check npx tsx scripts/wishes-db-check.ts
 *
 * Rerun it after touching lib/db/wordWishes.ts or the table.
 */
import { sql } from "drizzle-orm";
import { getDb, closeDb } from "@/lib/db/client";
import { setWish, wishesOf } from "@/lib/db/wordWishes";
import { WISH_LIMIT } from "@/lib/wishlist";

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
  const pause = () => new Promise((r) => setTimeout(r, 15));

  const db = getDb();
  await db.execute(sql`delete from word_wishes`);
  await db.execute(sql`delete from wallet_links`);

  check("an empty list", (await wishesOf(A)).length === 0);
  check("a wish goes on", (await setWish(A, "NIGHT", true)) === "ok");
  await pause();
  check("a second", (await setWish(A, "CRANE", true)) === "ok");
  check("listed newest first", JSON.stringify(await wishesOf(A)) === '["CRANE","NIGHT"]', await wishesOf(A));
  await pause();
  check("the same word again is fine", (await setWish(A, "NIGHT", true)) === "ok");
  check("and keeps its place and its one row", JSON.stringify(await wishesOf(A)) === '["CRANE","NIGHT"]', await wishesOf(A));
  check("taking a wish off", (await setWish(A, "NIGHT", false)) === "ok" && JSON.stringify(await wishesOf(A)) === '["CRANE"]');
  check("taking off a word not wished for is fine", (await setWish(A, "PLUMB", false)) === "ok");

  // the limit: fill to one short, then two at once for the last place: exactly one gets it
  const fill = ["ABODE", "ACORN", "BINGO", "BLAZE", "DEBUG", "FUZZY", "GABLE", "JAZZY", "LIGHT", "QUAKE"];
  for (const w of fill) await setWish(A, w, true);
  check(`${WISH_LIMIT - 1} wishes`, (await wishesOf(A)).length === WISH_LIMIT - 1, (await wishesOf(A)).length);
  const race = await Promise.all([setWish(A, "TRAIN", true), setWish(A, "STONE", true)]);
  check("two at once for the last place: one ok, one full", race.slice().sort().join() === "full,ok", race);
  check(`never more than ${WISH_LIMIT}`, (await wishesOf(A)).length === WISH_LIMIT, (await wishesOf(A)).length);
  check("a thirteenth is refused", (await setWish(A, "ROBIN", true)) === "full");
  check("a wish already on is still fine when full", (await setWish(A, "CRANE", true)) === "ok");

  // a linked wallet: B joins A's profile; a row saved under B's own key before it joined counts
  await db.execute(sql`delete from word_wishes`);
  await db.execute(sql`insert into word_wishes (profile, word) values (${B}, 'TEASE')`);
  await db.execute(sql`insert into wallet_links (address, account) values (${B}, ${A})`);
  check("the profile sees a wish saved under a member's own key", JSON.stringify(await wishesOf(A)) === '["TEASE"]', await wishesOf(A));
  check("it counts toward the limit and isn't added twice", (await setWish(A, "TEASE", true)) === "ok" && (await wishesOf(A)).length === 1);
  check("it comes off, whichever key it sits under", (await setWish(A, "TEASE", false)) === "ok" && (await wishesOf(A)).length === 0);
  check("another profile's list is its own", (await setWish(C, "TEASE", true)) === "ok" && (await wishesOf(A)).length === 0 && JSON.stringify(await wishesOf(C)) === '["TEASE"]');

  await closeDb();
  console.log(failed ? `${failed} FAILED` : "all ok");
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await closeDb().catch(() => {});
  process.exit(1);
});
