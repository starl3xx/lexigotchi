/**
 * Proof: "Tag me on leaderboards" against a real Postgres (lib/db/reminderPrefs `telegramTagsOff`,
 * `telegramTagOf`, `saveTelegramTag`; decisions.md #91). The switch is kept in `reminder_prefs.kinds`
 * beside the reminder choices, under a key of its own, so the unit tests can't show what matters
 * here: that the SQL runs, that a tag save keeps every reminder choice and the email cadence, that a
 * reminder save keeps the tag, that the two saved at once both stay (one lock), and that a missing
 * table reads as "nobody turned it off" while a save then fails loudly.
 *
 * It empties `reminder_prefs`, so it refuses any database that isn't on this machine. A throwaway one:
 *
 *   createdb lexi_tags_check && for f in drizzle/0*.sql; do sed 's/--> statement-breakpoint//g' "$f" | psql -q -d lexi_tags_check; done
 *   DATABASE_URL=postgresql://localhost/lexi_tags_check npx tsx scripts/telegram-tags-db-check.ts
 *
 * Rerun it after touching lib/db/reminderPrefs.ts or the tag key in lib/notify/kinds.ts.
 */
import { sql } from "drizzle-orm";
import { getDb, closeDb } from "@/lib/db/client";
import { loadPrefs, prefsOf, savePrefs, saveTelegramTag, telegramTagOf, telegramTagsOff } from "@/lib/db/reminderPrefs";

const url = process.env.DATABASE_URL ?? "";
if (!/^postgres(ql)?:\/\/([^@/]+@)?(localhost|127\.0\.0\.1)(:\d+)?\//.test(url)) {
  console.error("Refusing: DATABASE_URL must be a database on this machine (this script empties reminder_prefs).");
  process.exit(1);
}

let failed = 0;
const check = (what: string, ok: boolean, got?: unknown) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `: got ${JSON.stringify(got)}`}`);
  if (!ok) failed++;
};

const A = "0x00000000000000000000000000000000000000aa";
const B = "0x00000000000000000000000000000000000000bb";
const C = "0x00000000000000000000000000000000000000cc";

async function row(account: string): Promise<{ kinds: unknown; email_cadence: unknown } | undefined> {
  const rows = (await getDb().execute(sql`SELECT kinds, email_cadence FROM reminder_prefs WHERE account = ${account}`)) as unknown as
    | { rows: { kinds: unknown; email_cadence: unknown }[] }
    | { kinds: unknown; email_cadence: unknown }[];
  return Array.isArray(rows) ? rows[0] : rows.rows[0];
}
/** Equal as values: Postgres keeps a jsonb object's keys in its own order. */
const sorted = (v: unknown): unknown =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y)).map(([k, x]) => [k, sorted(x)])) : v;
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

async function main() {
  const db = getDb();
  await db.execute(sql`DELETE FROM reminder_prefs`);

  // A first save, with no row: only the tag is stored, and the cadence stays its default (null).
  check("a first save says off", (await saveTelegramTag(A, false)) === false);
  const first = await row(A);
  check("its row holds the tag alone, and no cadence", same(first?.kinds, { telegramTag: false }) && first?.email_cadence === null, first);
  check("telegramTagOf reads it", (await telegramTagOf(A)) === false);
  check("telegramTagsOff names only the one who turned it off", same([...((await telegramTagsOff([A, B, A.toUpperCase().replace("0X", "0x")])) ?? [])], [A]));
  check("nobody, for nobody", (await telegramTagsOff([]))?.size === 0);

  // A reminder saved afterwards keeps the tag; the tag is no reminder.
  await savePrefs(A, { kinds: { daily: false }, cadence: "weekly" });
  const second = await row(A);
  check("a reminder save keeps the tag, and stores its own choice and cadence", same(second?.kinds, { telegramTag: false, daily: false }) && second?.email_cadence === "weekly", second);
  check("the tag is never read as a reminder choice", !("telegramTag" in (await prefsOf(A)).choices));
  const book = await loadPrefs();
  check("the reminder book still reads the account's choices", book.known && book.wants(A, "daily") === false && book.wants(A, "hunger") === true);

  // The tag saved again keeps every reminder choice and the cadence.
  check("turned back on", (await saveTelegramTag(A, true)) === true);
  const third = await row(A);
  check("on stores nothing for the tag, and keeps the reminder and the cadence", same(third?.kinds, { daily: false }) && third?.email_cadence === "weekly", third);
  check("telegramTagOf reads on", (await telegramTagOf(A)) === true);
  check("telegramTagsOff names nobody now", (await telegramTagsOff([A]))?.size === 0);

  // The two saved at the same moment, on an account with no row yet: both stay (one lock).
  await Promise.all([saveTelegramTag(B, false), savePrefs(B, { kinds: { sold: false } })]);
  check("a tag and a reminder saved at once both stay", same(Object.keys((await row(B))?.kinds ?? {}).sort(), ["sold", "telegramTag"]), await row(B));
  for (let i = 0; i < 5; i++) await Promise.all([saveTelegramTag(C, i % 2 === 0 ? false : true), savePrefs(C, { kinds: { deal: i % 2 === 0 } })]);
  const c = await row(C);
  check("five rounds of both at once end as the last of each", same(c?.kinds, { telegramTag: false, deal: true }), c);

  // No table: nobody turned it off, and a save fails rather than look saved.
  await db.execute(sql`ALTER TABLE reminder_prefs RENAME TO reminder_prefs_away`);
  try {
    check("no table: telegramTagsOff is nobody", (await telegramTagsOff([A, B]))?.size === 0);
    check("no table: telegramTagOf is on", (await telegramTagOf(B)) === true);
    let threw = false;
    try {
      await saveTelegramTag(A, false);
    } catch {
      threw = true;
    }
    check("no table: a save throws", threw);
  } finally {
    await db.execute(sql`ALTER TABLE reminder_prefs_away RENAME TO reminder_prefs`);
  }

  await db.execute(sql`DELETE FROM reminder_prefs`);
  console.log(failed ? `\n${failed} FAILED` : "\nall good");
}

main()
  .catch((err) => {
    console.error(err);
    failed++;
  })
  .finally(async () => {
    await closeDb();
    process.exit(failed ? 1 : 0);
  });
