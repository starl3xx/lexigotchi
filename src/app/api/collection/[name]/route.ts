/**
 * `GET /api/collection/{words|letters}`: a collection's own metadata, what `contractURI()` points
 * at on Words and Letters (ERC-7572; decisions.md #73). A marketplace shows it at the top of the
 * collection's page: the name, the description, the picture, the link.
 *
 * The picture and the banner are files the site serves (lib/cardArt/collectionArt says what each
 * one is and why; decisions.md #73, part 2), each with its look's number in its name: a marketplace
 * keeps a picture by its address. After a change here, the owner's `setContractURI` (or a re-set of
 * the same address) emits `ContractURIUpdated()`, which tells marketplaces to read it again.
 */
import { NextResponse } from "next/server";
import { collectionArtPath } from "@/lib/cardArt/collectionArt";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";

const OPEN = { "Access-Control-Allow-Origin": "*" };

const COLLECTIONS = {
  words: {
    name: "Lexigotchi Words",
    symbol: "LEXIWORD",
    description:
      "Every five-letter word in Lexigotchi, one of one. Spell a word from your letters to claim it, raise its letters to UPPERCASE, stake it to earn, and ascend it. Its card shows its rarity, its number, and its case as they stand now.",
    image: () => `${SITE_URL}${collectionArtPath("words", "picture")}`,
    banner: () => `${SITE_URL}${collectionArtPath("words", "banner")}`,
  },
  letters: {
    name: "Lexigotchi Letters",
    symbol: "LEXILETTER",
    description:
      "The 52 letters of Lexigotchi: a to z, and A to Z raised by a roll. Mint them in packs, roll them to UPPERCASE, and spell words with them. The rarest five are the grails.",
    image: () => `${SITE_URL}${collectionArtPath("letters", "picture")}`,
    banner: () => `${SITE_URL}${collectionArtPath("letters", "banner")}`,
  },
  cosmetics: {
    name: "Lexigotchi Cosmetics",
    symbol: "LEXICOSMETIC",
    description:
      "Card faces, plastic cases, and accessories for Lexigotchi. Hold a card face in your wallet to dress any word in your collection, or hold cases to protect your favorite words.",
    image: () => `${SITE_URL}/icon-512.png`,
    banner: () => `${SITE_URL}${collectionArtPath("words", "banner")}`,
  },
} as const;

export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const name = (await ctx.params).name;
  if (name !== "words" && name !== "letters" && name !== "cosmetics") {
    return NextResponse.json({ error: "no_such_collection" }, { status: 404, headers: { ...OPEN, "Cache-Control": "public, s-maxage=60" } });
  }
  const c = COLLECTIONS[name];
  return NextResponse.json(
    {
      name: c.name,
      symbol: c.symbol,
      description: c.description,
      image: c.image(),
      banner_image: c.banner(),
      external_link: SITE_URL,
    },
    { headers: { ...OPEN, "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
