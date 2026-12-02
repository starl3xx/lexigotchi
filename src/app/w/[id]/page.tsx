import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LiveWordCard } from "@/components/live/LiveWordCard";
import type { Gild } from "@/components/game/TileCharacter";
import { tableImage } from "@/lib/cardArt/table";
import { NFT_SCENE } from "@/lib/nftCard";
import { readWord } from "@/lib/onchain/wordFacts";
import { showcaseBackPath, showcaseWordText } from "@/lib/showcase";

/**
 * A word's live card: the page its token's metadata names as `animation_url` (lib/nftCard;
 * decisions.md #73, part 3). A marketplace shows it in a frame where it shows the word's picture.
 *
 * - **It is only the card, on its table,** laid out as the still picture is (the same table, the
 *   card at the same share of the frame), so the picture and the page are one composition.
 * - **The chain decides what it shows,** read by the metadata's own reader each time the page is
 *   asked for: nothing in the address but the token's id, and nothing is kept between requests.
 *   A word nobody holds, or an id that is no word, is a 404. A read that failed shows no card at
 *   all (never one with a guessed case or rarity) and says to try again.
 * - **It works in a sandboxed frame,** where a page has no origin, no storage, and no cookies:
 *   it keeps nothing, it fetches nothing but its own files, and the fonts answer such a frame
 *   (next.config.mjs).
 * - No link picture and no place in a search engine: it is a frame's contents, not a page to visit.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "A word’s card · Lexigotchi",
  robots: { index: false, follow: false },
  openGraph: null,
  twitter: null,
};

/** The table the still stands on, at the still's own size, stretched to cover the frame. */
const TABLE = 2048;

export default async function LiveWordPage({ params }: { params: Promise<{ id: string }> }) {
  const read = await readWord((await params).id);
  if (!read.ok && read.reason !== "try_again") notFound();
  const table: CSSProperties = { backgroundImage: `url("${tableImage(TABLE, TABLE)}")` };
  if (!read.ok) {
    return (
      <main className="live live-table" style={table}>
        <p className="live-note">This card can’t be read right now. Try again in a moment.</p>
      </main>
    );
  }
  const { word, upper, level, number, tier } = read.facts;
  const text = showcaseWordText(word, upper);
  return (
    <main className="live live-table" style={table}>
      <h1 className="sr-only">{text}</h1>
      <LiveWordCard word={word} upper={[...upper]} text={text} tier={tier} number={number} gild={level as Gild} look={read.look} scene={NFT_SCENE} back={showcaseBackPath(text, level)} />
    </main>
  );
}
