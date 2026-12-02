import type { ReactElement } from "react";
import { OgTile } from "./tile";
import { CARD_SERIF } from "./wordCard";
import type { ShowcaseTile } from "@/lib/showcase";
import type { Tier } from "@/lib/economy";
import { collabBack, tintOf, type CollabLook } from "@/lib/collabLook";
import { collabLine } from "@/lib/cardFacts";
import { tierMarkPaths } from "@/lib/tierMark";
import { PIP_Y, pipPath } from "@/components/game/tileShapes";
import { rackPaths } from "@/lib/cardArt/rack";
import { collabPlate, materialOf, materialPlate } from "@/components/cards/material";
import { PLATE_SEAL } from "@/lib/cardArt/plate";
import { weaveSheet } from "@/lib/cardArt/stock";
import { svgDoc } from "@/lib/cardArt/engrave";
import { SEAL, sealInk } from "@/lib/cardArt/seal";
import { CARD_CORNER } from "@/lib/cardArt/looks";

export const BACK_W = 1200;
export const BACK_H = 675;

/** Each material’s frame line and the rack's dark front (globals.css `.cb.m-*`, the same colors). */
const LOOK: Record<Tier, { line: string; rackFront: string }> = {
  Common: { line: "#9a8164", rackFront: "#2a1e15" },
  Uncommon: { line: "#5cc4a9", rackFront: "#0c3028" },
  Rare: { line: "#7fb0ef", rackFront: "#0b1d3d" },
  Legendary: { line: "#e9b949", rackFront: "#3a2806" },
  Mythic: { line: "#b48cf0", rackFront: "#1d0d36" },
};

/** The rack on this picture, in its pixels (lib/cardArt/rack: the game's own shapes). */
const RACK_W = 430;
const RACK_H = 48;
const RACK = rackPaths(RACK_W, RACK_H);

const TEXT = "#f7efdc";
const SUB = "rgba(247, 239, 220, 0.74)";
const SHADOW = "0 2px 3px rgba(0, 0, 0, 0.45)";
const SERIF = CARD_SERIF;

