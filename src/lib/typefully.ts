/**
 * The game's X account posts through Typefully (social set 372033, X only), never the X API
 * (`.claude/rules/shares.md`). This is the server's own client for Typefully's REST API v2, for
 * the posts the owner let go out by themselves (decisions.md #127: the daily reveal and a Mythic
 * word, lib/xPosts). The Typefully connector in our chats is not something the server can call.
 *
 * - **The key is `TYPEFULLY_API_KEY`,** set in Vercel for Production only. Without it nothing is
 *   posted: `typefullyConfigured()` is false and the caller skips.
 * - **A picture or a video goes up first:** ask for an upload address (`media/upload`), PUT the
 *   bytes to it with NO headers at all (any header breaks the address's signature: a 403), then
 *   wait until Typefully says the file is "ready". Only then may a post name it. The X post's
 *   6 MB video was ready within seconds of its PUT (2026-12-05); it is given `VIDEO_READY_MS`.
 * - **`publish_at: "now"` publishes at once,** but Typefully answers before X does: a 201 means
 *   the post was handed over. `publishPost` then asks after it until Typefully's job is
 *   "finished", and reads how it went from the post's `status` ("published", or "error" when X
 *   refused it), since "finished" alone means only that the job is done.
 * - **A refusal says so** (`TypefullyRefused` from the call that makes the post, or a post whose
 *   status is "error"): nothing was posted, and the caller may try again later. Anything else (a
 *   timeout, a 5xx, a failed ask after the post was made, a job still running when we stop asking)
 *   may have posted, so the caller keeps its send-once mark.
 */

const API = "https://api.typefully.com/v2";
/** Lexigotchi's social set: X only (@lexigotchi). Not a secret: it does nothing without the key. */
export const TYPEFULLY_SOCIAL_SET = Number(process.env.TYPEFULLY_SOCIAL_SET_ID || 372033);
/** How long one call to Typefully may take. */
const CALL_MS = 15_000;
/** How long to wait for an uploaded picture to be ready, or a post to be published, and how often to ask. */
const READY_MS = 30_000;
/** A video gets longer to be ready, and to go up. */
export const VIDEO_READY_MS = 90_000;
const READY_EVERY_MS = 1_500;

export function typefullyConfigured(): boolean {
  return Boolean(process.env.TYPEFULLY_API_KEY);
}

/** Typefully said no (a 4xx): nothing was posted. `status` and Typefully's own code, never the key. */
export class TypefullyRefused extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(`Typefully refused (${status}${code ? ` ${code}` : ""}): ${message}`);
    this.name = "TypefullyRefused";
  }
}

type Fetch = typeof fetch;

