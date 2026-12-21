/**
 * First-party cached feed of @lexigotchi posts that have ALREADY been published to X via Typefully.
 *
 * The landing page's floating X popup reads `/api/x-feed` (never X directly, never third-party
 * embeds). Only drafts whose status is `"published"`, with X enabled, a valid `x_published_url`
 * status link, a past publish timestamp, and public visibility (`subscribers_only !== true`) are
 * exposed. Attached images are proxied through `/api/x-feed/media/[mediaId]` and gated strictly to
 * media IDs belonging to those published posts.
 */
import {
  getDraftDetail,
  getMediaStatus,
  listPublishedXDrafts,
  typefullyConfigured,
  type DraftListItem,
  type TypefullyMedia,
} from "./typefully";
import type { PublishedXPost } from "./xFeedFormat";

export { formatXPostDate, tokenizeXPost, type PostToken, type PublishedXPost } from "./xFeedFormat";

interface InternalMediaEntry {
  url: string;
  mime: string;
}

interface FeedCache {
  posts: PublishedXPost[];
  media: Map<string, InternalMediaEntry>;
  fetchedAt: number;
  expiresAt: number;
}

/** Maximum posts rotated in the floating popup. */
export const MAX_FEED_POSTS = 5;
/** Fetch extra published items from Typefully in case a couple lack X URLs or are video/empty. */
const LIST_LIMIT = 12;
const CACHE_FRESH_MS = 10 * 60_000;
const CACHE_PARTIAL_MS = 60_000;
const CACHE_STALE_MS = 60 * 60_000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const X_HOSTS = new Set(["x.com", "www.x.com", "twitter.com", "www.twitter.com"]);
const X_STATUS_PATH_RE = /^\/[A-Za-z0-9_]{1,30}\/status\/\d+(?:\/.*)?$/;
const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif", "image/avif"]);

let cache: FeedCache | null = null;
let inFlight: Promise<FeedCache> | null = null;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/** Verifies a Typefully `x_published_url` is a real public X/Twitter status URL. */
export function isPublishedXStatusUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && X_HOSTS.has(parsed.hostname.toLowerCase()) && X_STATUS_PATH_RE.test(parsed.pathname);
  } catch {
    return false;
  }
}

/** Rejects non-HTTPS or local/private hostnames before any server-side media fetch. */
export function isSafeMediaUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
    // Block raw IPv4 / IPv6 literals to avoid loopback / link-local / metadata ranges.
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) return false;
    return true;
  } catch {
    return false;
  }
}

export function isAllowedImageMime(mime: string | null | undefined): mime is string {
  if (!mime) return false;
  const base = mime.split(";")[0].trim().toLowerCase();
  return ALLOWED_IMAGE_MIMES.has(base);
}

