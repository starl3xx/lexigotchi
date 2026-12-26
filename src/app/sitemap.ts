import type { MetadataRoute } from "next";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { SITE_URL } from "@/lib/site";
import { worldNow } from "@/lib/worldSnapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_CLAIMED_WORDS = 5000;
const MAX_COLLECTORS = 500;
const ADDRESS_RE = /^0x[0-9a-f]{40}$/i;

/**
 * Dynamic XML sitemap (`/sitemap.xml`):
 * Lists core public pages (`/`, `/play`, `/dictionary`, `/daily`, `/docs`), publicly claimed
 * one-of-one word cards (`/s/<WORD>`), and active onchain collector profiles (`/c/<account>`)
 * from `worldNow()` (using public onchain canonical account addresses so opted-out social handles
 * are never exposed). Unclaimed and held-back words are never included.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${SITE_URL}/play`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/dictionary`, lastModified: now, changeFrequency: "daily", priority: 0.85 },
    { url: `${SITE_URL}/daily`, lastModified: now, changeFrequency: "daily", priority: 0.85 },
    { url: `${SITE_URL}/docs`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_URL}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
  ];

  if (!isSuiteDeployed()) return entries;

  const world = await worldNow().catch(() => null);
  if (!world?.body.live || !world.body.owners) return entries;

  const updatedAt = world.body.at ? new Date(world.body.at) : now;
  const claimed = Object.keys(world.body.owners)
    .filter((w) => /^[A-Z]{5}$/.test(w))
    .sort()
    .slice(0, MAX_CLAIMED_WORDS);

  for (const word of claimed) {
    entries.push({
      url: `${SITE_URL}/s/${word}`,
      lastModified: updatedAt,
      changeFrequency: "weekly",
      priority: 0.5,
    });
  }

  // Active collector profiles: canonical onchain accounts holding >= 1 word or appearing on a board.
  const collectors = new Set<string>();
  for (const owner of Object.values(world.body.owners)) {
    const acct = world.accountOf(owner).toLowerCase();
    if (ADDRESS_RE.test(acct)) collectors.add(acct);
  }
  for (const rows of Object.values(world.body.boards ?? {})) {
    for (const row of rows) {
      const acct = world.accountOf(row.address).toLowerCase();
      if (ADDRESS_RE.test(acct)) collectors.add(acct);
    }
  }
  for (const acct of [...collectors].sort().slice(0, MAX_COLLECTORS)) {
    entries.push({
      url: `${SITE_URL}/c/${acct}`,
      lastModified: updatedAt,
      changeFrequency: "weekly",
      priority: 0.4,
    });
  }

  return entries;
}
