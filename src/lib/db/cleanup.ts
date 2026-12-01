/**
 * The daily cleanup (`/api/cron/cleanup`): deletes the short-lived codes once they are of no use.
 *
 * Why it exists (the owner, 2026-12-01, choosing "cleanup first" for the privacy policy): the
 * policy at /privacy names only periods the code enforces. Before this, nothing deleted anything on
 * a schedule, so an email confirmation code kept the address it was sent to forever, and every Link
 * X, Link another wallet, and Link Telegram attempt left its row behind. A policy naming a period no
 * code enforces is a claim nothing can contradict; this module is what makes the policy's
 * "deleted within two days" true, and the policy imports `CODE_GRACE_HOURS` from here.
 *
 * What it deletes: a row of one of `CODE_TABLES` whose `expires_at` passed more than
 * `CODE_GRACE_HOURS` ago. Nothing reads an expired row: every lookup filters on `expires_at > now()`
 * (profiles.ts, walletLinks.ts, telegramLinks.ts), so a deleted row is refused exactly as an expired
 * one was. The one other reader is the email cap (`codesSentSince`, `CODES_PER_HOUR` sends a wallet
 * may make in the last hour), which looks back an hour, far inside the grace: deleting sooner, or
 * deleting a wallet's codes when its email is removed, would reset that cap and let a session send
 * codes to any inbox without limit. So removing an email blanks the profile at once
 * (`clearEmail`), and the codes go here, within two days.
 *
 * What it never deletes: `free_claims` also has an `expires_at` (when a free voucher stops being
 * spendable), but its rows ARE the once-per-profile ledger, so they stay. `tests/cleanup.test.ts`
 * fails on any table with an `expires_at` that is in neither list, so a new code table is cleaned
 * from the day it is made, or kept on purpose with its reason.
 */
import { lt } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { getDb } from "./client";
import { isMissingTable } from "./profiles";
import { emailCodes, telegramLinkCodes, walletLinkCodes, xLinkStates } from "./schema";

/** How long after a code expires its row is deleted. The job runs daily, so a row can last up to a day more. */
export const CODE_GRACE_HOURS = 24;

/** The longest a code's row can outlive its expiry: the grace, plus a day until the next daily run. */
export const CODE_ROW_MAX_HOURS = CODE_GRACE_HOURS + 24;

type CodeTable = { name: string; table: PgTable; expiresAt: PgColumn };

/** The single-use codes and states, each with the moment it stops working. */
export const CODE_TABLES: readonly CodeTable[] = [
  { name: "email_codes", table: emailCodes, expiresAt: emailCodes.expiresAt },
  { name: "x_link_states", table: xLinkStates, expiresAt: xLinkStates.expiresAt },
  { name: "wallet_link_codes", table: walletLinkCodes, expiresAt: walletLinkCodes.expiresAt },
  { name: "telegram_link_codes", table: telegramLinkCodes, expiresAt: telegramLinkCodes.expiresAt },
];

/** Tables with an `expires_at` that the cleanup leaves alone on purpose, with the reason. */
export const KEPT_WITH_EXPIRY: Readonly<Record<string, string>> = {
  free_claims: "the free-letter ledger: a row is the record that a profile took its free letter or pack, and an expired voucher's row says its letters went back to the budget",
};

/** Rows that expired before this moment are deleted. */
export function codeCutoff(now: Date): Date {
  return new Date(now.getTime() - CODE_GRACE_HOURS * 3_600_000);
}

/** Postgres's error code, never the error whole (a row's values must not reach the log). */
const codeOf = (err: unknown): string =>
  String((err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code ?? "unknown");

/**
 * Delete every code row past its grace. Each table is its own statement, so one table that fails (or
 * a database that hasn't made it yet) never keeps the others' rows. Returns how many rows went from
 * each table, or null for a table that couldn't be cleaned this run.
 */
export async function deleteExpiredCodes(now: Date = new Date()): Promise<Record<string, number | null>> {
  const cutoff = codeCutoff(now);
  const out: Record<string, number | null> = {};
  for (const t of CODE_TABLES) {
    try {
      const rows = await getDb().delete(t.table).where(lt(t.expiresAt, cutoff)).returning({ at: t.expiresAt });
      out[t.name] = rows.length;
    } catch (err) {
      if (isMissingTable(err)) {
        out[t.name] = 0;
        continue;
      }
      console.error(`[cleanup] couldn't clean ${t.name}:`, codeOf(err));
      out[t.name] = null;
    }
  }
  return out;
}
