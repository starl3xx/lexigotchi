import { NextResponse } from "next/server";
import { isAllowedImageMime, isSafeMediaUrl, isUuid, resolvePublishedXMedia } from "@/lib/xFeed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 10_000;

async function fetchImageBytes(url: string, redirectsLeft = 1): Promise<{ bytes: ArrayBuffer; contentType: string } | { status: number }> {
  if (!isSafeMediaUrl(url)) return { status: 400 };
  const res = await fetch(url, {
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (res.status >= 300 && res.status < 400 && redirectsLeft > 0) {
    const loc = res.headers.get("location");
    if (!loc) return { status: res.status };
    const nextUrl = new URL(loc, url).toString();
    return fetchImageBytes(nextUrl, redirectsLeft - 1);
  }
  if (!res.ok) return { status: res.status };
  const contentType = res.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  if (!isAllowedImageMime(contentType)) return { status: 415 };
  const len = Number(res.headers.get("content-length") ?? 0);
  if (Number.isFinite(len) && len > MAX_BYTES) return { status: 413 };
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return { status: 413 };
  return { bytes, contentType };
}

/**
 * Same-origin thumbnail proxy for images attached to published @lexigotchi X posts.
 * Only serves media UUIDs that belong to a currently published post in `/api/x-feed`.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ mediaId: string }> }) {
  const { mediaId } = await params;
  if (!isUuid(mediaId)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const entry = await resolvePublishedXMedia(mediaId);
  if (!entry) {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    let result = await fetchImageBytes(entry.url);
    // Presigned CDN URLs may expire between feed refreshes; re-resolve once on 403/410.
    if ("status" in result && (result.status === 403 || result.status === 410)) {
      const refreshed = await resolvePublishedXMedia(mediaId, { refreshUrl: true });
      if (refreshed) {
        result = await fetchImageBytes(refreshed.url);
      }
    }
    if ("status" in result) {
      return new NextResponse("Not found", { status: 404 });
    }
    return new NextResponse(result.bytes, {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
