import { readFileSync } from "fs";
import { join } from "path";
import { NextResponse } from "next/server";
import { ImageResponse } from "next/og";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { parseCardStudioRenderPayload } from "@/lib/admin/cardStudio";
import { CARD_SERIF, CARD_SERIF_FILE, cornerMark, cornerMarkBox, wordCard } from "@/app/_og/wordCard";
import { SOEHNE_BOOK, caseCard } from "@/app/_og/caseCard";
import { BACK_H, BACK_W, wordCardBack } from "@/app/_og/wordCardBack";
import { CASE_INK, caseFit, caseVideoGeometry } from "@/lib/cardArt/caseArt";
import { CARD_W } from "@/lib/cardArt/engrave";
import { CARD_LOOKS } from "@/lib/cardArt/looks";
import { DARK_SCENES } from "@/lib/cardArt/scenes";
import { NAVY_TABLE, tableImage } from "@/lib/cardArt/table";
import { GROUND_INK } from "@/lib/cardArt/videoGround";
import { NO_LOOKS, collabCardLook } from "@/lib/collabLook";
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
 * 1–10 letter words (dictionary or non-dictionary), all 20 card faces, any rarity / ascension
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
  const caseInk = (p.collab ? collabCardLook({ a: p.collab.a, b: p.collab.b }) : CARD_LOOKS[p.tier ?? "Common"]).ink;
  const caseSince = p.caseDate ? new Date(`${p.caseDate}T12:00:00Z`) : null;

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

    const backEl = wordCardBack({
      tiles,
      tier: backTier,
      collab: p.collab ? { a: p.collab.a, b: p.collab.b, partner: p.collab.partner } : null,
      digits,
      subtitle,
      level: p.gild,
      stats,
      foot,
    });

    if (p.cased) {
      const g = caseVideoGeometry();
      const c = g.card;
      return new ImageResponse(
        <div style={{ position: "relative", display: "flex", width: g.w, height: g.h, fontFamily: "Soehne" }}>
          {caseCard({
            g,
            at: { x: 0, y: 0 },
            card: (
              <div style={{ display: "flex", width: c.outerW, height: c.outerH, border: `${c.bw}px solid ${CASE_INK}`, borderRadius: c.r, overflow: "hidden" }}>
                <div style={{ display: "flex", flexShrink: 0, width: BACK_W, height: BACK_H, transform: `scale(${c.w / BACK_W}, ${c.h / BACK_H})`, transformOrigin: "top left" }}>{backEl}</div>
              </div>
            ),
            ink: caseInk,
            since: caseSince,
            code: p.word,
            side: "back",
            gloss: false,
          })}
        </div>,
        {
          width: g.w,
          height: g.h,
          fonts: [
            { name: "Soehne", data: soehneBold, weight: 800, style: "normal" },
            { name: "Soehne", data: soehneBook, weight: 400, style: "normal" },
            { name: CARD_SERIF, data: serifBold, weight: 700, style: "normal" },
            { name: SOEHNE_BOOK, data: soehneBook, weight: 400, style: "normal" },
          ],
          headers: { ...NO_STORE, [NUMBERED_HEADER]: digits ? "1" : "0" },
        },
      );
    }

    const outW = 1920;
    const outH = 1080;
    return new ImageResponse(
      <div style={{ display: "flex", width: outW, height: outH }}>
        <div style={{ display: "flex", flexShrink: 0, width: BACK_W, height: BACK_H, transform: `scale(${outW / BACK_W}, ${outH / BACK_H})`, transformOrigin: "top left" }}>{backEl}</div>
      </div>,
      {
        width: outW,
        height: outH,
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
  const W = square ? SQUARE : 1920;
  const H = square ? SQUARE : bare ? 1080 : tall ? 1280 : 1080;
  const caseScale = W / CARD_W;
  // Square 2048² keeps its existing watermark size; 1920-wide 16:9/3:2 formats scale by 1920/1200.
  const markScale = square ? 1 : W / CARD_W;
  const cardW = square ? Math.round(SQUARE * 0.88) : bare ? W : tall ? 1728 : 1536;
  const edgeGround = p.ground === "light" ? "light" : "dark";
  const ink = p.ground === "navy" ? NAVY_TABLE : GROUND_INK[edgeGround];
  const darkScene = DARK_SCENES.has(p.scene);
  const artOpacity =
    p.mood === "hungry" ? (darkScene ? 0.6 : 0.34) : p.mood === "peckish" ? (darkScene ? 0.82 : 0.66) : 1;
  const artSaturation = p.mood === "hungry" ? 0.12 : p.mood === "peckish" ? 0.55 : 1;

  const fit = !p.cased
    ? null
    : bare
      ? { x: 0, y: 0, g: caseVideoGeometry() }
      : caseFit(W, H, p.watermark ? cornerMarkBox(tall || square, edgeGround, W, H, markScale) : null, caseScale);

  const card = wordCard({
    tiles,
    scene: p.scene,
    cardW: fit ? fit.g.card.w : cardW,
    collab: NO_LOOKS,
    stamp: p.collab?.stampDataUrl ?? null,
    no: cardNo(p.number),
    gild: p.gild,
    bare: bare && !fit,
    clipCorners: p.format === "front" && !fit && !p.squareCorners,
    cased: Boolean(fit),
    letters: p.format !== "stage",
    ground: edgeGround,
    tierOverride: p.tier,
    collabOverride: p.collab ? { a: p.collab.a, b: p.collab.b } : null,
    artOpacity,
    artSaturation,
  });

  return new ImageResponse(
    bare ? (
      fit ? (
        <div style={{ position: "relative", display: "flex", width: fit.g.w, height: fit.g.h, fontFamily: "Soehne" }}>
          {caseCard({ g: fit.g, at: fit, card, ink: caseInk, since: caseSince, code: p.word, gloss: p.format === "front" && p.gloss !== false })}
        </div>
      ) : (
        card
      )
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
        {fit ? caseCard({ g: fit.g, at: fit, card, ink: caseInk, since: caseSince, code: p.word, ground: edgeGround }) : card}
        {p.watermark && cornerMark(tall || square, edgeGround, markScale)}
      </div>
    ),
    {
      width: bare && fit ? fit.g.w : W,
      height: bare && fit ? fit.g.h : H,
      fonts: [
        { name: "Soehne", data: soehneBold, weight: 800, style: "normal" },
        { name: CARD_SERIF, data: serifBold, weight: 700, style: "normal" },
        { name: SOEHNE_BOOK, data: soehneBook, weight: 400, style: "normal" },
      ],
      headers: NO_STORE,
    },
  );
}
