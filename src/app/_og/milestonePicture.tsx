import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";
import { CARD_EDGE, CARD_SERIF, CARD_SERIF_FILE, CARD_SHADOW, cornerMark, wordCard } from "./wordCard";
import { SOEHNE_BOOK, SOEHNE_BOOK_FILE } from "./caseCard";
import { OgTile } from "./tile";
import { figureEms, readRevealCard, REVEAL_H, REVEAL_W } from "./revealPicture";
import { CARD_PAPER } from "@/lib/cardArt/looks";
import { tableImage } from "@/lib/cardArt/table";
import { GROUND_INK, LINK_GROUND } from "@/lib/cardArt/videoGround";
import { ENV, CONTENTS, EYES, POSTMARK, STAMP, STAMP_PLACE, envBack, envFront, eyesArt, postmarkArt, sparklesArt, stampArt, SPARKLES, mailUri } from "@/lib/cardArt/mail";
import { n1, rule, svgDoc } from "@/lib/cardArt/engrave";
import { leanFor } from "@/components/game/tileShapes";
import { DEFAULT_SCENE } from "@/lib/scenes";
import { cardNo } from "@/lib/cardFacts";
import type { MilestonePictureSpec, MilestoneTrack } from "@/lib/xMilestones";
import type { Tier } from "@/lib/economy";

/**
 * Museum-grade Collector's Broadside milestone picture for @lexigotchi on X (1920 × 1080).
 *
 * Rests on the exact Night Table Engraved Cross-Twill ground (`tableImage`) with a linen paper
 * broadside card, engraved double-ruled accent frame + corner diamonds, authentic Lexigotchi Mint
 * postmark, monumental Source Serif 4 Bold display figure, real Lexigotchi game art (Mint envelope
 * for packs, real engraved Stock/Gilded collector cards for words, burn, jackpot, and firsts), and
 * a dashed bottom ledger strip of live companion stats.
 */

const INK = "#1b1714";
const SOFT = "rgba(27, 23, 20, 0.66)";
const MUTED = "rgba(27, 23, 20, 0.45)";
const TABLE_INK = GROUND_INK[LINK_GROUND];
const EDGE = CARD_EDGE[LINK_GROUND];
const SHADOW = `12px 15px 0 ${CARD_SHADOW[LINK_GROUND]}`;

interface TrackPalette {
  accent: string;
  frameInk: string;
  pillBg: string;
  pillBorder: string;
  cardTier: Tier;
  gild: 0 | 1 | 2 | 3 | 4 | 5;
}

const PALETTE: Record<MilestoneTrack, TrackPalette> = {
  packs: {
    accent: "#1f7a72",
    frameInk: "#1f7a72",
    pillBg: "rgba(31, 122, 114, 0.13)",
    pillBorder: "rgba(31, 122, 114, 0.42)",
    cardTier: "Uncommon",
    gild: 0,
  },
  words: {
    accent: "#2c5680",
    frameInk: "#2c5680",
    pillBg: "rgba(44, 86, 128, 0.13)",
    pillBorder: "rgba(44, 86, 128, 0.42)",
    cardTier: "Rare",
    gild: 0,
  },
  burned: {
    accent: "#c43b35",
    frameInk: "#a9302b",
    pillBg: "rgba(196, 59, 53, 0.12)",
    pillBorder: "rgba(196, 59, 53, 0.42)",
    cardTier: "Legendary",
    gild: 3,
  },
  jackpot: {
    accent: "#b07d20",
    frameInk: "#9a6c18",
    pillBg: "rgba(240, 166, 23, 0.22)",
    pillBorder: "rgba(176, 125, 32, 0.50)",
    cardTier: "Legendary",
    gild: 4,
  },
  firstGilded: {
    accent: "#b07d20",
    frameInk: "#9a6c18",
    pillBg: "rgba(240, 166, 23, 0.22)",
    pillBorder: "rgba(176, 125, 32, 0.50)",
    cardTier: "Legendary",
    gild: 1,
  },
  firstHolo: {
    accent: "#5d3a7e",
    frameInk: "#5d3a7e",
    pillBg: "rgba(123, 78, 163, 0.15)",
    pillBorder: "rgba(93, 58, 126, 0.45)",
    cardTier: "Mythic",
    gild: 5,
  },
};

const svgUri = (doc: string) => `data:image/svg+xml;base64,${Buffer.from(doc).toString("base64")}`;

