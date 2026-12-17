import type { MetadataRoute } from "next";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { SITE_URL } from "@/lib/site";
import { worldNow } from "@/lib/worldSnapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_CLAIMED_WORDS = 5000;

/**
 * Dynamic XML sitemap (`/sitemap.xml`):
 * Lists core public pages plus publicly claimed one-of-one word cards (`/s/<WORD>`) from `worldNow()`
 * (which serves warm snapshots instantly and waits for the full scan on a cold instance rather than
 * dropping claimed words on a short timeout). Unclaimed and held-back words are never included.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${SITE_URL}/play`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/docs`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_URL}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
  ];

  if (!isSuiteDeployed()) return entries;

  const world = await worldNow().catch(() => null);
  if (!world?.body.live || !world.body.owners) return entries;

  const claimed = Object.keys(world.body.owners)
    .filter((w) => /^[A-Z]{5}$/.test(w))
    .sort()
    .slice(0, MAX_CLAIMED_WORDS);

  for (const word of claimed) {
    entries.push({
      url: `${SITE_URL}/s/${word}`,
      lastModified: world.body.at ? new Date(world.body.at) : now,
      changeFrequency: "weekly",
      priority: 0.5,
    });
  }

  return entries;
}
