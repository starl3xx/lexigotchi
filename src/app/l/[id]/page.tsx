import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LiveLetter } from "@/components/live/LiveLetter";
import { svgDataUri } from "@/lib/cardArt/engrave";
import { paperField } from "@/lib/cardArt/paper";
import { ALPHABET } from "@/lib/economy";
import { LETTER_IDS, parseLetterId } from "@/lib/letterMetadata";

/**
 * A letter's live page: the page its token's metadata names as `animation_url` (lib/nftCard;
 * decisions.md #73, part 3). The letter's own character, alive, on the paper its still picture
 * stands on (lib/cardArt/paper), laid out as the still is: the letter at the same share of the
 * frame, the medallion behind it.
 *
 * A letter id never changes what it is, so the page reads nothing: the 52 are made when the game
 * is built. The id is decimal, or the 64 hex digits ERC-1155 writes; anything else is a 404.
 */
export const metadata: Metadata = {
  title: "A letter · Lexigotchi",
  robots: { index: false, follow: false },
  openGraph: null,
  twitter: null,
};

export function generateStaticParams() {
  return Array.from({ length: LETTER_IDS }, (_, id) => ({ id: String(id) }));
}

/** The letter's own square, in the paper's units, and how many times as wide the paper is drawn (globals.css, .live-paper). */
const SQUARE = 1000;
const SPREAD = 3;
let paper: string | null = null;

export default async function LiveLetterPage({ params }: { params: Promise<{ id: string }> }) {
  const id = parseLetterId((await params).id);
  if (id === null) notFound();
  const upper = id >= 26;
  const L = ALPHABET[id % 26];
  paper ??= svgDataUri(paperField(SQUARE, SPREAD));
  const ground: CSSProperties = { backgroundImage: `url("${paper}")` };
  return (
    <main className="live live-paper" style={ground}>
      <h1 className="sr-only">{upper ? `UPPERCASE ${L}` : `lowercase ${L.toLowerCase()}`}</h1>
      <LiveLetter char={upper ? L : L.toLowerCase()} upper={upper} />
    </main>
  );
}
