import { NextResponse } from "next/server";
import { normalizeBuildId } from "@/lib/appVersion";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/version — lightweight build stamp endpoint used by open `/play` tabs and Farcaster
 * mini-app sessions to gently notice when a newer deployment has gone live.
 */
export function GET() {
  const buildId = normalizeBuildId(process.env.NEXT_PUBLIC_BUILD_ID ?? "");
  return NextResponse.json(
    { buildId },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}
