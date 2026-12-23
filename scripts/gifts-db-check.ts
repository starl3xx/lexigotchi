/**
 * Proof: sending to every mailbox, and the faces given as gifts, against a real Postgres
 * (lib/db/gifts.ts; decisions.md #77, part 4). The unit tests stand the database in; this shows the
 * SQL runs: who counts as active (the sightings' own clock, grouped by profile), that a send is
 * once whatever presses Send twice, that every note and every face land together, and that a face
 * the Shop lists is refused.
 *
 * It empties the mailbox's tables and the rows it adds elsewhere, so it refuses any database that
 * isn't on this machine. A throwaway one, on the test network's registry (it names a Shop):
 *
 *   createdb lexi_gifts_check && for f in drizzle/0*.sql; do sed 's/--> statement-breakpoint//g' "$f" | psql -q -d lexi_gifts_check; done
 *   NEXT_PUBLIC_CHAIN_ID=84532 DATABASE_URL=postgresql://localhost/lexi_gifts_check npx tsx scripts/gifts-db-check.ts
 *
 * Rerun it after touching lib/db/gifts.ts or the tables.
 */
import { sql } from "drizzle-orm";
import { getDb, closeDb } from "@/lib/db/client";
import { accountsOfStrict, activeAccounts, deleteMailing, giftedFacesOf, everyAccount, listedFaces, MailboxNotReady, sendToMailboxes, sentMailings } from "@/lib/db/gifts";
import { readNotes, currentBuild } from "@/lib/db/gameNotes";
import { shopAddress } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { ALL } from "@/lib/inbox/notes";
import { mailingProblem } from "@/lib/inbox/gifts";

const url = process.env.DATABASE_URL ?? "";
if (!/^postgres(ql)?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(url)) {
  console.error("Refusing: DATABASE_URL must be a database on this machine (this script empties the mailbox's tables).");
  process.exit(1);
}

