import type { ReactElement, ReactNode } from "react";
import { tierMarkPaths, TIER_MARK_COLOR } from "@/lib/tierMark";
import type { Tier } from "@/lib/economy";
import {
  DEFAULT_SHARE_CARD_CONFIG,
  GRAIL_LETTER_INDICES,
  SHOWCASE_SLOT_COUNT,
  tierMetal,
  WORDMARK_BY_ID,
  type PlayerCollectorResponse,
  type ShareCardConfig,
  type ShareCardFinish,
  type ShareCardRatio,
  type TopWordCard,
  type WordmarkIcon,
  type WordmarkState,
} from "@/lib/wordmarks";

const RARITY_ORDER: readonly Tier[] = ["Common", "Uncommon", "Rare", "Legendary", "Mythic"];

export const SOEHNE_BOLD = "SoehneBold";
export const SOEHNE_BOOK_NAME = "SoehneBook";
export const SERIF_BOLD = "SourceSerif4";

export interface CollectorCardFonts {
  bold: string;
  book: string;
  serif: string;
}

export const SATORI_CARD_FONTS: CollectorCardFonts = {
  bold: SOEHNE_BOLD,
  book: SOEHNE_BOOK_NAME,
  serif: SERIF_BOLD,
};

export const BROWSER_CARD_FONTS: CollectorCardFonts = {
  bold: 'var(--font-display), "Soehne", system-ui, sans-serif',
  book: 'var(--font-body), "Soehne", system-ui, sans-serif',
  serif: 'var(--font-card), "Source Serif 4", Georgia, serif',
};

export function ratioDimensions(ratio: ShareCardRatio): { width: number; height: number } {
  if (ratio === "3:2") return { width: 1200, height: 800 };
  if (ratio === "1:1") return { width: 1080, height: 1080 };
  return { width: 1200, height: 630 };
}

