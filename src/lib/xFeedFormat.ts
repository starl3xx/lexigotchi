/**
 * Client-safe types and formatting helpers for the landing page's floating X popup.
 * Kept separate from `src/lib/xFeed.ts` so client components never import server Typefully code.
 */

/** Public shape returned by `GET /api/x-feed`. */
export interface PublishedXPost {
  id: string;
  text: string;
  publishedAt: string;
  url: string;
  imageUrl: string | null;
  imageAlt: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** Formats an ISO UTC timestamp as a short calendar date (e.g. "Dec 21"). */
export function formatXPostDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export interface PostToken {
  text: string;
  accent: boolean;
}

/** Splits post text into plain and highlighted (`#tag`, `$WORD`, `@handle`) spans safely without HTML. */
export function tokenizeXPost(text: string): PostToken[] {
  const re = /(^|[\s([{"'“])((?:#[A-Za-z0-9_]+|\$[A-Za-z][A-Za-z0-9_]*|@[A-Za-z0-9_]{1,15}))/g;
  const out: PostToken[] = [];
  let cursor = 0;
  for (const m of text.matchAll(re)) {
    const fullIndex = m.index ?? 0;
    const lead = m[1] ?? "";
    const token = m[2] ?? "";
    const tokenStart = fullIndex + lead.length;
    if (tokenStart > cursor) {
      out.push({ text: text.slice(cursor, tokenStart), accent: false });
    }
    out.push({ text: token, accent: true });
    cursor = tokenStart + token.length;
  }
  if (cursor < text.length) {
    out.push({ text: text.slice(cursor), accent: false });
  }
  return out;
}