let failed = 0;
const check = (what: string, ok: boolean, got?: unknown) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `: got ${JSON.stringify(got)}`}`);
  if (!ok) failed++;
};

// three wallets seen lately (two of them one profile), one seen long ago
const A = "0x00000000000000000000000000000000000000a1";
const A2 = "0x00000000000000000000000000000000000000a2"; // linked into A's profile
const B = "0x00000000000000000000000000000000000000b1";
const OLD = "0x00000000000000000000000000000000000000c1";
const mine = [A, A2, B, OLD];
// drizzle spreads an array into separate parameters, so a list is written out
const inMine = sql.join(mine.map((m) => sql`${m}`), sql`, `);

async function main() {
  const db = getDb();
  const shop = shopAddress()?.toLowerCase();
  if (!shop) throw new Error("run with NEXT_PUBLIC_CHAIN_ID=84532 (its registry names a Shop)");
  await db.execute(sql`DELETE FROM game_notes`);
  await db.execute(sql`DELETE FROM gift_faces`);
  await db.execute(sql`DELETE FROM wallet_sightings WHERE address IN (${inMine})`);
  await db.execute(sql`DELETE FROM wallet_links WHERE address IN (${inMine})`);
  await db.execute(sql`DELETE FROM shop_items WHERE chain_id = ${NETWORK.id} AND shop = ${shop}`);

  for (const [address, daysAgo] of [[A, 1], [A2, 3], [B, 29], [OLD, 31]] as const) {
    await db.execute(sql`INSERT INTO wallet_sightings (address, first_seen_at, last_seen_at, days_seen, last_day, first_via, last_via)
      VALUES (${address}, now() - make_interval(days => ${daysAgo}), now() - make_interval(days => ${daysAgo}), 1, 0, 'web', 'web')`);
  }
  await db.execute(sql`INSERT INTO wallet_links (address, account, via) VALUES (${A}, ${A}, 'signature'), (${A2}, ${A}, 'signature')`);

  const active = await activeAccounts();
  check("active: seen in the last 30 days, one a profile (A and its linked wallet are one)", JSON.stringify(active) === JSON.stringify([A, B]), active);

  // everyone who ever connected: by a wallet's sighting or a profile's row, one a profile, whenever it last played
  const MADE = "0x00000000000000000000000000000000000000d1"; // a profile with no sighting
  await db.execute(sql`DELETE FROM profiles WHERE address = ${MADE}`);
  await db.execute(sql`INSERT INTO profiles (address) VALUES (${MADE})`);
  const everyone = await everyAccount();
  check("everyone: a linked wallet counts for its profile, and an old player and a profile with no sighting are in", JSON.stringify(everyone) === JSON.stringify([A, B, OLD, MADE].sort()), everyone);
  const ny = await sendToMailboxes({ sendId: "gift-0009", title: "Hi", body: "A face.", face: "newyear2027", everyone: true });
  const has = await Promise.all([A, B, OLD, MADE].map(async (a) => (await giftedFacesOf([a])).has("newyear2027")));
  check("the send reaches every one of them, once", ny.to === 4 && ny.faces === 4 && has.every(Boolean), ny);
  await deleteMailing("mail-gift-0009", { takeBack: true });
  await db.execute(sql`DELETE FROM profiles WHERE address = ${MADE}`);

  // the Shop lists Outer Space: it can't be given; the Sea Floor has no row, so it can; the gift-only
  // face (Holidays 2026) can always be given; the Bookshelf opens by words now and can't be given
  await db.execute(sql`INSERT INTO shop_items (chain_id, shop, item_id, name, kind, art) VALUES (${NETWORK.id}, ${shop}, 2, 'Outer Space', 'scene', 'space')`);
  const listed = await listedFaces();
  check("the Shop's listed faces are read", listed.has("space") && !listed.has("seafloor"), [...listed]);
  check("a listed face is refused", mailingProblem({ sendId: "send-0001", title: "Hi", body: "A face.", face: "space" }, listed) !== null);
  check("an unlisted Shop face is allowed", mailingProblem({ sendId: "send-0001", title: "Hi", body: "A face.", face: "seafloor" }, listed) === null);
  check("the gift-only face is allowed", mailingProblem({ sendId: "send-0001", title: "Hi", body: "A face.", face: "holidays2026" }, listed) === null);
  check("a face that opens by words can't be given", mailingProblem({ sendId: "send-0001", title: "Hi", body: "A face.", face: "bookshelf" }, listed) !== null);

  const gift = { sendId: "gift-0001", title: "A new card face, from Lexigotchi", body: "For everyone who played this month.", face: "holidays2026" as const };
  const sent = await sendToMailboxes(gift);
  check("a gift goes to every active profile, a note and a face each", sent.to === 2 && sent.notes === 2 && sent.faces === 2, sent);
  const again = await sendToMailboxes(gift);
  check("the same send again keeps nothing (once, whatever presses Send twice)", again.to === 2 && again.notes === 0 && again.faces === 0, again);
  check("the face is the profile's at once (G-A)", (await giftedFacesOf([A])).has("holidays2026") && (await giftedFacesOf([B])).has("holidays2026"));
  check("never for a profile that wasn't active", (await giftedFacesOf([OLD])).size === 0);
  const notesA = await readNotes([A, ALL], currentBuild());
  check("the gift is in the profile's mail, with its face", Array.isArray(notesA) && notesA.length === 1 && notesA[0].kind === "gift" && (notesA[0].attach as { face?: string })?.face === "holidays2026", notesA);

  // A Bookshelf given while it was the Shop's (until 2026-11-28) is still the profile's: the read
  // reports any face a row names, whatever class that face is in now (lib/scenes `canUseScene`).
  await db.execute(sql`INSERT INTO gift_faces (chain_id, account, face, note_id) VALUES (${NETWORK.id}, ${B}, 'bookshelf', 'mail-before-the-plan')`);
  check("a Bookshelf given before the plan is still read as the profile's", (await giftedFacesOf([B])).has("bookshelf") && !(await giftedFacesOf([A])).has("bookshelf"));
  await db.execute(sql`DELETE FROM gift_faces WHERE note_id = 'mail-before-the-plan'`);

  // a wallet that was its own profile when the gift went out, and later joined another: its gift comes with it
  // (a face nobody else was given, so the check can fail: Bugbot on #376)
  await db.execute(sql`INSERT INTO gift_faces (chain_id, account, face, note_id) VALUES (${NETWORK.id}, ${OLD}, 'space', 'mail-old')`);
  check("a gift kept under a wallet's old account is not B's alone", !(await giftedFacesOf([B])).has("space"));
  check("and is found once the wallet is read as part of B's profile", (await giftedFacesOf([B, OLD])).has("space"));
  await db.execute(sql`INSERT INTO wallet_links (address, account, via) VALUES (${OLD}, ${A}, 'signature')`);
  const accts = await accountsOfStrict([OLD, B]);
  check("the strict link read gives each wallet's account (a linked wallet's, and an unlinked one's own)", JSON.stringify(accts) === JSON.stringify([A, B]), accts);
  await db.execute(sql`DELETE FROM gift_faces WHERE note_id = 'mail-old'`);

  const news = await sendToMailboxes({ sendId: "news-0001", title: "Hello", body: "A note to everyone.", face: null });
  check("a note only goes to everyone, once", news.to === "all" && news.notes === 1 && (await sendToMailboxes({ sendId: "news-0001", title: "Hello", body: "A note to everyone.", face: null })).notes === 0, news);
  const notesB = await readNotes([B, ALL], currentBuild());
  check("everyone's note is in every mail", Array.isArray(notesB) && notesB.some((n) => n.kind === "news" && n.audience === ALL), notesB);

  // what was sent, to delete one (a typo, a mistake)
  const listed2 = await sentMailings();
  check("the sends are listed, newest first, one line a send", listed2.length === 2 && listed2[0].noteId === "mail-news-0001" && listed2[1].noteId === "mail-gift-0001" && listed2[1].to === 2 && listed2[1].faces === 2 && listed2[0].to === "all", listed2);
  check("deleting a note to everyone takes it out of every mailbox", (await deleteMailing("mail-news-0001", { takeBack: false })).notes === 1);
  const afterNews = await readNotes([B, ALL], currentBuild());
  check("and nobody's mail has it any more", Array.isArray(afterNews) && !afterNews.some((n) => n.kind === "news"), afterNews);
  const noteOnly = await deleteMailing("mail-gift-0001", { takeBack: false });
  check("deleting a gift's note only: its notes go, everyone keeps the face", noteOnly.notes === 2 && noteOnly.faces === 0 && (await giftedFacesOf([A])).has("holidays2026"), noteOnly);
  await sendToMailboxes({ sendId: "gift-0003", title: "The wrong face", body: "Oops.", face: "space" });
  const back = await deleteMailing("mail-gift-0003", { takeBack: true });
  check("deleting a gift and taking the face back: the notes and the faces go", back.notes === 2 && back.faces === 2 && !(await giftedFacesOf([A])).has("space") && (await giftedFacesOf([A])).has("holidays2026"), back);
  // a reminder's note is never a send, even one whose id looks like a send's
  await db.execute(sql`INSERT INTO game_notes (chain_id, build, audience, kind, note_id, title, body) VALUES (${NETWORK.id}, ${currentBuild().build}, ${A}, 'sold', 'mail-looks-like-a-send', 'Sold', 'A sale.')`);
  check("a reminder's note is never deleted here, whatever its id", (await deleteMailing("mail-looks-like-a-send", { takeBack: true })).notes === 0);
  let refused = false;
  await deleteMailing("sold-0xabc-3", { takeBack: false }).catch(() => (refused = true));
  check("an id that isn't a send's is refused outright", refused);
  await db.execute(sql`DELETE FROM game_notes WHERE note_id = 'mail-looks-like-a-send'`);

  // all or nothing: a send that fails half way keeps nothing (the face table is gone mid-send)
  await db.execute(sql`ALTER TABLE gift_faces RENAME TO gift_faces_aside`);
  try {
    let threw: unknown = null;
    await sendToMailboxes({ ...gift, sendId: "gift-0002" }).catch((e) => (threw = e));
    check("a missing table says the migrations are owed", threw instanceof MailboxNotReady, String(threw));
    const kept = await db.execute(sql`SELECT count(*)::int AS n FROM game_notes WHERE note_id = 'mail-gift-0002'`);
    check("and its notes were not kept either (one transaction)", (kept as unknown as { n: number }[])[0]?.n === 0, kept);
    check("no table: a profile has no gifted faces (never an error)", (await giftedFacesOf([A])).size === 0);
  } finally {
    await db.execute(sql`ALTER TABLE gift_faces_aside RENAME TO gift_faces`);
  }

  await db.execute(sql`DELETE FROM game_notes`);
  await db.execute(sql`DELETE FROM gift_faces`);
  await db.execute(sql`DELETE FROM wallet_sightings WHERE address IN (${inMine})`);
  await db.execute(sql`DELETE FROM wallet_links WHERE address IN (${inMine})`);
  await db.execute(sql`DELETE FROM shop_items WHERE chain_id = ${NETWORK.id} AND shop = ${shop}`);
  await closeDb();
  console.log(failed ? `\n${failed} check(s) FAILED` : "\nall checks passed");
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await closeDb().catch(() => {});
  process.exit(1);
});