async function call<T>(path: string, init: { method: "GET" | "POST"; body?: unknown }, f: Fetch): Promise<T> {
  const res = await f(`${API}${path}`, {
    method: init.method,
    headers: { Authorization: `Bearer ${process.env.TYPEFULLY_API_KEY}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(CALL_MS),
  });
  if (res.ok) return (await res.json()) as T;
  const err = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  const message = String(err?.error?.message ?? res.statusText).slice(0, 200);
  if (res.status >= 400 && res.status < 500) throw new TypefullyRefused(res.status, err?.error?.code ?? "", message);
  throw new Error(`Typefully ${res.status}: ${message}`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Uploads a picture or a video and waits until it is ready, then returns its id for a post's
 * `media_ids`. `fileName` names the type by its extension (".png", ".jpg", ".mp4"): letters,
 * numbers, hyphens, underscores, and periods only. `alt` is its description for screen readers.
 *
 * Bytes only, never a Blob: fetch sends a Blob's type as a Content-Type, which breaks the upload
 * address's signature (tests/typefully.test.ts).
 */
export async function uploadMedia(bytes: ArrayBuffer | Uint8Array, fileName: string, alt: string, f: Fetch = fetch, waitMs = READY_MS): Promise<string> {
  const set = TYPEFULLY_SOCIAL_SET;
  const { media_id, upload_url } = await call<{ media_id: string; upload_url: string }>(`/social-sets/${set}/media/upload`, { method: "POST", body: { file_name: fileName, alt_text: alt } }, f);
  // No headers at all: the address is signed for a bare PUT, and a Content-Type breaks it.
  const put = await f(upload_url, { method: "PUT", body: bytes as BodyInit, signal: AbortSignal.timeout(Math.max(CALL_MS, waitMs / 2)) });
  if (!put.ok) throw new Error(`the upload of ${fileName} failed: ${put.status}`);
  const until = Date.now() + waitMs;
  for (;;) {
    const m = await call<{ status: "processing" | "ready" | "failed"; error_reason?: string | null }>(`/social-sets/${set}/media/${media_id}`, { method: "GET" }, f);
    if (m.status === "ready") return media_id;
    if (m.status === "failed") throw new Error(`Typefully couldn’t use ${fileName}: ${String(m.error_reason ?? "no reason given").slice(0, 120)}`);
    if (Date.now() > until) throw new Error(`${fileName} wasn’t ready within ${waitMs / 1000} s`);
    await sleep(READY_EVERY_MS);
  }
}

/** A post that Typefully handed to X and X refused (its status is "error"): nothing was posted. */
export class TypefullyPostFailed extends Error {
  constructor(readonly id: number) {
    super(`Typefully couldn’t publish post ${id} to X (status "error")`);
    this.name = "TypefullyPostFailed";
  }
}

export interface DraftListItem {
  id: number;
  status: "draft" | "scheduled" | "published" | "publishing" | "error" | "planned";
  preview?: string | null;
  published_at?: string | null;
  x_post_published_at?: string | null;
  x_post_enabled?: boolean;
  x_published_url?: string | null;
}

export interface PagedDraftList {
  results: DraftListItem[];
  count: number;
  limit: number;
  offset: number;
}

export interface TypefullyXPostItem {
  text: string;
  media_ids?: string[];
  subscribers_only?: boolean;
}

export interface DraftDetail extends DraftListItem {
  publish_state?: "in_progress" | "finished" | null;
  platforms?: {
    x?: {
      enabled?: boolean;
      posts?: TypefullyXPostItem[];
    } | null;
  } | null;
}

export interface TypefullyMedia {
  media_id: string;
  file_name: string;
  mime?: string | null;
  status: "processing" | "ready" | "failed";
  error_reason?: string | null;
  alt_text?: string | null;
  media_urls?: Record<string, string> | null;
}

/** Lists drafts already published on this social set, newest published first. */
export async function listPublishedXDrafts(limit = 10, f: Fetch = fetch): Promise<DraftListItem[]> {
  const set = TYPEFULLY_SOCIAL_SET;
  const clamped = Math.max(1, Math.min(50, Math.floor(limit)));
  const page = await call<PagedDraftList>(
    `/social-sets/${set}/drafts?status=published&order_by=-published_at&limit=${clamped}`,
    { method: "GET" },
    f,
  );
  return Array.isArray(page.results) ? page.results : [];
}

/** Fetches one draft's full platform posts without internal comment markers. */
export async function getDraftDetail(draftId: number, f: Fetch = fetch): Promise<DraftDetail> {
  const set = TYPEFULLY_SOCIAL_SET;
  return call<DraftDetail>(`/social-sets/${set}/drafts/${draftId}?exclude_comment_markers=true`, { method: "GET" }, f);
}

/** Fetches one uploaded media item's status, MIME type, alt text, and resized URLs. */
export async function getMediaStatus(mediaId: string, f: Fetch = fetch): Promise<TypefullyMedia> {
  const set = TYPEFULLY_SOCIAL_SET;
  return call<TypefullyMedia>(`/social-sets/${set}/media/${mediaId}`, { method: "GET" }, f);
}

/**
 * Publishes one X post at once (plus an optional immediate self-reply as `posts[1]`), with the
 * pictures named, and waits to hear how it went. Returns the post's address on X, or null when
 * Typefully's job was still running when we stopped asking (it may still publish: the caller keeps
 * its mark). Throws `TypefullyRefused` or `TypefullyPostFailed` when nothing was posted.
 */
export async function publishPost(
  text: string,
  mediaIds: readonly string[] = [],
  f: Fetch = fetch,
  waitMs = READY_MS,
  reply?: string | null,
): Promise<{ id: number; url: string | null }> {
  const set = TYPEFULLY_SOCIAL_SET;
  const trimmedReply = reply?.trim() || "";
  const posts: TypefullyXPostItem[] = [
    { text, ...(mediaIds.length ? { media_ids: [...mediaIds] } : {}) },
    ...(trimmedReply ? [{ text: trimmedReply }] : []),
  ];
  // Only this call may say "refused": once it answers, the post exists and is set to go out now.
  let d = await call<DraftDetail>(`/social-sets/${set}/drafts`, { method: "POST", body: { platforms: { x: { enabled: true, posts } }, publish_at: "now" } }, f);
  const until = Date.now() + waitMs;
  while (d.publish_state !== "finished") {
    if (Date.now() > until) return { id: d.id, url: null };
    await sleep(READY_EVERY_MS);
    try {
      d = await call<DraftDetail>(`/social-sets/${set}/drafts/${d.id}`, { method: "GET" }, f);
    } catch {
      // A failed ASK is not a failed post (Bugbot on #586): even a 4xx here comes after the post
      // was made, so it may be out. Say we don't know, and the caller keeps its mark.
      return { id: d.id, url: null };
    }
  }
  if (d.status === "error") throw new TypefullyPostFailed(d.id);
  return { id: d.id, url: d.x_published_url ?? null };
}
