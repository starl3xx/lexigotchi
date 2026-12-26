/**
 * Pre-wallet collab-drop email waitlist (double opt-in, stateless HMAC tokens).
 *
 * No email address is written to Postgres until the owner clicks Confirm in their inbox:
 * the confirmation link carries a signed payload (`e`, `t`, `x`) verified with `timingSafeEqual`
 * against `PROFILE_SESSION_SECRET`. Unsubscribe links carry a signed `{ e, t }` token and work
 * forever (RFC 8058 one-click POST or browser GET -> POST confirmation), deleting the stored row
 * immediately.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { profileSecret } from "@/lib/profile/session";
import { normalizeEmail } from "@/lib/notify/email";

export const WAITLIST_TOPICS = ["collabs"] as const;
export type WaitlistTopic = (typeof WAITLIST_TOPICS)[number];

/** How long a double-opt-in confirmation link stays valid (48 hours). */
export const WAITLIST_CONFIRM_TTL_MS = 48 * 60 * 60 * 1000;

const SITE = "https://lexigotchi.fun";

export function parseWaitlistTopic(raw: unknown): WaitlistTopic | null {
  if (raw === undefined || raw === null || raw === "") return "collabs";
  return typeof raw === "string" && (WAITLIST_TOPICS as readonly string[]).includes(raw) ? (raw as WaitlistTopic) : null;
}

/** Stable lowercase SHA-256 prefix for rate-limiting and `app_values` keys without exposing emails in keys/logs. */
export function waitlistEmailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);
}

/** `app_values` key prefix for a waitlist topic (range-scannable on the primary key B-tree). */
export function waitlistKeyPrefix(topic: WaitlistTopic): string {
  return `waitlist:${topic}:`;
}

/** Primary key in `app_values` for one confirmed subscriber on one topic. */
export function waitlistKey(topic: WaitlistTopic, email: string): string {
  return `${waitlistKeyPrefix(topic)}${waitlistEmailHash(email)}`;
}

function mac(secret: string, purpose: string, payload: string): string {
  return createHmac("sha256", secret).update(`${purpose}|${payload}`).digest("hex").slice(0, 32);
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function makeWaitlistConfirmToken(
  secret: string,
  topic: WaitlistTopic,
  email: string,
  now = Date.now(),
): string {
  const exp = Math.floor((now + WAITLIST_CONFIRM_TTL_MS) / 1000);
  const payload = Buffer.from(JSON.stringify({ e: email.trim().toLowerCase(), t: topic, x: exp })).toString("base64url");
  return `${payload}.${mac(secret, "waitlist-confirm", payload)}`;
}

export function verifyWaitlistConfirmToken(
  secret: string,
  token: string | null | undefined,
  now = Date.now(),
): { topic: WaitlistTopic; email: string } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !/^[0-9a-f]{32}$/.test(sig)) return null;
  if (!safeEqual(sig, mac(secret, "waitlist-confirm", payload))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      e?: unknown;
      t?: unknown;
      x?: unknown;
    };
    const email = normalizeEmail(parsed.e);
    const topic = parseWaitlistTopic(parsed.t);
    if (!email || !topic || typeof parsed.x !== "number" || !Number.isFinite(parsed.x)) return null;
    if (parsed.x * 1000 < now) return null;
    return { topic, email };
  } catch {
    return null;
  }
}

export function makeWaitlistUnsubToken(secret: string, topic: WaitlistTopic, email: string): string {
  const payload = Buffer.from(JSON.stringify({ e: email.trim().toLowerCase(), t: topic })).toString("base64url");
  return `${payload}.${mac(secret, "waitlist-unsub", payload)}`;
}

export function verifyWaitlistUnsubToken(
  secret: string,
  token: string | null | undefined,
): { topic: WaitlistTopic; email: string } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !/^[0-9a-f]{32}$/.test(sig)) return null;
  if (!safeEqual(sig, mac(secret, "waitlist-unsub", payload))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      e?: unknown;
      t?: unknown;
    };
    const email = normalizeEmail(parsed.e);
    const topic = parseWaitlistTopic(parsed.t);
    if (!email || !topic) return null;
    return { topic, email };
  } catch {
    return null;
  }
}

export function waitlistConfirmUrl(topic: WaitlistTopic, email: string, now = Date.now()): string | null {
  const secret = profileSecret();
  if (!secret) return null;
  return `${SITE}/api/waitlist/confirm?t=${encodeURIComponent(makeWaitlistConfirmToken(secret, topic, email, now))}`;
}

export function waitlistUnsubscribeUrl(topic: WaitlistTopic, email: string): string | null {
  const secret = profileSecret();
  if (!secret) return null;
  return `${SITE}/api/waitlist/unsubscribe?t=${encodeURIComponent(makeWaitlistUnsubToken(secret, topic, email))}`;
}
