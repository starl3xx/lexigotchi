"use client";
/**
 * Standalone live Card Back preview for /admin Card Studio (no GameProvider dependency).
 * Uses the exact same `.cb` layout, engraved plates, pressed seal, tile rack, and ledger styles
 * as `components/cards/CardBack.tsx`, while accepting any custom word (1–10 letters), rarity,
 * collab colorway, card number, ascension stage, ledger overrides, and optional holder stamp.
 */
import type { CSSProperties } from "react";
import { TileCharacter, type Gild } from "@/components/game/TileCharacter";
import { TierMark } from "@/components/game/TierMark";
import { CardStamp } from "@/components/cards/CardStamp";
import { MATERIAL_LINE, collabPlate, materialOf, materialPlate } from "@/components/cards/material";
import type { Tier } from "@/lib/economy";
import { collabBack, tintOf } from "@/lib/collabLook";
import { CARD_H, CARD_W, svgDataUri, svgDoc } from "@/lib/cardArt/engrave";
import { SEAL, sealInk } from "@/lib/cardArt/seal";
import { rackPaths } from "@/lib/cardArt/rack";
import { cardDigits, collabLine, tierCount } from "@/lib/cardFacts";
import { backFoot, backLedger } from "@/lib/backPicture";
import { NO_COLLAB, tierCountsWith } from "@/lib/rarity";
import type { StudioBackConfig, StudioCollabConfig } from "@/lib/admin/cardStudio";

const RACK = rackPaths();

const seals = new Map<string, string>();
function sealImage(ink: string): string {
  let url = seals.get(ink);
  if (!url) {
    if (seals.size > 40) seals.clear();
    seals.set(ink, (url = `url("${svgDataUri(svgDoc(sealInk(ink), SEAL, SEAL))}")`));
  }
  return url;
}

const plates = new Map<string, string>();
function plateImage(key: string, make: () => string): string {
  let url = plates.get(key);
  if (!url) {
    if (plates.size > 40) plates.clear();
    plates.set(key, (url = `url("${svgDataUri(svgDoc(make(), CARD_W, CARD_H, true))}")`));
  }
  return url;
}

export interface StudioCardBackProps {
  word: string;
  /** Is the word in the dictionary? Null while the console's word list isn't known. */
  inDict: boolean | null;
  upper: readonly boolean[];
  tier: Tier;
  gild: Gild;
  number: number | null;
  collab: StudioCollabConfig | null;
  back: StudioBackConfig;
  holderStampSrc: string | null;
}

export function StudioCardBack({
  word,
  inDict,
  upper,
  tier,
  gild,
  number,
  collab,
  back,
  holderStampSrc,
}: StudioCardBackProps) {
  const m = materialOf(tier);
  const cb = collab ? collabBack(collab) : null;
  const line = cb ? cb.line : MATERIAL_LINE[m];
  const plate = cb
    ? plateImage(`studio:${cb.base}:${cb.base2}:${cb.line}`, () => collabPlate(cb))
    : plateImage(m, () => materialPlate(m));

  const collabStyle = cb
    ? (() => {
        const n = parseInt(cb.line.slice(1), 16);
        const line2 = `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0.18)`;
        return {
          "--cb-base": cb.base,
          "--cb-line": cb.line,
          "--cb-line2": line2,
          "--rk-front": cb.rack,
        } as CSSProperties;
      })()
    : undefined;

  const tileTier = collab ? tintOf(collab) : tier;
  const digits = cardDigits(number);
  const numbered = digits !== null;
  const subtitle =
    back.subtitle ??
    (inDict === null
      ? "Checking the dictionary…"
      : inDict
        ? `One of ${tierCount(tier, tierCountsWith(NO_COLLAB)).toLocaleString("en-US")} ${tier} words`
        : "Custom promo card");

  const facts = {
    word,
    upper,
    level: gild,
    finder: back.finder ?? null,
    since: null,
    perDay: null,
    cost: null,
    drawn: null,
    token: null,
    set: back.set ?? null,
  };
  const stats = backLedger(facts);
  const foot = backFoot(facts);

  return (
    <div className={`cb ${cb ? "m-collab" : `m-${m}`}`} style={collabStyle}>
      <div className="cb-mat" style={{ backgroundImage: plate }}>
        <div className="cb-tex" />
      </div>
      <div aria-hidden className="cb-seal" style={{ backgroundImage: sealImage(line) }} />
      {holderStampSrc && !numbered && <CardStamp src={holderStampSrc} ink={line} place="corner" />}

      <div className="cb-body">
        <div className="cb-wordcol">
          <span className="cb-tier">
            <TierMark tier={tier} className="cb-gem" />
            {tier}
          </span>
          {digits && (
            <p className="cb-no">
              <small>No.</small>
              {digits}
              {holderStampSrc ? <CardStamp src={holderStampSrc} ink={line} place="number" /> : null}
            </p>
          )}
          <div className="cb-rule" />
          <div className="cb-oneof">
            <b>One of one</b>
            <span>{subtitle}</span>
            {collab?.partner && <span className="cb-collab">{collabLine(collab.partner, true)}</span>}
          </div>

          <div className="cb-rackwrap">
            <svg className="cb-rack cb-rack-back" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden>
              <path d={RACK.top} className="rk-top" />
              <path d={RACK.topRules} className="rk-rule" />
            </svg>
            <div className="cb-tiles" style={{ justifyContent: "center" }}>
              {[...word].map((ch, i) => (
                <div key={i} className="cb-tile" style={word.length < 5 ? { maxWidth: "20%" } : undefined}>
                  <TileCharacter char={ch} upper={upper[i] ?? false} gild={gild} detail="tile" fluid tier={tileTier} still />
                </div>
              ))}
            </div>
            <svg className="cb-rack cb-rack-front" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden>
              <path d={RACK.front} className="rk-front" />
              <path d={RACK.frontRules} className="rk-rule rk-rule-front" />
              <path d={RACK.edge} className="rk-edge" />
            </svg>
          </div>
        </div>

        <dl className="cb-stats">
          {stats.map(([label, value]) => (
            <div key={label} className="cb-stat">
              <dt>{label}</dt>
              <i aria-hidden />
              <dd>
                {value}
                {label === "Ascension" && gild > 0 && (
                  <span className="cb-pips" aria-hidden>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <i key={i} className={i <= gild ? "on" : ""} />
                    ))}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {foot.length > 0 && (
        <div className="cb-foot">
          {foot.map((item, i) => (
            <span key={i}>{item}</span>
          ))}
        </div>
      )}
    </div>
  );
}