/** Two colours mixed, `share` of the first: the game's `color-mix` for lettering in the line's colour. */
function mix(a: string, b: string, share: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(ch(a, i) * share + ch(b, i) * (1 - share))).join(", ")})`;
}

/** The seal, pressed in the material's line colour, as an address Satori's `<img>` takes. */
const seal = (ink: string) => `data:image/svg+xml;base64,${Buffer.from(svgDoc(sealInk(ink), SEAL, SEAL)).toString("base64")}`;

export interface WordCardBackProps {
  tiles: readonly ShowcaseTile[];
  tier: Tier;
  /** Optional collab colorway & partner label (overrides material plate and tile tint). */
  collab?: Pick<CollabLook, "a" | "b"> & { partner?: string } | null;
  /** Formatted 4-digit card number (e.g. "0042"), or null for unnumbered. */
  digits: string | null;
  /** Subtitle line under "One of one" (e.g. "One of 50 Mythic words" or custom promo line). */
  subtitle: string | null;
  /** Ascension stage (0–5) for tile gilding and ledger pips. */
  level: number | null;
  /** Ledger rows `[label, value]`. */
  stats: readonly [string, string][];
  /** Bottom footer segments joined by `  ·  `. */
  foot: readonly string[];
}

/**
 * Shared 1200×675 Satori card back used by `/s/[text]/back` and `/api/admin/card-studio/render`.
 * Scales rack tile width cleanly for custom words longer than 5 letters while keeping exact 74px
 * tiles for standard 5-letter dictionary words.
 */
export function wordCardBack({ tiles, tier, collab = null, digits, subtitle, level, stats, foot }: WordCardBackProps): ReactElement {
  const colorway = collab ? collabBack(collab) : null;
  const look = colorway ? { line: colorway.line, rackFront: colorway.rack } : LOOK[tier];
  const tileTier = collab ? tintOf(collab) : tier;

  const U = BACK_W / 100;
  const tint = mix(look.line, TEXT, 0.74);
  const plate = `data:image/svg+xml;base64,${Buffer.from(svgDoc(colorway ? collabPlate(colorway) : materialPlate(materialOf(tier)))).toString("base64")}`;
  const weave = `data:image/svg+xml;base64,${Buffer.from(svgDoc(weaveSheet("back"))).toString("base64")}`;
  const tileGap = tiles.length > 6 ? 4 : 6;
  const tileW = tiles.length <= 5 ? 74 : Math.max(34, Math.min(74, Math.floor((396 - (tiles.length - 1) * tileGap) / tiles.length)));

  return (
    <div style={{ position: "relative", display: "flex", width: BACK_W, height: BACK_H, fontFamily: "Soehne", color: TEXT, textShadow: SHADOW }}>
      <img src={plate} width={BACK_W} height={BACK_H} style={{ position: "absolute", left: 0, top: 0, borderRadius: CARD_CORNER * BACK_W }} />
      <img src={weave} width={BACK_W} height={BACK_H} style={{ position: "absolute", left: 0, top: 0, borderRadius: CARD_CORNER * BACK_W }} />
      <img src={seal(look.line)} width={PLATE_SEAL.d} height={PLATE_SEAL.d} style={{ position: "absolute", left: PLATE_SEAL.cx - PLATE_SEAL.d / 2, top: PLATE_SEAL.cy - PLATE_SEAL.d / 2, opacity: 0.2 }} />
      <div style={{ position: "absolute", left: 0, top: 0, width: BACK_W, height: BACK_H, display: "flex", alignItems: "center", padding: `${7.5 * U}px ${7.3 * U}px ${8.3 * U}px`, gap: 4 * U }}>
        <div style={{ display: "flex", flexDirection: "column", width: 0.475 * (BACK_W - 18.6 * U), gap: 1.1 * U }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: SERIF, fontWeight: 700, fontSize: 2.3 * U, lineHeight: 1.15, color: tint }}>
            <svg width={2.65 * U} height={2.65 * U} viewBox="0 0 20 20">
              {tierMarkPaths(tier).map((p, i) => (
                <path key={i} d={p.d} fill={p.fill} opacity={p.opacity} stroke={p.stroke} strokeWidth={p.strokeWidth} strokeLinejoin="round" />
              ))}
            </svg>
            {tier}
          </div>
          {digits ? (
            <div style={{ display: "flex", alignItems: "flex-end", gap: 0.16 * 10.5 * U, fontFamily: SERIF, fontWeight: 700, fontSize: 10.5 * U, lineHeight: 0.9 }}>
              <div style={{ display: "flex", fontSize: 0.34 * 10.5 * U, lineHeight: 1, color: tint, marginBottom: 0.115 * 10.5 * U }}>No.</div>
              {digits}
            </div>
          ) : null}
          <div style={{ display: "flex", width: "100%", height: 0.3 * U, backgroundImage: `linear-gradient(90deg, ${look.line}, rgba(0, 0, 0, 0))` }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", fontFamily: SERIF, fontWeight: 700, fontSize: 2.7 * U, lineHeight: 1.05 }}>One of one</div>
            {subtitle ? <div style={{ display: "flex", fontSize: 1.9 * U, lineHeight: 1.2, color: SUB }}>{subtitle}</div> : null}
            {collab?.partner ? <div style={{ display: "flex", fontSize: 1.9 * U, lineHeight: 1.2, color: TEXT }}>{collabLine(collab.partner, true)}</div> : null}
          </div>
          <div style={{ position: "relative", display: "flex", width: RACK_W, height: 118, marginTop: 0.6 * U, alignItems: "flex-end", justifyContent: "center" }}>
            <svg width={RACK_W} height={RACK_H} viewBox={`0 0 ${RACK_W} ${RACK_H}`} style={{ position: "absolute", left: 0, bottom: 0 }}>
              <path d={RACK.top} fill={look.line} fillOpacity={0.1} stroke={look.line} strokeOpacity={0.8} strokeWidth={1.8} strokeLinejoin="round" />
              <path d={RACK.topRules} fill="none" stroke={look.line} strokeOpacity={0.5} strokeWidth={1.3} strokeLinecap="round" />
            </svg>
            <div style={{ display: "flex", gap: tileGap, marginBottom: 18 }}>
              {tiles.map((t, i) => (
                <div key={i} style={{ display: "flex" }}>
                  <OgTile char={t.char} upper={t.upper} w={tileW} limbs={false} tier={tileTier} gild={level ?? 0} index={i} uid={`b${i}`} />
                </div>
              ))}
            </div>
            <svg width={RACK_W} height={RACK_H} viewBox={`0 0 ${RACK_W} ${RACK_H}`} style={{ position: "absolute", left: 0, bottom: 0 }}>
              <path d={RACK.front} fill={look.rackFront} stroke={look.line} strokeOpacity={0.8} strokeWidth={1.8} strokeLinejoin="round" />
              <path d={RACK.frontRules} fill="none" stroke={look.line} strokeOpacity={0.34} strokeWidth={1.3} strokeLinecap="round" />
              <path d={RACK.edge} fill="none" stroke={look.line} strokeWidth={2.6} strokeLinecap="round" />
            </svg>
          </div>
        </div>
        <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: 1.5 * U }}>
          {stats.map(([label, value]) => (
            <div key={label} style={{ display: "flex", alignItems: "flex-end", gap: 12, fontSize: 2.05 * U, lineHeight: 1.15 }}>
              <div style={{ display: "flex", fontWeight: 800, color: SUB }}>{label}</div>
              <div style={{ display: "flex", flex: 1, height: 0, marginBottom: 8, borderBottom: "3px dashed rgba(247, 239, 220, 0.4)" }} />
              <div style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: SERIF, fontWeight: 700 }}>
                {value}
                {label === "Ascension" && level ? (
                  <svg width={5.9 * U} height={1.45 * U} viewBox={`69 ${PIP_Y - 9} 102 18`}>
                    {[0, 1, 2, 3, 4].map((i) => (
                      <path key={i} d={pipPath(i)} fill={i < level ? look.line : "none"} stroke={look.line} strokeOpacity={i < level ? 1 : 0.55} strokeWidth={1.6} strokeLinejoin="round" />
                    ))}
                  </svg>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
      {foot.length > 0 && (
        <div style={{ position: "absolute", left: 11 * U, right: 11 * U, bottom: 6.1 * U, display: "flex", justifyContent: "center", fontSize: 1.75 * U, lineHeight: 1.15, color: SUB }}>
          {foot.join("  ·  ")}
        </div>
      )}
    </div>
  );
}
