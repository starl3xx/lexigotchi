import { NextResponse } from "next/server";
import { getPublishedXFeed } from "@/lib/xFeed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public first-party JSON feed of the latest published @lexigotchi X posts from Typefully.
 * Never exposes drafts, scheduled posts, or Typefully credentials.
 */
export async function GET() {
  const posts = await getPublishedXFeed();
  const cacheControl = posts.length > 0
    ? "public, s-maxage=600, stale-while-revalidate=3600"
    : "public, s-maxage=60, stale-while-revalidate=300";
  return NextResponse.json(
    { posts },
    {
      headers: {
        "Cache-Control": cacheControl,
      },
    },
  );
}
