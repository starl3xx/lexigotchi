import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  cleanPostText,
  fetchPublishedXFeed,
  formatXPostDate,
  getPublishedXFeed,
  isAllowedImageMime,
  isPublishedXStatusUrl,
  isSafeMediaUrl,
  resetXFeedCacheForTests,
  resolvePublishedXMedia,
  tokenizeXPost,
} from "@/lib/xFeed";

const IMG_ID = "550e8400-e29b-41d4-a716-446655440000";
const VIDEO_ID = "660e8400-e29b-41d4-a716-446655440001";
const DRAFT_IMG_ID = "770e8400-e29b-41d4-a716-446655440002";

function makeFakeFetch(handlers: Record<string, { status?: number; json: unknown }>) {
  const calls: string[] = [];
  const f = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const key = url.replace("https://api.typefully.com/v2", "");
    const hit = handlers[key];
    if (!hit) return new Response(JSON.stringify({ error: { message: "not found" } }), { status: 404 });
    return new Response(JSON.stringify(hit.json), { status: hit.status ?? 200 });
  }) as typeof fetch;
  return { f, calls };
}

describe("xFeed Typefully published posts", () => {
  beforeEach(() => {
    resetXFeedCacheForTests();
    vi.stubEnv("TYPEFULLY_API_KEY", "tf-test-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetXFeedCacheForTests();
  });

  it("returns only drafts that are actually published to X, sorted newest first, and proxies only image media", async () => {
    const past1 = "2026-12-20T15:00:00.000Z";
    const past2 = "2026-12-21T10:30:00.000Z";
    const future = new Date(Date.now() + 86_400_000).toISOString();

    const { f, calls } = makeFakeFetch({
      "/social-sets/372033/drafts?status=published&order_by=-published_at&limit=12": {
        json: {
          results: [
            // Scheduled draft (must be excluded even if returned)
            {
              id: 1,
              status: "scheduled",
              x_post_enabled: true,
              x_published_url: "https://x.com/lexigotchi/status/111",
              published_at: past2,
            },
            // Published but no x_published_url (must be excluded)
            {
              id: 2,
              status: "published",
              x_post_enabled: true,
              x_published_url: null,
              published_at: past2,
            },
            // Published with future timestamp (must be excluded)
            {
              id: 3,
              status: "published",
              x_post_enabled: true,
              x_published_url: "https://x.com/lexigotchi/status/333",
              published_at: future,
            },
            // Valid published post with video (text shown, no broken thumbnail)
            {
              id: 4,
              status: "published",
              x_post_enabled: true,
              x_published_url: "https://x.com/lexigotchi/status/444",
              x_post_published_at: past1,
            },
            // Valid newer published post with PNG image
            {
              id: 5,
              status: "published",
              x_post_enabled: true,
              x_published_url: "https://x.com/lexigotchi/status/555",
              x_post_published_at: past2,
            },
            // Subscribers-only published post (must be excluded)
            {
              id: 6,
              status: "published",
              x_post_enabled: true,
              x_published_url: "https://x.com/lexigotchi/status/666",
              x_post_published_at: past1,
            },
          ],
          count: 6,
          limit: 12,
          offset: 0,
        },
      },
      "/social-sets/372033/drafts/5?exclude_comment_markers=true": {
        json: {
          id: 5,
          status: "published",
          x_published_url: "https://x.com/lexigotchi/status/555",
          platforms: {
            x: {
              enabled: true,
              posts: [{ text: "Mainnet opens tomorrow!\n\nCollect $WORD on Base #Lexigotchi", media_ids: [IMG_ID] }],
            },
          },
        },
      },
      "/social-sets/372033/drafts/4?exclude_comment_markers=true": {
        json: {
          id: 4,
          status: "published",
          x_published_url: "https://x.com/lexigotchi/status/444",
          platforms: {
            x: {
              enabled: true,
              posts: [{ text: "Today’s draw is live.", media_ids: [VIDEO_ID] }],
            },
          },
        },
      },
      "/social-sets/372033/drafts/6?exclude_comment_markers=true": {
        json: {
          id: 6,
          status: "published",
          x_published_url: "https://x.com/lexigotchi/status/666",
          platforms: {
            x: {
              enabled: true,
              posts: [{ text: "Subscribers only secret", subscribers_only: true }],
            },
          },
        },
      },
      [`/social-sets/372033/media/${IMG_ID}`]: {
        json: {
          media_id: IMG_ID,
          file_name: "card.png",
          mime: "image/png",
          status: "ready",
          alt_text: "MAGIC card",
          media_urls: {
            small: "https://cdn.typefully.com/resized/card-600.png",
            original: "https://cdn.typefully.com/original/card.png",
          },
        },
      },
      [`/social-sets/372033/media/${VIDEO_ID}`]: {
        json: {
          media_id: VIDEO_ID,
          file_name: "loop.mp4",
          mime: "video/mp4",
          status: "ready",
          media_urls: { original: "https://cdn.typefully.com/original/loop.mp4" },
        },
      },
    });

    const { posts, media } = await fetchPublishedXFeed(f);
    expect(posts).toEqual([
      {
        id: "5",
        text: "Mainnet opens tomorrow! Collect $WORD on Base #Lexigotchi",
        publishedAt: past2,
        url: "https://x.com/lexigotchi/status/555",
        imageUrl: `/api/x-feed/media/${IMG_ID}`,
        imageAlt: "MAGIC card",
      },
      {
        id: "4",
        text: "Today’s draw is live.",
        publishedAt: past1,
        url: "https://x.com/lexigotchi/status/444",
        imageUrl: null,
        imageAlt: "",
      },
    ]);
    expect(media.get(IMG_ID)).toEqual({
      url: "https://cdn.typefully.com/resized/card-600.png",
      mime: "image/png",
    });
    expect(media.has(VIDEO_ID)).toBe(false);
    // Never requests detail for scheduled/null/future drafts
    expect(calls.some((u) => u.includes("/drafts/1"))).toBe(false);
    expect(calls.some((u) => u.includes("/drafts/2"))).toBe(false);
    expect(calls.some((u) => u.includes("/drafts/3"))).toBe(false);
  });

  it("gates media resolution strictly to media IDs present in published posts", async () => {
    const past = "2026-12-21T10:00:00.000Z";
    const { f } = makeFakeFetch({
      "/social-sets/372033/drafts?status=published&order_by=-published_at&limit=12": {
        json: {
          results: [
            { id: 10, status: "published", x_post_enabled: true, x_published_url: "https://x.com/lexigotchi/status/10", x_post_published_at: past },
          ],
          count: 1,
          limit: 12,
          offset: 0,
        },
      },
      "/social-sets/372033/drafts/10?exclude_comment_markers=true": {
        json: {
          id: 10,
          status: "published",
          x_published_url: "https://x.com/lexigotchi/status/10",
          platforms: { x: { enabled: true, posts: [{ text: "Live post", media_ids: [IMG_ID] }] } },
        },
      },
      [`/social-sets/372033/media/${IMG_ID}`]: {
        json: {
          media_id: IMG_ID,
          file_name: "ok.jpg",
          mime: "image/jpeg",
          status: "ready",
          media_urls: { small: "https://cdn.typefully.com/ok.jpg" },
        },
      },
    });

    await getPublishedXFeed(f);
    expect(await resolvePublishedXMedia(IMG_ID, { fetch: f })).toEqual({
      url: "https://cdn.typefully.com/ok.jpg",
      mime: "image/jpeg",
    });
    // Arbitrary/unpublished draft media UUID is rejected
    expect(await resolvePublishedXMedia(DRAFT_IMG_ID, { fetch: f })).toBeNull();
    expect(await resolvePublishedXMedia("not-a-uuid", { fetch: f })).toBeNull();
  });

  it("returns empty array cleanly when TYPEFULLY_API_KEY is unset", async () => {
    vi.stubEnv("TYPEFULLY_API_KEY", "");
    expect(await getPublishedXFeed()).toEqual([]);
  });

  it("validates URLs, MIME types, dates, text cleanup, and token highlighting", () => {
    expect(isPublishedXStatusUrl("https://x.com/lexigotchi/status/2134979433039810794")).toBe(true);
    expect(isPublishedXStatusUrl("https://twitter.com/lexigotchi/status/123")).toBe(true);
    expect(isPublishedXStatusUrl("https://evil.com/lexigotchi/status/123")).toBe(false);
    expect(isPublishedXStatusUrl("http://x.com/lexigotchi/status/123")).toBe(false);

    expect(isSafeMediaUrl("https://cdn.typefully.com/a.png")).toBe(true);
    expect(isSafeMediaUrl("http://cdn.typefully.com/a.png")).toBe(false);
    expect(isSafeMediaUrl("https://localhost/a.png")).toBe(false);
    expect(isSafeMediaUrl("https://169.254.169.254/latest/meta-data")).toBe(false);

    expect(isAllowedImageMime("image/png; charset=utf-8")).toBe(true);
    expect(isAllowedImageMime("image/svg+xml")).toBe(false);
    expect(isAllowedImageMime("video/mp4")).toBe(false);

    expect(cleanPostText("Hello <typ:comment-thread id=\"1\">world</typ:comment-thread>\n\n  again")).toBe("Hello world again");
    expect(formatXPostDate("2026-12-21T11:48:57.000Z")).toBe("Dec 21");

    expect(tokenizeXPost("Stake $WORD with @lexigotchi #Base")).toEqual([
      { text: "Stake ", accent: false },
      { text: "$WORD", accent: true },
      { text: " with ", accent: false },
      { text: "@lexigotchi", accent: true },
      { text: " ", accent: false },
      { text: "#Base", accent: true },
    ]);
  });
});
