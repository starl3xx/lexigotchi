/**
 * Proof: the mailbox's notes against a real Postgres (lib/db/gameNotes.ts; decisions.md #77, part
 * 3). The unit tests can't show that the SQL runs, that a note is kept once whatever two passes do
 * at once, that the 30 days are counted on the database's own clock, or that a missing table reads
 * as "missing" and keeps nothing. This does.
 *
 * It empties `game_notes`, so it refuses any database that isn't on this machine. A throwaway one:
 *
 *   createdb lexi_notes_check && for f in drizzle/0*.sql; do sed 's/--> statement-breakpoint//g' "$f" | psql -q -d lexi_notes_check; done
 *   DATABASE_URL=postgresql://localhost/lexi_notes_check npx tsx scripts/notes-db-check.ts
 *
 * Rerun it after touching lib/db/gameNotes.ts or the table.
 */
import { sql } from "drizzle-orm";
import { getDb, closeDb } from "@/lib/db/client";
import { keepNotes, readNotes, type Build } from "@/lib/db/gameNotes";
import { ALL, notesForReader, type NoteRow } from "@/lib/inbox/notes";

const url = process.env.DATABASE_URL ?? "";
if (!/^postgres(ql)?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(url)) {
  console.error("Refusing: DATABASE_URL must be a database on this machine (this script empties game_notes).");
  process.exit(1);
}

let failed = 0;
const check = (what: string, ok: boolean, got?: unknown) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `: got ${JSON.stringify(got)}`}`);
  if (!ok) failed++;
};

const A = "0x00000000000000000000000000000000000000aa";
const B = "0x00000000000000000000000000000000000000bb";
const here: Build = { chainId: 84532, build: "0x1111111111111111111111111111111111111111" };
const old: Build = { chainId: 84532, build: "0x2222222222222222222222222222222222222222" };
const note = (audience: string, noteId: string, title: string): NoteRow => ({ audience, kind: audience === ALL ? "sets" : "sold", noteId, title, body: `${title}, said once.`, link: null });

async function main() {
  const db = getDb();
  await db.execute(sql`DELETE FROM game_notes`);

  const first = await keepNotes([note(A, "sold-1", "SPOON sold"), note(A, "sold-2", "CRANE sold"), note(ALL, "set-3-revealed", "A new set")], here);
  check("three notes kept, and it says whose", first.length === 3 && first.filter((a) => a === A).length === 2, first);
  check("the same notes again keep nothing (once, by event)", (await keepNotes([note(A, "sold-1", "SPOON sold"), note(ALL, "set-3-revealed", "A new set")], here)).length === 0);
  // two passes at once: one row
  const both = await Promise.all([keepNotes([note(A, "won-20785", "You won")], here), keepNotes([note(A, "won-20785", "You won")], here)]);
  check("two passes at once keep it once", both[0].length + both[1].length === 1, both);
  check("another build's note is its own", (await keepNotes([note(A, "sold-1", "SPOON sold, before the redeploy")], old)).length === 1);
  check("another player's note", (await keepNotes([note(B, "sold-9", "MOTEL sold")], here)).length === 1);

  // one note from 31 days ago: out of the window, on the database's own clock
  await db.execute(sql`INSERT INTO game_notes (chain_id, build, audience, kind, note_id, title, body, at) VALUES (${here.chainId}, ${here.build}, ${A}, 'sold', 'sold-old', 'Long ago', 'Long ago.', now() - interval '31 days')`);

  const rows = await readNotes([A, ALL], here);
  check("the reader gets their own and everyone's, of this build, in the window", Array.isArray(rows) && rows.length === 4, rows);
  if (Array.isArray(rows)) {
    check("never another player's", rows.every((r) => r.audience === A || r.audience === ALL));
    check("never another build's", !rows.some((r) => r.title.includes("before the redeploy")));
    check("never older than 30 days", !rows.some((r) => r.title === "Long ago"));
    check("newest first", rows.every((r, i) => i === 0 || rows[i - 1].at.getTime() >= r.at.getTime()));
    const shown = notesForReader(rows, (kind) => kind !== "sets");
    check("a note to everyone of a kind the reader turned off is left out", shown.length === 3 && shown.every((n) => n.kind !== "sets"), shown);
  }

  // no table (the migration hasn't run): keeping keeps nothing, reading says "missing"
  await db.execute(sql`ALTER TABLE game_notes RENAME TO game_notes_aside`);
  try {
    check("no table: nothing kept, quietly", (await keepNotes([note(A, "sold-x", "X")], here)).length === 0);
    check("no table: the read says missing (a true empty, never a failure)", (await readNotes([A, ALL], here)) === "missing");
  } finally {
    await db.execute(sql`ALTER TABLE game_notes_aside RENAME TO game_notes`);
  }

  await db.execute(sql`DELETE FROM game_notes`);
  await closeDb();
  console.log(failed ? `\n${failed} check(s) FAILED` : "\nall checks passed");
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await closeDb().catch(() => {});
  process.exit(1);
});
