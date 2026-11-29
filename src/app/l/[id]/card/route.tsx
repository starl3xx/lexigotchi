import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";
import { LETTER_PICTURE, letterPicture } from "../../../_og/letterPicture";
import { parseLetterId } from "@/lib/letterMetadata";

/**
 * A letter's NFT picture (decisions.md #73), what its token metadata's `image` names: the letter's
 * own character on the game's engraved paper, 3000×3000 (`_og/letterPicture` draws it and says
 * why). Lowercase ids 0..25 and UPPERCASE 26..51.
 *
 * Nothing in the query is drawn: `look` (lib/letterMetadata LETTER_LOOK) only gives the picture a
 * new address when its drawing changes, so a week at the edge is safe.
 */

export const runtime = "nodejs";
/** A 3000×3000 picture takes seconds to draw: room for a cold one. */
export const maxDuration = 60;

const soehneBold = readFileSync(join(process.cwd(), "public/fonts/soehne-fett.ttf"));

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseLetterId((await params).id);
  if (id === null) return new Response("Not a letter", { status: 404 });
  return new ImageResponse(letterPicture(id), {
    width: LETTER_PICTURE,
    height: LETTER_PICTURE,
    fonts: [{ name: "Soehne", data: soehneBold, weight: 800, style: "normal" }],
    headers: { "cache-control": "public, max-age=86400, s-maxage=604800" },
  });
}