/** Engraved double border with diamond corner ornaments, drawn in the milestone's ink. */
function broadsideFrameUri(w: number, h: number, ink: string): string {
  const m1 = 22;
  const m2 = 34;
  const d = 9;
  const diamond = (cx: number, cy: number) =>
    `<path d="M${n1(cx)} ${n1(cy - d)}L${n1(cx + d)} ${n1(cy)}L${n1(cx)} ${n1(cy + d)}L${n1(cx - d)} ${n1(cy)}Z" fill="${ink}" opacity="0.82"/>`;
  const markup = `
    ${rule(m1, m1, w - m1 * 2, h - m1 * 2, 18, ink, 2.8)}
    ${rule(m2, m2, w - m2 * 2, h - m2 * 2, 11, ink, 1.3)}
    ${diamond(m2 + 12, m2 + 12)}
    ${diamond(w - m2 - 12, m2 + 12)}
    ${diamond(m2 + 12, h - m2 - 12)}
    ${diamond(w - m2 - 12, h - m2 - 12)}
  `;
  return svgUri(svgDoc(markup, w, h));
}

/** Real Lexigotchi Mint envelope + five lore-accurate lowercase letters emerging above the torn edge. */
function PacksStage({ testnet }: { testnet: boolean }) {
  const envW = 580;
  const k = envW / ENV.w;
  const envH = Math.round(ENV.h * k);
  const letters = ["P", "A", "C", "K", "S"];
  const tileW = 108;
  const overlap = 12;
  const eyeW = Math.round(EYES.w * k * 0.92);
  const eyeH = Math.round(EYES.h * k * 0.92);

  return (
    <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", width: 660, height: 500 }}>
      {/* Soft warm Mint sparkles behind the rarest letter */}
      <img
        src={mailUri(sparklesArt(0), SPARKLES.w, SPARKLES.h)}
        width={240}
        height={340}
        style={{ position: "absolute", right: 26, top: -16, opacity: 0.78 }}
      />
      <div
        style={{
          position: "relative",
          display: "flex",
          width: envW,
          height: envH + 114,
          transform: "rotate(-2deg)",
        }}
      >
        <img
          src={mailUri(envBack(), ENV.w, ENV.h)}
          width={envW}
          height={envH}
          style={{ position: "absolute", left: 0, top: 114 }}
        />
        {/* Five lowercase letters (packs always arrive lowercase!) stepping happily out of the envelope */}
        <div
          style={{
            position: "absolute",
            left: Math.round((envW - (tileW * 5 - overlap * 4)) / 2),
            top: 4,
            display: "flex",
            alignItems: "flex-end",
          }}
        >
          {letters.map((ch, i) => (
            <div key={i} style={{ display: "flex", marginLeft: i ? -overlap : 0, marginBottom: i === 3 ? 10 : i === 1 ? 4 : 0 }}>
              <OgTile
                char={ch}
                upper={false}
                w={tileW}
                tier={i === 3 ? "Rare" : "Common"}
                gild={0}
                index={i}
                uid={`pk-${i}`}
                linkLeft={i > 0}
                linkRight={i < letters.length - 1}
                lean={leanFor("PACKS", i)}
                vectorGlyph
              />
            </div>
          ))}
        </div>
        <img
          src={mailUri(envFront(5), ENV.w, ENV.h)}
          width={envW}
          height={envH}
          style={{ position: "absolute", left: 0, top: 114 }}
        />
        {/* Cheeky pair of eyes peeking out from the next pack inside the window */}
        <img
          src={mailUri(eyesArt("you"), EYES.w, EYES.h)}
          width={eyeW}
          height={eyeH}
          style={{
            position: "absolute",
            left: Math.round(330 * k),
            top: 114 + Math.round(430 * k),
          }}
        />
        <img
          src={mailUri(stampArt(), STAMP.w, STAMP.h)}
          width={Math.round(STAMP_PLACE.s * k)}
          height={Math.round(STAMP_PLACE.s * k)}
          style={{
            position: "absolute",
            left: Math.round(STAMP_PLACE.x * k),
            top: 114 + Math.round(STAMP_PLACE.y * k),
            transform: "rotate(3deg)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: Math.round(92 * k),
            top: 114 + Math.round(166 * k),
            display: "flex",
            fontFamily: CARD_SERIF,
            fontWeight: 700,
            fontSize: 23,
            color: "rgba(27, 23, 20, 0.76)",
          }}
        >
          Lexigotchi Mint
        </div>
        <div
          style={{
            position: "absolute",
            left: Math.round(92 * k),
            top: 114 + Math.round(234 * k),
            display: "flex",
            fontFamily: SOEHNE_BOOK,
            fontWeight: 400,
            fontSize: 18,
            color: "rgba(27, 23, 20, 0.56)",
          }}
        >
          {testnet ? "Base Sepolia · Special Delivery" : "Base Mainnet · Special Delivery"}
        </div>
        <div
          style={{
            position: "absolute",
            left: Math.round(CONTENTS.x * k),
            top: 114 + Math.round(CONTENTS.y * k),
            width: Math.round(CONTENTS.w * k),
            height: Math.round(CONTENTS.h * k),
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            color: INK,
          }}
        >
          <div style={{ display: "flex", fontFamily: SOEHNE_BOOK, fontSize: 14, color: SOFT }}>Contents:</div>
          <div style={{ display: "flex", fontFamily: CARD_SERIF, fontWeight: 700, fontSize: 21 }}>5 letters</div>
        </div>
      </div>
    </div>
  );
}

