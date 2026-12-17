import { buildLlmsTxt } from "@/lib/seo";

export const revalidate = 3600;

/**
 * GET /llms.txt — machine-readable site overview for AI answer engines and agents (llmstxt.org).
 */
export function GET() {
  return new Response(buildLlmsTxt(), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
