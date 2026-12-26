/**
 * Database storage for confirmed pre-wallet collab-drop email waitlist entries.
 *
 * Stored in `app_values` under `waitlist:<topic>:<sha256(email)>` so it works immediately with zero
 * schema migration, gives O(1) lookups by email, and deletes cleanly on unsubscribe.
 * Unconfirmed addresses are never stored here.
 */
import { and, eq, gte, lt } from "drizzle-orm";
import { getDb } from "./client";
import { appValues } from "./schema";
import { isMissingTable } from "./profiles";
import { readValue, writeValue } from "./appValues";
import { waitlistKey, waitlistKeyPrefix, type WaitlistTopic } from "@/lib/waitlist";

export interface WaitlistSubscriber {
  email: string;
  topic: WaitlistTopic;
  confirmedAt: string;
}

/** True when this email is already confirmed on `topic`; false when absent; null when unreadable. */
export async function isWaitlistConfirmed(topic: WaitlistTopic, email: string): Promise<boolean | null> {
  const res = await readValue(waitlistKey(topic, email));
  if (!res.ok) return null;
  if (!res.value || typeof res.value !== "object") return false;
  const v = res.value as Partial<WaitlistSubscriber>;
  return typeof v.email === "string" && typeof v.confirmedAt === "string";
}

/** Persist a confirmed waitlist subscriber. Returns false if the database write failed. */
export async function confirmWaitlistEmail(
  topic: WaitlistTopic,
  email: string,
  now = new Date(),
): Promise<boolean> {
  const clean = email.trim().toLowerCase();
  const payload: WaitlistSubscriber = {
    email: clean,
    topic,
    confirmedAt: now.toISOString(),
  };
  return writeValue(waitlistKey(topic, clean), payload, null);
}

/** Immediately delete a waitlist subscriber row on unsubscribe. Idempotent; returns false on DB error. */
export async function removeWaitlistEmail(topic: WaitlistTopic, email: string): Promise<boolean> {
  try {
    await getDb().delete(appValues).where(eq(appValues.key, waitlistKey(topic, email)));
    return true;
  } catch (err) {
    if (isMissingTable(err)) return true;
    console.error("[waitlist] remove failed:", String((err as Error)?.message ?? err).slice(0, 120));
    return false;
  }
}

/** List all confirmed subscriber emails for a topic (for operator drop announcements). */
export async function confirmedWaitlistEmails(topic: WaitlistTopic): Promise<string[]> {
  const prefix = waitlistKeyPrefix(topic);
  // Next ASCII character after ':' (58) is ';' (59) so this uses the primary key B-tree range.
  const end = `${prefix.slice(0, -1)};`;
  try {
    const rows = await getDb()
      .select({ value: appValues.value })
      .from(appValues)
      .where(and(gte(appValues.key, prefix), lt(appValues.key, end)));
    const out: string[] = [];
    for (const r of rows) {
      if (!r.value || typeof r.value !== "object") continue;
      const v = r.value as Partial<WaitlistSubscriber>;
      if (v.topic === topic && typeof v.email === "string" && typeof v.confirmedAt === "string") {
        out.push(v.email.toLowerCase());
      }
    }
    return out;
  } catch (err) {
    if (isMissingTable(err)) return [];
    throw err;
  }
}