function shortAddr(addr: string): string {
  if (addr.length < 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function fmtPct(n: number): string {
  if (n <= 0) return "0%";
  if (n < 0.01) return "<0.01%";
  if (n < 1) return `${n.toFixed(2)}%`;
  if (n < 10) return `${n.toFixed(1)}%`;
  return `${Math.round(n)}%`;
}

function labelFor(wm: WordmarkState): string {
  const def = WORDMARK_BY_ID[wm.id];
  if (!def) return wm.id;
  if (def.tiers && wm.tier > 0) {
    const r = wm.tier === 1 ? "I" : wm.tier === 2 ? "II" : "III";
    return `${def.name} ${r}`;
  }
  return def.name;
}

interface FinishTheme {
  tableBg: string;
  bg: string;
  card: string;
  well: string;
  ink: string;
  muted: string;
  rule: string;
  ruleStrong: string;
  accent: string;
  accentSoft: string;
  gold: string;
  goldSoft: string;
  border: string;
  shadow: string;
  medBorder: string;
  medShadow: string;
}

function resolveTheme(finish: ShareCardFinish, leadTier?: Tier): FinishTheme {
  if (finish === "night") {
    return {
      tableBg: "#111b24",
      bg: "#192631",
      card: "#20303d",
      well: "#101c25",
      ink: "#f6efe0",
      muted: "rgba(246, 239, 224, 0.72)",
      rule: "rgba(246, 239, 224, 0.16)",
      ruleStrong: "rgba(246, 239, 224, 0.28)",
      accent: "#7fd6c8",
      accentSoft: "rgba(42, 157, 143, 0.22)",
      gold: "#f2c86b",
      goldSoft: "rgba(224, 169, 59, 0.20)",
      border: "#8ea5b8",
      shadow: "#091016",
      medBorder: "#9cb2c4",
      medShadow: "#354b5e",
    };
  }
  if (finish === "rarity") {
    if (leadTier === "Legendary") {
      return {
        tableBg: "#ede1c2",
        bg: "#fbf5e4",
        card: "#fffdf7",
        well: "#f3e6c4",
        ink: "#23190c",
        muted: "rgba(35, 25, 12, 0.70)",
        rule: "rgba(138, 92, 12, 0.20)",
        ruleStrong: "rgba(138, 92, 12, 0.34)",
        accent: "#8a5c0c",
        accentSoft: "#f7e9c4",
        gold: "#8a5c0c",
        goldSoft: "#f7e9c4",
        border: "#5c3d0c",
        shadow: "#5c3d0c",
        medBorder: "#5c3d0c",
        medShadow: "#5c3d0c",
      };
    }
    if (leadTier === "Rare") {
      return {
        tableBg: "#dce7f5",
        bg: "#eef4fc",
        card: "#f9fbff",
        well: "#dfeaf8",
        ink: "#152338",
        muted: "rgba(21, 35, 56, 0.70)",
        rule: "rgba(47, 111, 224, 0.18)",
        ruleStrong: "rgba(47, 111, 224, 0.32)",
        accent: "#2155b5",
        accentSoft: "#dfeafb",
        gold: "#8a5c0c",
        goldSoft: "#fbf1d6",
        border: "#203b66",
        shadow: "#203b66",
        medBorder: "#203b66",
        medShadow: "#203b66",
      };
    }
    if (leadTier === "Uncommon") {
      return {
        tableBg: "#d8ebe4",
        bg: "#edf8f4",
        card: "#f8fdfb",
        well: "#dcf0e9",
        ink: "#132924",
        muted: "rgba(19, 41, 36, 0.70)",
        rule: "rgba(23, 108, 98, 0.18)",
        ruleStrong: "rgba(23, 108, 98, 0.32)",
        accent: "#176c62",
        accentSoft: "#daf0e9",
        gold: "#8a5c0c",
        goldSoft: "#fbf1d6",
        border: "#17544c",
        shadow: "#17544c",
        medBorder: "#17544c",
        medShadow: "#17544c",
      };
    }
    if (leadTier === "Mythic") {
      return {
        tableBg: "#e4daf5",
        bg: "#f4eefc",
        card: "#fbf9ff",
        well: "#eae0f9",
        ink: "#201633",
        muted: "rgba(32, 22, 51, 0.70)",
        rule: "rgba(125, 78, 209, 0.20)",
        ruleStrong: "rgba(125, 78, 209, 0.34)",
        accent: "#6c3ec7",
        accentSoft: "#ebe1fb",
        gold: "#8a5c0c",
        goldSoft: "#fbf1d6",
        border: "#2c1c4a",
        shadow: "#2c1c4a",
        medBorder: "#2c1c4a",
        medShadow: "#2c1c4a",
      };
    }
    // Common (or collector with no lead word): warm wood-bead parchment tint
    return {
      tableBg: "#e6d8be",
      bg: "#f6eedb",
      card: "#fcf8ee",
      well: "#ece0c6",
      ink: "#241a10",
      muted: "rgba(36, 26, 16, 0.70)",
      rule: "rgba(125, 91, 45, 0.20)",
      ruleStrong: "rgba(125, 91, 45, 0.34)",
      accent: "#7d5b2d",
      accentSoft: "#efe2c6",
      gold: "#8a5c0c",
      goldSoft: "#fbf1d6",
      border: "#4d371c",
      shadow: "#4d371c",
      medBorder: "#4d371c",
      medShadow: "#4d371c",
    };
  }
  return {
    tableBg: "#e7ddc5",
    bg: "#fcf8ee",
    card: "#fffdf7",
    well: "#f2e9d5",
    ink: "#1b1714",
    muted: "rgba(27, 23, 20, 0.70)",
    rule: "rgba(27, 23, 20, 0.14)",
    ruleStrong: "rgba(27, 23, 20, 0.24)",
    accent: "#176c62",
    accentSoft: "#e5f5f1",
    gold: "#8a5c0c",
    goldSoft: "#fbf1d6",
    border: "#1b1714",
    shadow: "#1b1714",
    medBorder: "#1b1714",
    medShadow: "#1b1714",
  };
}

function RoundDot({ color, size = 5 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 6 6" style={{ flexShrink: 0 }}>
      <circle cx="3" cy="3" r="2.2" fill={color} />
    </svg>
  );
}

function OgTierMark({ tier, size = 14 }: { tier: Tier; size?: number }) {
  const paths = tierMarkPaths(tier);
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" style={{ flexShrink: 0 }}>
      {paths.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill={p.fill}
          fillOpacity={p.opacity}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

const INK = "#1b1714";
const PAPER = "#fcf7ea";
const GOLD = "#e0a93b";
const GOLD_GLINT = "#f9e29c";
const WOOD = "#e8c98a";
const CANDY = "#d8463f";
const TEAL = "#2a9d8f";
const SKY = "#7fb0ef";

const MILLED_BEADS = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2;
  return {
    cx: Number((50 + 42.6 * Math.cos(a)).toFixed(1)),
    cy: Number((50 + 42.6 * Math.sin(a)).toFixed(1)),
  };
});

function OgWordmarkGlyph({ icon, color, size }: { icon: WordmarkIcon; color: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      {icon === "curtains" && (
        <g>
          <rect x="4" y="4.8" width="16" height="15.2" rx="1.6" fill="#231c18" stroke={INK} strokeWidth="1.5" />
          <path d="M12 10.6l.95 2.1 2.15.95-2.15.95-.95 2.1-.95-2.1-2.15-.95 2.15-.95z" fill={GOLD} />
          <path d="M4 5.2h6.6c-.4 4.2-1.2 6.8-3.4 8.7 1.3 1.5 1.8 3.6 1.8 6.1H4z" fill={CANDY} stroke={INK} strokeWidth="1.45" strokeLinejoin="round" />
          <path d="M20 5.2h-6.6c.4 4.2 1.2 6.8 3.4 8.7-1.3 1.5-1.8 3.6-1.8 6.1H20z" fill={CANDY} stroke={INK} strokeWidth="1.45" strokeLinejoin="round" />
          <path d="M3.2 4.8h17.6v2.1c-1.4.8-3 .8-4.4 0-1.4.8-3 .8-4.4 0-1.4.8-3 .8-4.4 0-1.4.8-3 .8-4.4 0z" fill={GOLD} stroke={INK} strokeWidth="1.35" strokeLinejoin="round" />
        </g>
      )}
      {icon === "flask" && (
        <g>
          <circle cx="10.8" cy="12" r="1.15" fill={PAPER} stroke={INK} strokeWidth="1" />
          <circle cx="13.8" cy="10.2" r="0.95" fill={GOLD} stroke={INK} strokeWidth="0.9" />
          <path d="M9.2 4h5.6M10.4 4v5.2L6.2 17.6A1.7 1.7 0 007.7 20h8.6a1.7 1.7 0 001.5-2.4l-4.2-8.4V4" fill={PAPER} stroke={INK} strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round" />
          <path d="M7.6 15.2h8.8l1.2 2.4a1.3 1.3 0 01-1.2 1.9H7.6a1.3 1.3 0 01-1.2-1.9z" fill={color} stroke={INK} strokeWidth="1.3" strokeLinejoin="round" />
        </g>
      )}
      {icon === "passport" && (
        <g transform="rotate(-10 12 12)">
          <rect x="3.2" y="5.6" width="17.6" height="12.8" rx="3.1" fill={PAPER} stroke={CANDY} strokeWidth="1.65" />
          <rect x="5" y="7.4" width="14" height="9.2" rx="1.7" fill="none" stroke={CANDY} strokeWidth="0.95" strokeDasharray="2.3 1.25" />
          <circle cx="8.9" cy="12" r="2.25" fill="none" stroke={INK} strokeWidth="1.55" />
          <path d="M16.9 10.65a2.25 2.25 0 1 0 .2 2.75v-1.25h-1.85" fill="none" stroke={INK} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {icon === "quill" && (
        <g>
          <path d="M4.2 19.6c3.2-1.6 6.8-.4 10.6-1.8" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M19.2 4.2C13.6 4.8 8.8 9.2 6.8 16.4l3.3-.9c3.7-1.1 7.3-4.3 9.1-11.3z" fill={color} stroke={INK} strokeWidth="1.65" strokeLinejoin="round" />
          <path d="M14.5 8.5L5.2 19" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}
      {icon === "scroll" && (
        <g>
          <path d="M4.1 7.6V6.1a2.1 2.1 0 0 1 4.2 0v1.5z" fill="#e2be7d" stroke={INK} strokeWidth="1.55" strokeLinejoin="round" />
          <path d="M6.2 4h10.2a2.2 2.2 0 0 1 2.2 2.2v11.6a2.2 2.2 0 0 1-2.2 2.2H9.6a2.3 2.3 0 0 1-2.3-2.3V6.1A2.1 2.1 0 0 0 6.2 4z" fill={PAPER} stroke={INK} strokeWidth="1.55" strokeLinejoin="round" />
          <path d="M10.1 16.5h9.8v1.2a2.3 2.3 0 0 1-2.3 2.3H9.6a2.3 2.3 0 0 0 2.3-2.3c0-.5-.7-1.2-1.8-1.2z" fill="#e2be7d" stroke={INK} strokeWidth="1.55" strokeLinejoin="round" />
          <path d="M10.1 7.7h5.8M10.1 10.1h5.8M10.1 12.5h5.8M10.1 14.6h4.2" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
        </g>
      )}
      {icon === "ribbon" && (
        <g>
          <path d="M9.1 13.6L7.4 21l4.6-2.1L16.6 21l-1.7-7.4" fill="#2f6fe0" stroke={INK} strokeWidth="1.55" strokeLinejoin="round" />
          <circle cx="12" cy="9.4" r="5.3" fill={GOLD} stroke={INK} strokeWidth="1.65" />
          <circle cx="12" cy="9.4" r="2.6" fill={PAPER} stroke={INK} strokeWidth="1.15" />
        </g>
      )}
      {icon === "gem" && (
        <g>
          <polygon points="7.2,5 16.8,5 20.5,9.6 12,19.8 3.5,9.6" fill="#9a72e3" stroke={INK} strokeWidth="1.65" strokeLinejoin="round" />
          <polygon points="7.2,5 16.8,5 15.2,9.6 8.8,9.6" fill="#dccbff" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
          <polygon points="8.8,9.6 15.2,9.6 12,19.8" fill="#7c52cc" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M3.5 9.6h17" stroke={INK} strokeWidth="1.1" />
        </g>
      )}
      {icon === "grid" && (
        <g>
          <rect x="4" y="4" width="6.8" height="6.8" rx="1.6" fill={color} stroke={INK} strokeWidth="1.55" />
          <rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.6" fill={GOLD} stroke={INK} strokeWidth="1.55" />
          <rect x="13.2" y="4" width="6.8" height="6.8" rx="1.6" fill={PAPER} stroke={INK} strokeWidth="1.55" />
          <rect x="4" y="13.2" width="6.8" height="6.8" rx="1.6" fill={PAPER} stroke={INK} strokeWidth="1.55" />
        </g>
      )}
      {icon === "mythic" && (
        <g>
          <path d="M12 2.4l2.7 6.9 6.9 2.7-6.9 2.7-2.7 6.9-2.7-6.9-6.9-2.7 6.9-2.7z" fill="#8455d6" stroke={INK} strokeWidth="1.65" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="2.3" fill={GOLD} stroke={INK} strokeWidth="1.2" />
        </g>
      )}
      {icon === "prism" && (
        <g>
          <path d="M2.2 14.2L8.4 11.4" stroke={INK} strokeWidth="2" strokeLinecap="round" />
          <path d="M14.1 10.6L21.5 7.4" stroke={CANDY} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M14.6 11.6L21.8 9.8" stroke={GOLD} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M15.0 12.6L21.8 12.4" stroke={TEAL} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M15.4 13.6L21.6 14.9" stroke="#3b82f6" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M15.8 14.6L21.2 17.4" stroke="#8b5cf6" strokeWidth="1.5" strokeLinecap="round" />
          <polygon points="11.2,4.4 17.6,18.2 4.8,18.2" fill="#f2f7fc" stroke={INK} strokeWidth="1.65" strokeLinejoin="round" />
        </g>
      )}
      {icon === "handshake" && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.6 12.8l2-3.2 2.6-1.4c1-.5 2.1-.4 3 .2l4.4 2.5 2.7 1.8-3.4 1.6-4.2 3.4c-.8.6-2 .6-2.8 0z" fill={PAPER} stroke={INK} strokeWidth="1.5" />
          <path d="M19.3 12.8l-3.4 2.6-2.2 2.1c-.6.5-1.5.6-2.1.1l-.4-.3 4.6-3.7-2.9-2.2-1.4 1.3c-.5.5-1.3.5-1.8 0s-.5-1.3 0-1.8l2-2c.8-.8 1.9-1 2.9-.6l2.9 1.3z" fill={PAPER} stroke={INK} strokeWidth="1.5" />
          <path d="M2.2 11.2l2.3-3.2 2.4 1.7-2.3 3.2z" fill={SKY} stroke={INK} strokeWidth="1.45" />
          <path d="M21.8 11.2l-2.3-3.2-2.4 1.7 2.3 3.2z" fill={GOLD} stroke={INK} strokeWidth="1.45" />
        </g>
      )}
      {icon === "up" && (
        <g>
          <path d="M12 4.2l6.8 7.3h-4.1v8.2H9.3v-8.2H5.2z" fill={GOLD} stroke={INK} strokeWidth="1.65" strokeLinejoin="round" />
          <path d="M12 7.4l2.8 3.1h-5.6z" fill={PAPER} />
        </g>
      )}
      {icon === "gilded" && (
        <g>
          <path d="M11.4 3.6c4.5 1.4 6.9 5.1 6.1 10-.6 3.5-3.1 5.9-6.1 6.7-3-.8-5.5-3.2-6.1-6.7-.8-4.9 1.6-8.6 6.1-10z" fill="#f0be43" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M11.4 5.7v13.4M11.4 10.2l2.9-2.1M11.4 13.6l-2.9-2.1" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
          <path d="M18.4 3.4l.75 1.95 1.95.75-1.95.75-.75 1.95-.75-1.95-1.95-.75 1.95-.75z" fill={GOLD_GLINT} stroke={INK} strokeWidth="0.9" />
        </g>
      )}
      {icon === "holo" && (
        <g>
          <polygon points="12,2.6 20,7.2 20,16.8 12,21.4 4,16.8 4,7.2" fill="#7be8d8" stroke={INK} strokeWidth="1.65" strokeLinejoin="round" />
          <polygon points="12,6.2 17,9.1 17,14.9 12,17.8 7,14.9 7,9.1" fill="#f2b8ff" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M12 9.1l1 1.9 1.9 1-1.9 1-1 1.9-1-1.9-1.9-1 1.9-1z" fill="#ffffff" stroke={INK} strokeWidth="0.85" strokeLinejoin="round" />
        </g>
      )}
      {icon === "flipclock" && (
        <g>
          <rect x="2.6" y="5.4" width="18.8" height="13.4" rx="2.6" fill={WOOD} stroke={INK} strokeWidth="1.6" />
          <rect x="4.6" y="7.4" width="6.6" height="9.4" rx="1.3" fill="#1e1b18" stroke={INK} strokeWidth="1.15" />
          <rect x="6.5" y="9.1" width="2.8" height="6" rx="1.1" fill="none" stroke="#ffffff" strokeWidth="1.35" />
          <path d="M4.6 12.1h6.6" stroke={WOOD} strokeWidth="1.15" />
          <rect x="12.8" y="7.4" width="6.6" height="9.4" rx="1.3" fill="#1e1b18" stroke={INK} strokeWidth="1.15" />
          <path d="M15.1 9.1h2v6" fill="none" stroke={GOLD_GLINT} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12.8 12.1h6.6" stroke={WOOD} strokeWidth="1.15" />
        </g>
      )}
      {icon === "case" && (
        <g>
          <rect x="5.4" y="3.2" width="13.2" height="17.6" rx="2.4" fill={PAPER} stroke={INK} strokeWidth="1.65" />
          <rect x="7.4" y="5.2" width="9.2" height="3.2" rx="0.8" fill={color} stroke={INK} strokeWidth="1.15" />
          <rect x="7.4" y="10" width="9.2" height="8.6" rx="1.2" fill="#e6d5b0" stroke={INK} strokeWidth="1.25" />
        </g>
      )}
      {icon === "pot" && (
        <g>
          <ellipse cx="9.4" cy="7.4" rx="2.7" ry="1.65" fill={GOLD} stroke={INK} strokeWidth="1.35" />
          <ellipse cx="14.4" cy="6.5" rx="2.8" ry="1.7" fill={GOLD} stroke={INK} strokeWidth="1.35" />
          <path d="M5.6 10.2C2.9 13.5 3.6 19.6 8 21.5h8c4.4-1.9 5.1-8 2.4-11.3z" fill={WOOD} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="4.5" y="8.2" width="15" height="2.8" rx="1.4" fill={WOOD} stroke={INK} strokeWidth="1.6" />
        </g>
      )}
      {icon === "target" && (
        <g>
          <circle cx="11.2" cy="12.8" r="7.5" fill={PAPER} stroke={INK} strokeWidth="1.6" />
          <circle cx="11.2" cy="12.8" r="4.7" fill={TEAL} stroke={INK} strokeWidth="1.3" />
          <circle cx="11.2" cy="12.8" r="1.9" fill={GOLD} stroke={INK} strokeWidth="1.15" />
          <path d="M11.6 12.4L18.2 5.8" stroke={INK} strokeWidth="1.75" strokeLinecap="round" />
          <path d="M16.2 7.8l.4-3.2 2.4-1.2-.8 2.4 2.4-.8-1.2 2.4z" fill={CANDY} stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
        </g>
      )}
      {icon === "stall" && (
        <g>
          <circle cx="12" cy="15.8" r="2.3" fill={GOLD} stroke={INK} strokeWidth="1.3" />
          <path d="M4.2 9.4l1.5-4.6h12.6l1.5 4.6v1.4a2.2 2.2 0 01-4.4 0 2.2 2.2 0 01-4.4 0 2.2 2.2 0 01-4.4 0 2.2 2.2 0 01-2.4-1.4z" fill={color} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M6.2 13v6.5h11.6V13" fill="none" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        </g>
      )}
      {icon === "venn" && (
        <g>
          <circle cx="9.1" cy="12" r="6.1" fill={SKY} fillOpacity="0.72" stroke={INK} strokeWidth="1.65" />
          <circle cx="14.9" cy="12" r="6.1" fill={TEAL} fillOpacity="0.72" stroke={INK} strokeWidth="1.65" />
          <path d="M12 6.62A6.1 6.1 0 0 1 12 17.38A6.1 6.1 0 0 1 12 6.62Z" fill={GOLD} fillOpacity="0.88" stroke={INK} strokeWidth="1.45" />
        </g>
      )}
    </svg>
  );
}

function OgMedallion({
  wm,
  px,
  theme,
  showPips = true,
}: {
  wm: WordmarkState;
  px: number;
  theme: FinishTheme;
  showPips?: boolean;
}) {
  const def = WORDMARK_BY_ID[wm.id];
  if (!def) return null;
  const metal = def.tiers && wm.tier > 0 ? tierMetal(wm.tier) : "silver";
  const bg =
    metal === "gold"
      ? "linear-gradient(145deg, #fff9e5 0%, #f3da92 52%, #d9aa43 100%)"
      : metal === "prism"
        ? "linear-gradient(135deg, #f9d8f7 0%, #d4ecff 38%, #d2f6e9 70%, #fff0c6 100%)"
        : "linear-gradient(145deg, #ffffff 0%, #eef2f6 55%, #d6dfe9 100%)";
  const glyphPx = Math.round(px * 0.56);
  const borderW = px <= 28 ? 2 : 2.5;
  const pipsOn = showPips && px >= 36 && Boolean(def.tiers) && wm.tier > 0;

  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: px,
        height: px,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          position: "relative",
          width: px,
          height: px,
          borderRadius: 999,
          border: `${borderW}px solid ${theme.medBorder}`,
          background: bg,
          boxShadow: `0 ${px <= 28 ? 1.5 : 3}px 0 ${theme.medShadow}`,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {px >= 34 && (
          <svg
            width={px}
            height={px}
            viewBox="0 0 100 100"
            style={{ position: "absolute", top: -borderW, left: -borderW }}
          >
            <circle cx="50" cy="50" r="45" fill="none" stroke="rgba(27,23,20,0.24)" strokeWidth="1.2" />
            {MILLED_BEADS.map((b, i) => (
              <circle key={i} cx={b.cx} cy={b.cy} r="1.25" fill="rgba(27,23,20,0.38)" />
            ))}
            <circle cx="50" cy="50" r="39" fill="none" stroke="rgba(27,23,20,0.18)" strokeWidth="1" />
          </svg>
        )}
        <OgWordmarkGlyph icon={def.icon} color={def.color} size={glyphPx} />
      </div>
      {pipsOn && (
        <div
          style={{
            display: "flex",
            position: "absolute",
            bottom: -5,
            padding: "2px 6px",
            borderRadius: 999,
            background: "#1b1714",
            border: "1px solid rgba(255,255,255,0.3)",
            gap: 3,
          }}
        >
          {Array.from({ length: wm.tier }, (_, idx) => (
            <div
              key={idx}
              style={{
                width: 5,
                height: 5,
                borderRadius: 999,
                background: wm.tier >= 3 ? "#9ce9ff" : "#f3da92",
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function cardBgForTier(tier: Tier): string {
  if (tier === "Mythic") return "linear-gradient(155deg, #ffffff 0%, #efe6ff 55%, #dcc6fa 100%)";
  if (tier === "Legendary") return "linear-gradient(155deg, #fffef8 0%, #faeecf 58%, #efd494 100%)";
  if (tier === "Rare") return "linear-gradient(155deg, #ffffff 0%, #e4effc 58%, #cbe0fa 100%)";
  if (tier === "Uncommon") return "linear-gradient(155deg, #ffffff 0%, #e3f6ef 58%, #c7ebd9 100%)";
  return "linear-gradient(155deg, #fffdf7 0%, #f5ebd4 60%, #ead8b2 100%)";
}

function tileBgForCard(card: TopWordCard, isUpper: boolean): string {
  if (card.prestigeLevel >= 5) return "linear-gradient(145deg, #f8e4ff 0%, #d8f4ff 50%, #fff2d0 100%)";
  if (card.prestigeLevel > 0) return "linear-gradient(145deg, #fff5cf 0%, #efc259 100%)";
  if (isUpper) return "linear-gradient(145deg, #eff6ff 0%, #c7dffe 100%)";
  return "#fffdf7";
}

function OgMiniWordCard({
  card,
  width,
  height,
  hero = false,
  fonts = SATORI_CARD_FONTS,
}: {
  card: TopWordCard;
  width: number;
  height: number;
  hero?: boolean;
  fonts?: CollectorCardFonts;
}) {
  const badge =
    card.prestigeLevel >= 5
      ? "HOLO"
      : card.prestigeLevel > 0
        ? `G${card.prestigeLevel}`
        : card.cased
          ? "CASED"
          : null;
  const tileW = hero ? 68 : Math.max(38, Math.floor((width - 48) / 5.7));
  const tileH = Math.round(tileW * 1.1);
  const tileFont = Math.round(tileW * 0.56);
  const ribbonFont = hero ? 16 : width >= 340 ? 13 : 11;
  const serial = card.number ? `#${String(card.number).padStart(4, "0")}` : null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        position: "relative",
        width,
        height,
        borderRadius: hero ? 18 : 14,
        border: `${hero ? 4 : 3}px solid #1b1714`,
        background: cardBgForTier(card.tier),
        boxShadow: `0 ${hero ? 6 : 4}px 0 #1b1714`,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {/* Concentric inner border */}
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 6,
          right: 6,
          bottom: 6,
          left: 6,
          borderRadius: hero ? 11 : 8,
          border: "1.5px solid rgba(27,23,20,0.20)",
        }}
      />
      {/* Stage floor band */}
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: Math.round(height * 0.28),
          background: "rgba(27,23,20,0.06)",
          borderTop: "1.5px solid rgba(27,23,20,0.12)",
        }}
      />
      {/* Top badges */}
      {badge && (
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: hero ? 14 : 10,
            left: hero ? 16 : 12,
            padding: hero ? "3px 9px" : "2px 7px",
            borderRadius: 6,
            border: "1.5px solid rgba(27,23,20,0.36)",
            background: "rgba(255,253,247,0.92)",
            color: "#1b1714",
            fontFamily: fonts.bold, fontWeight: 800,
            fontSize: hero ? 13 : 10,
            letterSpacing: "0.04em",
          }}
        >
          {badge}
        </div>
      )}
      {serial && (
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: hero ? 14 : 10,
            right: hero ? 16 : 12,
            color: "rgba(27,23,20,0.58)",
            fontFamily: fonts.bold, fontWeight: 800,
            fontSize: hero ? 14 : 11,
          }}
        >
          {serial}
        </div>
      )}
      {/* 5 letter tiles */}
      <div
        style={{
          display: "flex",
          gap: hero ? 10 : 6,
          marginBottom: hero ? 26 : 18,
        }}
      >
        {card.word.split("").map((ch, idx) => {
          const isUpper = Boolean(card.upper[idx]);
          return (
            <div
              key={idx}
              style={{
                display: "flex",
                width: tileW,
                height: tileH,
                borderRadius: hero ? 10 : 7,
                border: `${hero ? 3 : 2.2}px solid #1b1714`,
                background: tileBgForCard(card, isUpper),
                color: "#1b1714",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: fonts.bold, fontWeight: 800,
                fontSize: tileFont,
                boxShadow: `0 ${hero ? 4 : 2.5}px 0 #1b1714`,
              }}
            >
              {isUpper ? ch.toUpperCase() : ch.toLowerCase()}
            </div>
          );
        })}
      </div>
      {/* Bottom rarity ribbon */}
      <div
        style={{
          display: "flex",
          position: "absolute",
          bottom: hero ? 13 : 9,
          padding: hero ? "4px 14px" : "2px 10px",
          borderRadius: 6,
          border: "2px solid #1b1714",
          background: "#fcf8ee",
          color: "#1b1714",
          alignItems: "center",
          gap: 6,
          fontFamily: fonts.serif, fontWeight: 700,
          fontSize: ribbonFont,
          letterSpacing: "0.05em",
        }}
      >
        <OgTierMark tier={card.tier} size={hero ? 16 : 13} />
        <span>{card.tier.toUpperCase()}</span>
      </div>
    </div>
  );
}

export function renderCollectorCardElement({
  data,
  config: rawConfig,
  footerUrl,
  fonts = SATORI_CARD_FONTS,
}: {
  data: PlayerCollectorResponse;
  config?: ShareCardConfig;
  footerUrl: string;
  fonts?: CollectorCardFonts;
}): ReactElement {
  const cfg = rawConfig ?? data.shareCard ?? DEFAULT_SHARE_CARD_CONFIG;
  const { width, height } = ratioDimensions(cfg.ratio);
  const isSquare = cfg.ratio === "1:1";
  const isTall = cfg.ratio === "3:2";

  // Showcase cards: curated picks if set, else top 3
  const curated = data.hasCustomShowcase
    ? data.showcaseSlots.filter((c): c is TopWordCard => c !== null)
    : data.topWords.slice(0, SHOWCASE_SLOT_COUNT);
  const cards = curated.length > 0 ? curated : data.topWords.slice(0, SHOWCASE_SLOT_COUNT);
  const leadCard = cards[0];

  const theme = resolveTheme(cfg.finish, leadCard?.tier);
  const padX = isSquare ? 36 : 42;
  const padY = isSquare ? 34 : isTall ? 34 : 26;
  const innerW = width - padX * 2 - 48; // card inner width inside tabletop margin + card padding

  const displayName = data.face?.username ? `@${data.face.username}` : shortAddr(data.account);
  const initials = (data.face?.username ?? data.account.slice(2)).slice(0, 2).toUpperCase();
  const safePfp =
    data.face?.pfpUrl && /^https:\/\//i.test(data.face.pfpUrl) ? data.face.pfpUrl : null;

  const unlockedWms = data.wordmarks.filter((w) => w.unlocked && w.tier > 0);
  const wmById = new Map(unlockedWms.map((w) => [w.id, w]));
  const chosenWms: WordmarkState[] =
    cfg.featuredWordmarks.length > 0
      ? cfg.featuredWordmarks
          .map((id) => wmById.get(id))
          .filter((w): w is WordmarkState => Boolean(w))
      : unlockedWms;
  const pinnedState = data.pinnedWordmark ? wmById.get(data.pinnedWordmark.id) : undefined;

  const rarityMix = data.stats.rarityMix;
  const raritiesOwned = RARITY_ORDER.filter((t) => rarityMix[t] > 0).length;

  const alphabet =
    data.alphabet && data.alphabet.length === 26
      ? data.alphabet
      : Array.from({ length: 26 }, () => 0 as const);
  let alphaHeld = 0;
  let grailHeld = 0;
  for (let i = 0; i < 26; i++) {
    if (alphabet[i] > 0) {
      alphaHeld += 1;
      if (GRAIL_LETTER_INDICES.has(i)) grailHeld += 1;
    }
  }

  const showVitals = cfg.layout === "hero" || cfg.layout === "ledger";
  const compactLegend = isSquare || cfg.layout === "hero";

  const ledgerNode =
    cfg.showLedger || cfg.showRarity ? (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          background: theme.card,
          border: `2px solid ${theme.ruleStrong}`,
          borderRadius: 18,
          overflow: "hidden",
          width: "100%",
        }}
      >
        {/* Anchor row */}
        {cfg.showLedger && (
          <div
            style={{
              display: "flex",
              flexDirection: cfg.layout === "hero" && !isSquare ? "column" : "row",
              alignItems: cfg.layout === "hero" && !isSquare ? "flex-start" : "center",
              justifyContent: "space-between",
              padding: isSquare ? "14px 18px" : "12px 18px",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <span
                style={{
                  fontFamily: fonts.serif, fontWeight: 700,
                  fontSize: isSquare ? 42 : 36,
                  lineHeight: 1,
                  color: theme.ink,
                }}
              >
                {data.stats.words.toLocaleString("en-US")}
              </span>
              <span
                style={{
                  fontFamily: fonts.book, fontWeight: 400,
                  fontSize: 18,
                  color: theme.muted,
                }}
              >
                {data.stats.words === 1 ? "word collected" : "words collected"}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                background: theme.well,
                border: `1.5px solid ${theme.rule}`,
                borderRadius: 10,
                padding: "6px 12px",
                fontFamily: fonts.book, fontWeight: 400,
                fontSize: 14,
                color: theme.muted,
              }}
            >
              <span style={{ display: "flex", gap: 4 }}>
                <span style={{ fontFamily: fonts.bold, fontWeight: 800, color: theme.ink }}>
                  {fmtPct(data.stats.dictionaryPct)}
                </span>
                <span>Dictionary</span>
              </span>
              <RoundDot color={theme.muted} size={4} />
              <span style={{ display: "flex", gap: 4 }}>
                <span style={{ fontFamily: fonts.bold, fontWeight: 800, color: theme.ink }}>
                  {fmtPct(data.stats.claimedSharePct)}
                </span>
                <span>claimed</span>
              </span>
              {data.stats.rank && (
                <>
                  <RoundDot color={theme.muted} size={4} />
                  <span style={{ display: "flex", gap: 3 }}>
                    <span style={{ fontFamily: fonts.bold, fontWeight: 800, color: theme.ink }}>
                      #{data.stats.rank}
                    </span>
                    {data.stats.totalPlayers > 0 && <span>/ {data.stats.totalPlayers}</span>}
                  </span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Rarity mix band — works independently even when showLedger is toggled off */}
        {cfg.showRarity && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              borderTop: cfg.showLedger ? `1.5px solid ${theme.rule}` : "none",
              padding: "9px 18px 11px",
              gap: 8,
            }}
          >
            <div
              style={{
                display: "flex",
                width: "100%",
                height: 10,
                borderRadius: 999,
                overflow: "hidden",
                background: theme.well,
                gap: 2,
              }}
            >
              {data.stats.words > 0 &&
                RARITY_ORDER.map((tier) => {
                  const count = rarityMix[tier];
                  if (count <= 0) return null;
                  return (
                    <div
                      key={tier}
                      style={{
                        display: "flex",
                        height: "100%",
                        width: `${Math.max(2, (count / data.stats.words) * 100)}%`,
                        background: TIER_MARK_COLOR[tier],
                      }}
                    />
                  );
                })}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 13,
                fontFamily: fonts.book, fontWeight: 400,
                color: theme.muted,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: compactLegend ? 12 : 16 }}>
                {RARITY_ORDER.map((tier) => (
                  <div key={tier} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <OgTierMark tier={tier} size={14} />
                    {!compactLegend && <span>{tier}</span>}
                    <span style={{ fontFamily: fonts.bold, fontWeight: 800, color: theme.ink }}>{rarityMix[tier]}</span>
                  </div>
                ))}
              </div>
              <span style={{ fontFamily: fonts.bold, fontWeight: 800, color: theme.accent }}>
                {raritiesOwned} / 5{raritiesOwned === 5 ? " Full Spectrum" : " rarities"}
              </span>
            </div>
          </div>
        )}

        {/* Compact Vitals strip */}
        {cfg.showLedger && showVitals && (
          <div
            style={{
              display: "flex",
              borderTop: `1.5px solid ${theme.rule}`,
              background: theme.well,
            }}
          >
            {[
              { val: fmtPct(data.stats.dailySharePct), lbl: "Daily $WORD share" },
              {
                val:
                  data.stats.bestStreak > 0
                    ? `${data.stats.bestStreak} ${data.stats.bestStreak === 1 ? "day" : "days"}`
                    : "0 days",
                lbl: "Longest wake streak",
              },
              {
                val: data.stats.earliestCardNumber ? `#${data.stats.earliestCardNumber}` : "–",
                lbl: "Earliest card",
              },
            ].map((v, i) => (
              <div
                key={v.lbl}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  padding: "9px 14px",
                  borderRight: i < 2 ? `1.5px solid ${theme.rule}` : "none",
                  gap: 2,
                }}
              >
                <span style={{ fontFamily: fonts.bold, fontWeight: 800, fontSize: 18, color: theme.ink }}>{v.val}</span>
                <span style={{ fontFamily: fonts.book, fontWeight: 400, fontSize: 12, color: theme.muted }}>{v.lbl}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    ) : null;

  const renderAzMatrix = (singleRow: boolean) => {
    const rows = singleRow ? [alphabet] : [alphabet.slice(0, 13), alphabet.slice(13, 26)];
    const cellH = singleRow ? 28 : isSquare ? 42 : isTall ? 40 : 34;
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          background: theme.card,
          border: `2px solid ${theme.ruleStrong}`,
          borderRadius: 16,
          padding: singleRow ? "9px 14px" : "12px 16px",
          gap: 7,
          width: "100%",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 13,
            fontFamily: fonts.book, fontWeight: 400,
            color: theme.muted,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontFamily: fonts.bold, fontWeight: 800, color: theme.ink }}>Alphabet</span>
            <RoundDot color={theme.muted} size={4} />
            <span>{alphaHeld} / 26 held</span>
          </div>
          <span>{grailHeld} / 5 Grail letters (J K Q X Z)</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          {rows.map((row, rIdx) => (
            <div key={rIdx} style={{ display: "flex", gap: singleRow ? 3 : 5, width: "100%" }}>
              {row.map((lvl, cIdx) => {
                const idx = singleRow ? cIdx : rIdx * 13 + cIdx;
                const ch = String.fromCharCode(65 + idx);
                const isGrail = GRAIL_LETTER_INDICES.has(idx);
                const isUpper = lvl === 2;
                const isHeld = lvl >= 1;
                return (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      position: "relative",
                      flex: 1,
                      height: cellH,
                      borderRadius: singleRow ? 6 : 8,
                      border: isUpper
                        ? "1.5px solid #d69d2c"
                        : isHeld
                          ? `1.5px solid ${theme.ruleStrong}`
                          : `1.5px dashed ${theme.rule}`,
                      background: isUpper ? theme.goldSoft : isHeld ? theme.card : theme.well,
                      color: isUpper ? theme.gold : isHeld ? theme.ink : theme.muted,
                      opacity: isHeld ? 1 : 0.48,
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: fonts.bold, fontWeight: 800,
                      fontSize: singleRow ? 13 : 16,
                    }}
                  >
                    <span>{isUpper ? ch : ch.toLowerCase()}</span>
                    {isGrail && (
                      <div
                        style={{
                          display: "flex",
                          position: "absolute",
                          top: 3,
                          right: 3,
                          width: singleRow ? 4 : 5,
                          height: singleRow ? 4 : 5,
                          borderRadius: 999,
                          background: TIER_MARK_COLOR.Mythic,
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  };

  // Compute Showcase card sizing cleanly per layout & ratio
  const showcaseCount = Math.max(1, Math.min(3, cards.length));
  const showcaseGap = 14;
  const showcaseCardW =
    showcaseCount === 1
      ? Math.min(500, innerW)
      : Math.floor((innerW - showcaseGap * (showcaseCount - 1)) / showcaseCount);
  const maxShowcaseH =
    cfg.ratio === "1.91:1"
      ? cfg.showAz
        ? 142
        : cfg.showLedger || cfg.showRarity
          ? 176
          : 270
      : isTall
        ? cfg.showAz
          ? 200
          : 240
        : 270;
  const showcaseCardH = Math.min(maxShowcaseH, Math.round((showcaseCardW * 9) / 16));

  let centerBody: ReactNode;
  if (cfg.layout === "hero" && leadCard) {
    const heroW = isSquare ? Math.min(620, innerW) : Math.round(innerW * 0.50);
    const heroH = Math.min(isSquare ? 330 : isTall ? 340 : 285, Math.round((heroW * 9) / 16));
    centerBody = (
      <div
        style={{
          display: "flex",
          flexDirection: isSquare ? "column" : "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
          width: "100%",
        }}
      >
        <OgMiniWordCard card={leadCard} width={heroW} height={heroH} hero fonts={fonts} />
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 12, width: "100%" }}>
          {ledgerNode}
          {cfg.showAz && renderAzMatrix(true)}
        </div>
      </div>
    );
  } else if (cfg.layout === "ledger") {
    centerBody = (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%" }}>
        {ledgerNode}
        {renderAzMatrix(false)}
      </div>
    );
  } else if (cfg.layout === "folio") {
    const folioWms = chosenWms.slice(0, 8);
    const row1 = folioWms.slice(0, 4);
    const row2 = folioWms.slice(4, 8);
    const medPx = isSquare ? 68 : isTall ? 58 : 48;
    centerBody = (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
        {ledgerNode}
        {folioWms.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
            {[row1, ...(row2.length > 0 ? [row2] : [])].map((row, rIdx) => (
              <div key={rIdx} style={{ display: "flex", gap: 10, width: "100%" }}>
                {row.map((wm) => (
                  <div
                    key={wm.id}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      flex: 1,
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 7,
                      padding: isSquare ? "14px 10px" : "10px 8px",
                      borderRadius: 14,
                      background: theme.card,
                      border: `2px solid ${theme.ruleStrong}`,
                    }}
                  >
                    <OgMedallion wm={wm} px={medPx} theme={theme} />
                    <span
                      style={{
                        fontFamily: fonts.bold, fontWeight: 800,
                        fontSize: isSquare ? 15 : 13,
                        color: theme.ink,
                      }}
                    >
                      {labelFor(wm)}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              padding: "24px",
              borderRadius: 14,
              border: `2px dashed ${theme.ruleStrong}`,
              color: theme.muted,
              justifyContent: "center",
              fontFamily: fonts.book, fontWeight: 400,
              fontSize: 16,
            }}
          >
            No Wordmarks unlocked yet
          </div>
        )}
      </div>
    );
  } else {
    // Default Layout A: 3-Word Showcase
    centerBody = (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
        {ledgerNode}
        {cards.length > 0 ? (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: showcaseGap,
              width: "100%",
            }}
          >
            {cards.map((card) => (
              <OgMiniWordCard
                key={card.word}
                card={card}
                width={showcaseCardW}
                height={showcaseCardH}
                hero={cards.length === 1}
                fonts={fonts}
              />
            ))}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              padding: "22px",
              borderRadius: 14,
              border: `2px dashed ${theme.ruleStrong}`,
              color: theme.muted,
              justifyContent: "center",
              fontFamily: fonts.book, fontWeight: 400,
              fontSize: 16,
            }}
          >
            Collecting words on Base
          </div>
        )}
        {cfg.showAz && renderAzMatrix(true)}
      </div>
    );
  }

  const footerVisible =
    cfg.layout === "folio" ? cfg.showUrl || cards.length > 0 : cfg.showWm || cfg.showUrl;
  const footerMaxWms = isSquare ? 5 : 6;

  return (
    <div
      style={{
        display: "flex",
        width,
        height,
        background: theme.tableBg,
        padding: `${padY}px ${padX}px`,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          position: "relative",
          width: "100%",
          height: "100%",
          borderRadius: 28,
          border: `4px solid ${theme.border}`,
          background: theme.bg,
          boxShadow: `0 8px 0 ${theme.shadow}`,
          padding: isSquare ? "26px 28px 22px" : "22px 26px 18px",
          justifyContent: "space-between",
          overflow: "hidden",
        }}
      >
        {/* Banknote inner double hairline */}
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: 9,
            right: 9,
            bottom: 9,
            left: 9,
            borderRadius: 19,
            border: `1.5px solid ${theme.rule}`,
          }}
        />

        {/* Top Identity Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {safePfp ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={safePfp}
                alt=""
                width={54}
                height={54}
                referrerPolicy="no-referrer"
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 999,
                  border: `3px solid ${theme.border}`,
                  objectFit: "cover",
                }}
              />
            ) : (
              <div
                style={{
                  display: "flex",
                  width: 54,
                  height: 54,
                  borderRadius: 999,
                  border: `3px solid ${theme.border}`,
                  background: "#84b4ef",
                  color: "#1b1714",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: fonts.bold, fontWeight: 800,
                  fontSize: 20,
                }}
              >
                {initials}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span
                  style={{
                    fontFamily: fonts.bold, fontWeight: 800,
                    fontSize: 26,
                    color: theme.ink,
                    lineHeight: 1.1,
                  }}
                >
                  {displayName}
                </span>
                {cfg.showPin && pinnedState && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                      padding: "4px 12px 4px 6px",
                      borderRadius: 999,
                      border: `2px solid ${theme.ruleStrong}`,
                      background: theme.card,
                      fontFamily: fonts.bold, fontWeight: 800,
                      fontSize: 15,
                      color: theme.ink,
                    }}
                  >
                    <OgMedallion wm={pinnedState} px={24} theme={theme} showPips={false} />
                    <span>{labelFor(pinnedState)}</span>
                  </div>
                )}
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontFamily: fonts.book, fontWeight: 400,
                  fontSize: 15,
                  color: theme.muted,
                }}
              >
                <span>{shortAddr(data.account)}</span>
                {data.memberSince && (
                  <>
                    <RoundDot color={theme.muted} size={4} />
                    <span>{data.memberSince}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right Brand Lockup */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                display: "flex",
                width: 34,
                height: 34,
                borderRadius: 8,
                border: "2.5px solid #1b1714",
                background: "#fcf8ee",
                color: "#1b1714",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: fonts.bold, fontWeight: 800,
                fontSize: 18,
                boxShadow: "0 2.5px 0 #1b1714",
              }}
            >
              L
            </div>
            <span
              style={{
                fontFamily: fonts.bold, fontWeight: 800,
                fontSize: 20,
                color: theme.ink,
              }}
            >
              Lexigotchi
            </span>
          </div>
        </div>

        {/* Center Content */}
        <div
          style={{
            display: "flex",
            flex: 1,
            width: "100%",
            alignItems: "center",
            justifyContent: "center",
            padding: "10px 0",
          }}
        >
          {centerBody}
        </div>

        {/* Bottom Footer Strip */}
        {footerVisible && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              paddingTop: 12,
              borderTop: `2px dashed ${theme.ruleStrong}`,
              gap: 12,
            }}
          >
            {cfg.layout === "folio" ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontFamily: fonts.bold, fontWeight: 800,
                  fontSize: 15,
                  color: theme.muted,
                }}
              >
                {cards.length > 0 && (
                  <span>Showcase: {cards.map((c) => c.word).join(" / ")}</span>
                )}
              </div>
            ) : cfg.showWm ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {chosenWms.slice(0, footerMaxWms).map((wm) => (
                  <OgMedallion key={wm.id} wm={wm} px={42} theme={theme} />
                ))}
                <span
                  style={{
                    fontFamily: fonts.bold, fontWeight: 800,
                    fontSize: 15,
                    color: theme.muted,
                    marginLeft: 4,
                  }}
                >
                  {unlockedWms.length} / {data.wordmarks.length} Wordmarks
                </span>
              </div>
            ) : (
              <div style={{ display: "flex" }} />
            )}

            {cfg.showUrl && (
              <span
                style={{
                  fontFamily: fonts.bold, fontWeight: 800,
                  fontSize: 16,
                  color: theme.muted,
                }}
              >
                {footerUrl}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
