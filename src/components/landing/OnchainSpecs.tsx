/**
 * Technical ownership breakdown ("Built on Base: what’s actually onchain") on the landing page.
 *
 * Lives in its own file so the messaging guardrail (`tests/copy-rules.test.ts`) can keep "NFT"
 * scoped strictly to this technical specs block while protecting every other player-facing string.
 */
import { WORDS } from "@/lib/howItWorks";

/** `example`: a word the game offers (decisions.md #111), or null while they can't be read. */
export function OnchainSpecs({ example }: { example: string | null }) {
  return (
    <div className="cel mt-8 rounded-2xl bg-card p-6 sm:p-7">
      <div className="flex flex-wrap items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- official Base Square mark (brand.base.org) */}
        <img
          src="/base-icon.png"
          alt=""
          aria-hidden
          width={28}
          height={28}
          loading="lazy"
          decoding="async"
          className="h-7 w-7 shrink-0"
          draggable={false}
        />
        <h3 className="font-display text-xl font-extrabold">Built on Base: what’s actually onchain</h3>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border-2 border-ink/20 bg-paper p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display text-sm font-extrabold">Letters</h4>
            <span className="fact rounded-full border-[1.25px] border-ink/25 bg-card px-2 py-0.5 text-xs">ERC-1155</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink/70">
            Capped-supply letter NFTs on Base (a–z and A–Z). Trade individual letters on the Market or lock five to claim a word.
          </p>
        </div>

        <div className="rounded-xl border-2 border-ink/20 bg-paper p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display text-sm font-extrabold">Words</h4>
            <span className="fact rounded-full border-[1.25px] border-ink/25 bg-card px-2 py-0.5 text-xs">ERC-721 · 1 of 1</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink/70">
            Each of the {WORDS} dictionary words is a 1-of-1 NFT on Base. Only one wallet can hold {example ?? "a word"} at a time: keep it, sell it, or dissolve it.
          </p>
        </div>

        <div className="rounded-xl border-2 border-ink/20 bg-paper p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display text-sm font-extrabold">Fairness and contracts</h4>
            <span className="fact rounded-full border-[1.25px] border-ink/25 bg-card px-2 py-0.5 text-xs">Open source</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink/70">
            Rolls use onchain commit-reveal, and every daily jackpot word is locked onchain before launch. Zero server lock-in; contracts verified on Basescan.
          </p>
        </div>
      </div>
    </div>
  );
}
