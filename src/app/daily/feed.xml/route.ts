import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { tierFn } from "@/lib/rarity";
import { collabSoon } from "@/lib/raritySoon";
import { buildDailyRssXml } from "@/lib/seo";
import { fmtWord } from "@/lib/wordAmount";
import { worldSoon } from "@/lib/worldSnapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

function shortAddr(addr: string): string {
  return addr.length >= 12 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

/**
 * GET /daily/feed.xml — RSS 2.0 feed of Lexigotchi’s daily secret word reveals on Base.
 * Held-back days stay redacted (never naming the word or set) via `worldSoon()`'s `sealDraws`.
 */
export async function GET() {
  const unit = NETWORK.isTestnet ? "test $WORD" : "$WORD";
  if (!isSuiteDeployed()) {
    return new Response(buildDailyRssXml([]), {
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  const [world, collab] = await Promise.all([worldSoon(6_000).catch(() => null), collabSoon()]);
  if (!world?.body.live || !world.body.draws) {
    return new Response("Daily archive temporarily unavailable", {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
  const tierOf = tierFn(collab);
  const draws = world.body.draws;
  const profiles = world.body.profiles ?? {};

  const xml = buildDailyRssXml(
    draws.map((d) => {
      const face = d.winner ? (profiles[d.winner] ?? profiles[d.winner.toLowerCase()]) : undefined;
      const winnerLabel = d.winner ? (face?.username ? `@${face.username}` : shortAddr(d.winner)) : null;
      return {
        day: d.day,
        word: d.held ? null : d.word,
        held: d.held === true,
        tier: d.word && !d.held ? tierOf(d.word) : null,
        winnerLabel,
        amountText: d.amount !== undefined ? fmtWord(d.amount) : null,
        rolledText: d.rolled !== undefined ? fmtWord(d.rolled) : null,
        unit,
      };
    }),
  );

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900",
    },
  });
}
