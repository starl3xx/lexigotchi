import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";
import { OgTile } from "../../../_og/tile";
import { TABLE, tableImage } from "@/lib/cardArt/table";
import { ALPHABET } from "@/lib/economy";
import { parseLetterId } from "@/lib/letterMetadata";

/**
 * A letter's NFT picture (decisions.md #73), what its token metadata's `image` names: the letter's
 * own character, as the share pictures draw it (`_og/tile`, the game's rig as a still), standing on
 * the engraved table, 3000×3000, the size OpenSea asks for. Lowercase ids 0..25 and UPPERCASE 26..51.
 * Nothing in the query is drawn: `v` (CARD_LOOK) only gives the picture a new address when the
 * game's drawing changes, so a week at the edge is safe.
 */

export const runtime = "nodejs";
/** A 3000×3000 picture takes seconds to draw: room for a cold one. */
export const maxDuration = 60;

const SIDE = 3000;
const soehneBold = readFileSync(join(process.cwd(), "public/fonts/soehne-fett.ttf"));

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseLetterId((await params).id);
  if (id === null) return new Response("Not a letter", { status: 404 });
  const upper = id >= 26;
  const L = ALPHABET[id % 26];
  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: SIDE,
          height: SIDE,
          fontFamily: "Soehne",
          backgroundColor: TABLE.ground,
        }}
      >
        <img src={tableImage(SIDE, SIDE)} width={SIDE} height={SIDE} style={{ position: "absolute", left: 0, top: 0 }} />
        <OgTile char={upper ? L : L.toLowerCase()} upper={upper} w={1300} uid={`l${id}`} />
      </div>
    ),
    {
      width: SIDE,
      height: SIDE,
      fonts: [{ name: "Soehne", data: soehneBold, weight: 800, style: "normal" }],
      headers: { "cache-control": "public, max-age=86400, s-maxage=604800" },
    },
  );
}
