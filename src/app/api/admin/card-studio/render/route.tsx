import { readFileSync } from "fs";
import { join } from "path";
import { NextResponse } from "next/server";
import { ImageResponse } from "next/og";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { parseCardStudioRenderPayload } from "@/lib/admin/cardStudio";
import { CARD_SERIF, CARD_SERIF_FILE, cornerMark, wordCard } from "@/app/_og/wordCard";
import { BACK_H, BACK_W, wordCardBack } from "@/app/_og/wordCardBack";
import { CARD_H, CARD_W } from "@/lib/cardArt/engrave";
import { DARK_SCENES } from "@/lib/cardArt/scenes";
import { NAVY_TABLE, tableImage } from "@/lib/cardArt/table";
import { GROUND_INK } from "@/lib/cardArt/videoGround";
import { NO_LOOKS } from "@/lib/collabLook";
import { cardDigits, cardNo, tierCount } from "@/lib/cardFacts";
import { backFoot, backLedger } from "@/lib/backPicture";
import { NO_COLLAB, tierCountsWith } from "@/lib/rarity";
import { isWord } from "@/lib/dictionary";
import { NUMBERED_HEADER } from "@/components/cards/stamp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "cache-control": "no-store" };
const SQUARE = 2048;

const soehneBold = readFileSync(join(process.cwd(), "public/fonts/soehne-fett.ttf"));
const soehneBook = readFileSync(join(process.cwd(), "public/fonts/soehne-buch.ttf"));
const serifBold = readFileSync(join(process.cwd(), CARD_SERIF_FILE));

/**
 * POST /api/admin/card-studio/render
 *
 * Operator-only PNG renderer for the Admin Card Studio. Uses the exact same Satori `wordCard` and
 * `wordCardBack` renderers as `/s/[text]/card` and `/s/[text]/back`, while unlocking arbitrary
 * 1–10 letter words (dictionary or non-dictionary), all 18 card faces, any rarity / ascension
 * stage, custom collab colors + stamp, custom card back details, and every aspect ratio.
 *
 * Strictly gated by `checkAdmin(req)` with `Cache-Control: no-store`.
 */
export async function POST(req: Request) {
  const gate = await checkAdmin(req);
  if (!gate.ok) return NextResponse.json(refusalBody(gate), { status: gate.status, headers: NO_STORE });

  const body = await req.json().catch(() => null);
  const parsed = parseCardStudioRenderPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400, headers: NO_STORE });
  }

  const p = parsed.value;
  const tiles = [...p.word].map((char, i) => ({ char, upper: p.upper[i] ?? false }));

  if (p.format === "back") {
    const backTier = p.tier ?? "Common";
    const digits = cardDigits(p.number);
    const inDict = isWord(p.word);
    const subtitle =
      p.back.subtitle ??
      (inDict
        ? `One of ${tierCount(backTier, tierCountsWith(NO_COLLAB)).toLocaleString("en-US")} ${backTier} words`
        : "Custom promo card");
    const facts = {
      word: p.word,
      upper: p.upper,
      level: p.gild,
      finder: p.back.finder ?? null,
      since: null,
      perDay: null,
      cost: null,
      drawn: null,
      token: null,
      set: p.back.set ?? null,
    };
    const stats = backLedger(facts);
    const foot = backFoot(facts);

    return new ImageResponse(
      wordCardBack({
        tiles,
        tier: backTier,
        collab: p.collab ? { a: p.collab.a, b: p.collab.b, partner: p.collab.partner } : null,
        digits,
        subtitle,
        level: p.gild,
        stats,
        foot,
      }),
      {
        width: BACK_W,
        height: BACK_H,
        fonts: [
          { name: "Soehne", data: soehneBold, weight: 800, style: "normal" },
          { name: "Soehne", data: soehneBook, weight: 400, style: "normal" },
          { name: CARD_SERIF, data: serifBold, weight: 700, style: "normal" },
        ],
        headers: { ...NO_STORE, [NUMBERED_HEADER]: digits ? "1" : "0" },
      },
    );
  }

  const bare = p.format === "front" || p.format === "stage";
  const square = p.format === "square";
  const tall = p.format === "farcaster";
  const W = square ? SQUARE : CARD_W;
  const H = square ? SQUARE : bare ? CARD_H : tall ? 800 : 630;
  const cardW = square ? Math.round(SQUARE * 0.88) : bare ? CARD_W : tall ? 1080 : 960;
  const edgeGround = p.ground === "light" ? "light" : "dark";
  const ink = p.ground === "navy" ? NAVY_TABLE : GROUND_INK[edgeGround];
  const darkScene = DARK_SCENES.has(p.scene);
  const artOpacity =
    p.mood === "hungry" ? (darkScene ? 0.6 : 0.34) : p.mood === "peckish" ? (darkScene ? 0.82 : 0.66) : 1;
  const artSaturation = p.mood === "hungry" ? 0.12 : p.mood === "peckish" ? 0.55 : 1;

  const card = wordCard({
    tiles,
    scene: p.scene,
    cardW,
    collab: NO_LOOKS,
    stamp: p.collab?.stampDataUrl ?? null,
    no: cardNo(p.number),
    gild: p.gild,
    bare,
    letters: p.format !== "stage",
    ground: edgeGround,
    tierOverride: p.tier,
    collabOverride: p.collab ? { a: p.collab.a, b: p.collab.b } : null,
    artOpacity,
    artSaturation,
  });

  return new ImageResponse(
    bare ? (
      card
    ) : (
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: W,
          height: H,
          fontFamily: "Soehne",
          backgroundColor: ink.ground,
        }}
      >
        <img src={tableImage(W, H, ink)} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} />
        {card}
        {p.watermark && cornerMark(tall || square, edgeGround)}
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: [
        { name: "Soehne", data: soehneBold, weight: 800, style: "normal" },
        { name: CARD_SERIF, data: serifBold, weight: 700, style: "normal" },
      ],
      headers: NO_STORE,
    },
  );
}