/** Collapses line breaks and strips any stray Typefully comment markers for compact card display. */
export function cleanPostText(raw: string): string {
  return raw
    .replace(/<\/?typ:[^>]+>/gi, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\s*\n+\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function pickPublishedAt(item: DraftListItem): string | null {
  const raw = item.x_post_published_at || item.published_at || null;
  if (!raw) return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return null;
  // Never surface anything dated in the future (allow 60s clock skew).
  if (ms > Date.now() + 60_000) return null;
  return new Date(ms).toISOString();
}

function pickImageFromMedia(m: TypefullyMedia): InternalMediaEntry | null {
  if (m.status !== "ready" || !isAllowedImageMime(m.mime)) return null;
  const urls = m.media_urls;
  if (!urls) return null;
  const candidate = urls.small ?? urls.medium ?? urls.original ?? null;
  if (!isSafeMediaUrl(candidate)) return null;
  return { url: candidate, mime: m.mime.split(";")[0].trim().toLowerCase() };
}

type Fetch = typeof fetch;

/** Fetches fresh published X posts directly from Typefully (uncached). */
export async function fetchPublishedXFeed(
  f: Fetch = fetch,
): Promise<{ posts: PublishedXPost[]; media: Map<string, InternalMediaEntry>; partialFailure: boolean }> {
  const media = new Map<string, InternalMediaEntry>();
  if (!typefullyConfigured()) return { posts: [], media, partialFailure: false };

  const listed = await listPublishedXDrafts(LIST_LIMIT, f);
  const candidates = listed
    .filter((d) => d.status === "published" && d.x_post_enabled === true && isPublishedXStatusUrl(d.x_published_url))
    .map((d) => ({ draft: d, publishedAt: pickPublishedAt(d) }))
    .filter((x): x is { draft: DraftListItem; publishedAt: string } => x.publishedAt !== null)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, MAX_FEED_POSTS + 3);

  if (candidates.length === 0) return { posts: [], media, partialFailure: false };

  const details = await Promise.allSettled(candidates.map((c) => getDraftDetail(c.draft.id, f)));

  let partialFailure = false;
  const built: { post: PublishedXPost; firstMediaId: string | null }[] = [];
  for (let i = 0; i < candidates.length && built.length < MAX_FEED_POSTS; i++) {
    const res = details[i];
    if (res.status !== "fulfilled") {
      partialFailure = true;
      continue;
    }
    const detail = res.value;
    if (detail.status !== "published" || detail.platforms?.x?.enabled !== true) continue;
    if (!isPublishedXStatusUrl(detail.x_published_url ?? candidates[i].draft.x_published_url)) continue;

    const firstPost = detail.platforms.x.posts?.[0];
    if (!firstPost || firstPost.subscribers_only) continue;

    const text = cleanPostText(firstPost.text ?? detail.preview ?? "");
    if (!text) continue;

    const firstMediaId = firstPost.media_ids?.find((id) => isUuid(id)) ?? null;
    built.push({
      firstMediaId,
      post: {
        id: String(detail.id),
        text,
        publishedAt: candidates[i].publishedAt,
        url: (detail.x_published_url ?? candidates[i].draft.x_published_url)!,
        imageUrl: null,
        imageAlt: "",
      },
    });
  }

  // If every candidate detail call failed transiently, let the caller keep stale cache instead of caching [].
  if (built.length === 0 && partialFailure) {
    throw new Error("Typefully draft detail calls failed");
  }

  // Resolve thumbnails in parallel for any posts with a UUID media attachment.
  const mediaIds = built.map((b) => b.firstMediaId);
  const mediaChecks = await Promise.allSettled(
    mediaIds.map((id) => (id ? getMediaStatus(id, f) : Promise.resolve(null))),
  );

  for (let i = 0; i < built.length; i++) {
    const id = mediaIds[i];
    const check = mediaChecks[i];
    if (!id) continue;
    if (check.status !== "fulfilled") {
      partialFailure = true;
      continue;
    }
    if (!check.value) continue;
    const resolved = pickImageFromMedia(check.value);
    if (!resolved) continue;
    media.set(id, resolved);
    built[i].post.imageUrl = `/api/x-feed/media/${id}`;
    built[i].post.imageAlt = cleanPostText(check.value.alt_text ?? "") || "Image from @lexigotchi on X";
  }

  return { posts: built.map((b) => b.post), media, partialFailure };
}

async function loadCache(f: Fetch = fetch, force = false): Promise<FeedCache> {
  const now = Date.now();
  if (!force && cache && now < cache.expiresAt) return cache;
  if (!typefullyConfigured()) return { posts: [], media: new Map(), fetchedAt: now, expiresAt: now + CACHE_PARTIAL_MS };

  if (!inFlight) {
    inFlight = fetchPublishedXFeed(f)
      .then((res) => {
        const doneAt = Date.now();
        // When a partial Typefully failure drops posts/thumbnails, prefer a warm stale cache over a degraded one
        // without extending `fetchedAt`, and retry soon instead of locking a degraded result for 10 minutes.
        if (res.partialFailure && cache && doneAt - cache.fetchedAt < CACHE_STALE_MS && cache.posts.length >= res.posts.length) {
          cache = { ...cache, expiresAt: doneAt + CACHE_PARTIAL_MS };
          return cache;
        }
        const next: FeedCache = {
          posts: res.posts,
          media: res.media,
          fetchedAt: doneAt,
          expiresAt: doneAt + (res.partialFailure ? CACHE_PARTIAL_MS : CACHE_FRESH_MS),
        };
        cache = next;
        return next;
      })
      .catch((err) => {
        const doneAt = Date.now();
        if (cache && doneAt - cache.fetchedAt < CACHE_STALE_MS) {
          cache = { ...cache, expiresAt: doneAt + CACHE_PARTIAL_MS };
          return cache;
        }
        console.warn("[x-feed] Typefully fetch failed:", err instanceof Error ? err.message : String(err));
        return { posts: [], media: new Map(), fetchedAt: doneAt, expiresAt: doneAt + CACHE_PARTIAL_MS };
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

/** Returns cached published X posts (up to 5), newest first. Empty array if unconfigured or unavailable. */
export async function getPublishedXFeed(f: Fetch = fetch): Promise<PublishedXPost[]> {
  const data = await loadCache(f);
  return data.posts;
}

/**
 * Resolves the upstream image URL for a `mediaId` ONLY if that ID is attached to one of the
 * currently cached published X posts (never exposes unpublished drafts or arbitrary media IDs).
 */
export async function resolvePublishedXMedia(
  mediaId: string,
  opts: { refreshUrl?: boolean; fetch?: Fetch } = {},
): Promise<InternalMediaEntry | null> {
  if (!isUuid(mediaId) || !typefullyConfigured()) return null;
  const f = opts.fetch ?? fetch;
  const data = await loadCache(f);
  const entry = data.media.get(mediaId);
  if (!entry) return null;
  if (!opts.refreshUrl) return entry;

  // Refresh a possibly-expired presigned URL for an already-authorized published media ID.
  try {
    const fresh = await getMediaStatus(mediaId, f);
    const picked = pickImageFromMedia(fresh);
    if (!picked) return null;
    data.media.set(mediaId, picked);
    return picked;
  } catch {
    return null;
  }
}

/** Clears the in-memory feed cache (for tests). */
export function resetXFeedCacheForTests(): void {
  cache = null;
  inFlight = null;
}