/** Real engraved Lexigotchi Stock Card with UPPERCASE/gilded crew + optional progress or badge below. */
function CollectorCardStage({
  word,
  palette,
  progress,
  caption,
}: {
  word: string;
  palette: TrackPalette;
  progress?: { ratio: number; label: string };
  caption?: string;
}) {
  const tiles = [...word.toUpperCase()].map((char) => ({ char, upper: true }));
  const card = wordCard({
    tiles,
    scene: DEFAULT_SCENE,
    cardW: 644,
    collab: new Map(),
    gild: palette.gild,
    ground: "light",
  });

  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        width: 670,
        height: 500,
      }}
    >
      {palette.gild >= 3 && (
        <img
          src={mailUri(sparklesArt(1), SPARKLES.w, SPARKLES.h)}
          width={230}
          height={326}
          style={{ position: "absolute", right: -16, top: -18, opacity: 0.7 }}
        />
      )}
      <div style={{ display: "flex", transform: "rotate(-1.8deg)" }}>{card}</div>
      {progress ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 580, marginTop: 28, gap: 9 }}>
          <div
            style={{
              display: "flex",
              width: "100%",
              height: 18,
              borderRadius: 999,
              background: "#efe5cd",
              border: `2.5px solid ${INK}`,
              overflow: "hidden",
              padding: 3,
            }}
          >
            <div
              style={{
                display: "flex",
                width: `${Math.max(4, Math.round(progress.ratio * 100))}%`,
                height: "100%",
                borderRadius: 999,
                background: palette.accent,
              }}
            />
          </div>
          <div style={{ display: "flex", fontFamily: SOEHNE_BOOK, fontSize: 21, color: SOFT }}>{progress.label}</div>
        </div>
      ) : caption ? (
        <div
          style={{
            display: "flex",
            marginTop: 28,
            padding: "8px 22px",
            borderRadius: 999,
            background: palette.pillBg,
            border: `2px solid ${palette.pillBorder}`,
            fontFamily: "Soehne",
            fontWeight: 800,
            fontSize: 19,
            letterSpacing: "0.05em",
            color: palette.accent,
          }}
        >
          {caption}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Draw the 1920 × 1080 Milestone Broadside PNG.
 * For `firstGilded` / `firstHolo`, attempts to render the actual word's live `wordCard`; falls
 * back gracefully to a gilded `CollectorCardStage` if the card's live read isn't available.
 */
export async function drawMilestonePicture(spec: MilestonePictureSpec): Promise<ArrayBuffer> {
  const palette = PALETTE[spec.track];
  const plaqueW = 1680;
  const plaqueH = 876;

  const maxFigureW = spec.figureUnit ? 440 : 760;
  const isWordFigure = spec.track === "firstGilded" || spec.track === "firstHolo";
  const suffixMatch = !isWordFigure ? /^([0-9.,]+)([KMBT+])$/.exec(spec.figure) : null;
  const figureMain = suffixMatch ? suffixMatch[1] : spec.figure;
  const figureSuffix = suffixMatch ? suffixMatch[2] : "";
  // Optical cap-height alignment: Source Serif 4 Bold lining figures sit just under cap height
  // (~94%), so trim letter suffixes gently to 0.94x to match the digits' top edge without shrinking.
  const suffixScale = 0.94;
  const effectiveEms = figureSuffix
    ? figureEms(figureMain) + figureEms(figureSuffix) * suffixScale
    : figureEms(spec.figure);
  const figureSize = isWordFigure
    ? 138
    : Math.min(spec.figureUnit ? 186 : 232, Math.floor(maxFigureW / Math.max(1.8, effectiveEms)));
  const suffixSize = Math.round(figureSize * suffixScale);
  const unitSize = Math.round(Math.min(76, Math.max(60, figureSize * 0.41)));

  let rightStage;
  if ((spec.track === "firstGilded" || spec.track === "firstHolo") && spec.word) {
    try {
      const { tiles, collab, stamp, number, level } = await readRevealCard(spec.word);
      const upperTiles = tiles.map((t) => ({ ...t, upper: true }));
      const card = wordCard({
        tiles: upperTiles,
        scene: DEFAULT_SCENE,
        cardW: 644,
        collab,
        stamp,
        no: cardNo(number),
        gild: Math.max(level, spec.track === "firstHolo" ? 5 : 1),
        ground: "light",
      });
      rightStage = (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: 670, height: 500 }}>
          <div style={{ display: "flex", transform: "rotate(-1.8deg)" }}>{card}</div>
          <div
            style={{
              display: "flex",
              marginTop: 28,
              padding: "8px 22px",
              borderRadius: 999,
              background: palette.pillBg,
              border: `2px solid ${palette.pillBorder}`,
              fontFamily: "Soehne",
              fontWeight: 800,
              fontSize: 19,
              letterSpacing: "0.05em",
              color: palette.accent,
            }}
          >
            {spec.track === "firstHolo" ? "MAX ASCENSION · STAGE 5" : "GILDED · STAGE 1"}
          </div>
        </div>
      );
    } catch {
      rightStage = (
        <CollectorCardStage
          word={spec.word}
          palette={palette}
          caption={spec.track === "firstHolo" ? "MAX ASCENSION · STAGE 5" : "GILDED · STAGE 1"}
        />
      );
    }
  } else if (spec.track === "packs") {
    rightStage = <PacksStage testnet={spec.testnet} />;
  } else if (spec.track === "words") {
    // Use a real dictionary word ("WORDS") on an engraved stock card!
    rightStage = <CollectorCardStage word="WORDS" palette={palette} progress={spec.progress} />;
  } else if (spec.track === "burned") {
    // Use a real dictionary word ("BLAZE" — Rare/Legendary feel) or "BURNS" with Stage 3 gilding
    rightStage = <CollectorCardStage word="BLAZE" palette={palette} caption="SUPPLY PERMANENTLY REDUCED" />;
  } else {
    rightStage = <CollectorCardStage word="PRIZE" palette={palette} caption="ONE SECRET WORD WINS DAILY" />;
  }

  const font = (file: string) => readFileSync(join(process.cwd(), file));
  const res = new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: REVEAL_W,
          height: REVEAL_H,
          fontFamily: "Soehne",
          backgroundColor: TABLE_INK.ground,
        }}
      >
        {/* Night Table Engraved Cross-Twill */}
        <img src={tableImage(REVEAL_W, REVEAL_H, TABLE_INK)} width={REVEAL_W} height={REVEAL_H} style={{ position: "absolute", left: 0, top: 0 }} />

        {/* Broadside Collector's Plaque */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: plaqueW,
            height: plaqueH,
            marginBottom: 46,
            padding: "56px 72px 50px",
            background: CARD_PAPER,
            border: `5px solid ${EDGE}`,
            borderRadius: 34,
            boxShadow: SHADOW,
            color: INK,
            overflow: "hidden",
          }}
        >
          {/* Double-ruled engraved accent border + corner diamonds */}
          <img
            src={broadsideFrameUri(plaqueW, plaqueH, palette.frameInk)}
            width={plaqueW}
            height={plaqueH}
            style={{ position: "absolute", left: 0, top: 0 }}
          />

          {/* Top engraved header row */}
          <div
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingBottom: 24,
              borderBottom: `3px dashed rgba(27, 23, 20, 0.24)`,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "8px 22px",
                borderRadius: 999,
                background: palette.pillBg,
                border: `2.5px solid ${palette.pillBorder}`,
                fontFamily: "Soehne",
                fontWeight: 800,
                fontSize: 21,
                letterSpacing: "0.08em",
                color: palette.accent,
              }}
            >
              <svg width={12} height={12} viewBox="0 0 12 12">
                <path d="M6 0L12 6L6 12L0 6Z" fill={palette.accent} />
              </svg>
              {spec.kicker.replace(" · ", "  ")}
            </div>

            {/* Authentic Lexigotchi Mint Postmark */}
            <div style={{ position: "relative", display: "flex", width: 230, height: 128, marginTop: -24, marginBottom: -36, transform: "rotate(-6deg)" }}>
              <img src={mailUri(postmarkArt(), POSTMARK.w, POSTMARK.h)} width={230} height={128} style={{ position: "absolute", left: 0, top: 0 }} />
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 38,
                  width: 128,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#3a3734",
                }}
              >
                <div style={{ display: "flex", fontFamily: SOEHNE_BOOK, fontSize: 12, letterSpacing: "0.08em" }}>{spec.stampTop}</div>
                <div style={{ display: "flex", fontFamily: CARD_SERIF, fontWeight: 700, fontSize: spec.stampMain.length > 5 ? 20 : 25, lineHeight: 1.05, marginTop: 2 }}>
                  {spec.stampMain}
                </div>
              </div>
            </div>
          </div>

          {/* Center two-column hero */}
          <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 44, flex: 1 }}>
            {/* Left: Monumental typography */}
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 780 }}>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 18 }}>
                <div style={{ display: "flex", alignItems: "baseline" }}>
                  <div
                    style={{
                      display: "flex",
                      fontFamily: isWordFigure ? "Soehne" : CARD_SERIF,
                      fontWeight: isWordFigure ? 800 : 700,
                      fontSize: figureSize,
                      lineHeight: 0.92,
                      letterSpacing: isWordFigure ? "0.04em" : "-0.02em",
                      color: palette.accent,
                    }}
                  >
                    {figureMain}
                  </div>
                  {figureSuffix && (
                    <div
                      style={{
                        display: "flex",
                        fontFamily: CARD_SERIF,
                        fontWeight: 700,
                        fontSize: suffixSize,
                        lineHeight: 0.92,
                        letterSpacing: "-0.02em",
                        marginLeft: figureSuffix === "+" ? 4 : 2,
                        color: palette.accent,
                      }}
                    >
                      {figureSuffix}
                    </div>
                  )}
                </div>
                {spec.figureUnit && (
                  <div
                    style={{
                      display: "flex",
                      fontFamily: "Soehne",
                      fontWeight: 800,
                      fontSize: unitSize,
                      lineHeight: 0.92,
                      letterSpacing: "-0.015em",
                      marginBottom: Math.round(figureSize * 0.105),
                      color: INK,
                    }}
                  >
                    {spec.figureUnit}
                  </div>
                )}
              </div>

              <div
                style={{
                  display: "flex",
                  fontFamily: "Soehne",
                  fontWeight: 800,
                  fontSize: 56,
                  lineHeight: 1.08,
                  letterSpacing: "-0.01em",
                  color: INK,
                  marginTop: 18,
                }}
              >
                {spec.headline}
              </div>

              <div
                style={{
                  display: "flex",
                  fontFamily: SOEHNE_BOOK,
                  fontWeight: 400,
                  fontSize: 30,
                  lineHeight: 1.32,
                  color: SOFT,
                  marginTop: 14,
                  maxWidth: 740,
                }}
              >
                {spec.subline}
              </div>
            </div>

            {/* Right: Living Lexigotchi game art */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
              {rightStage}
            </div>
          </div>

          {/* Bottom live companion ledger */}
          <div
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: 22,
              borderTop: `3px dashed rgba(27, 23, 20, 0.24)`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 38 }}>
              {spec.ledger.map((item, i) => (
                <div key={i} style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                  {i > 0 && <div style={{ display: "flex", width: 2, height: 24, background: "rgba(27, 23, 20, 0.2)", marginRight: 26 }} />}
                  <div style={{ display: "flex", fontFamily: CARD_SERIF, fontWeight: 700, fontSize: 32, color: INK }}>{item.value}</div>
                  <div style={{ display: "flex", fontFamily: SOEHNE_BOOK, fontSize: 23, color: SOFT }}>{item.label}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", fontFamily: "Soehne", fontWeight: 800, fontSize: 24, color: MUTED }}>
              lexigotchi.fun
            </div>
          </div>
        </div>

        {/* Official Lexigotchi corner lockup on the Night Table */}
        {cornerMark(false, LINK_GROUND, REVEAL_W / 1200)}
      </div>
    ),
    {
      width: REVEAL_W,
      height: REVEAL_H,
      fonts: [
        { name: "Soehne", data: font("public/fonts/soehne-fett.ttf"), weight: 800, style: "normal" },
        { name: SOEHNE_BOOK, data: font(SOEHNE_BOOK_FILE), weight: 400, style: "normal" },
        { name: CARD_SERIF, data: font(CARD_SERIF_FILE), weight: 700, style: "normal" },
      ],
    },
  );
  return res.arrayBuffer();
}
