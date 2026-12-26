"use client";
/**
 * Bespoke engraved Silver / Gold / Prismatic Wordmark medallion with Lexigotchi banknote
 * double-hairline + milled bead inner border and signature Icon Moments (styles/wordmark-motion.css).
 */
import { useId } from "react";
import {
  tierMetal,
  WORDMARK_BY_ID,
  wordmarkLabel,
  type WordmarkIcon,
  type WordmarkId,
  type WordmarkTier,
} from "@/lib/wordmarks";

export { wordmarkLabel };

export type WordmarkMedallionSize = "xs" | "sm" | "md" | "lg";

const GLYPH_PX: Record<WordmarkMedallionSize, number> = {
  xs: 14,
  sm: 20,
  md: 24,
  lg: 29,
};

const INK = "#1b1714";
const PAPER = "#fcf7ea";
const GOLD = "#e0a93b";
const GOLD_GLINT = "#f9e29c";
const WOOD = "#e8c98a";
const CANDY = "#d8463f";
const TEAL = "#2a9d8f";
const SKY = "#7fb0ef";

// 32 evenly-spaced round milled-coin beads around r=42.6 in a 100x100 medallion frame
const MILLED_BEADS = Array.from({ length: 32 }, (_, i) => {
  const a = (i / 32) * Math.PI * 2;
  return {
    cx: Number((50 + 42.6 * Math.cos(a)).toFixed(1)),
    cy: Number((50 + 42.6 * Math.sin(a)).toFixed(1)),
  };
});

function MedallionFrame() {
  return (
    <svg className="wm-frame" viewBox="0 0 100 100" aria-hidden="true">
      <path
        d="M18 33 A37 37 0 0 1 64 15"
        fill="none"
        stroke="rgba(255,255,255,0.82)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="50" cy="50" r="45.6" fill="none" stroke="rgba(27,23,20,0.28)" strokeWidth="1" />
      {MILLED_BEADS.map((b, idx) => (
        <circle key={idx} cx={b.cx} cy={b.cy} r="1.05" fill="rgba(27,23,20,0.42)" />
      ))}
      <circle cx="50" cy="50" r="39.4" fill="none" stroke="rgba(27,23,20,0.22)" strokeWidth="0.9" />
    </svg>
  );
}

function WordmarkGlyph({ icon, color, size }: { icon: WordmarkIcon; color: string; size: number }) {
  const uid = useId().replace(/:/g, "");

  return (
    <svg className="wm-glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {icon === "curtains" && (
        <>
          <rect x="4" y="4.8" width="16" height="15.2" rx="1.6" fill="#231c18" stroke={INK} strokeWidth="1.5" />
          <g className="wm-p-pop">
            <path
              d="M12 10.6l.95 2.1 2.15.95-2.15.95-.95 2.1-.95-2.1-2.15-.95 2.15-.95z"
              fill={GOLD}
              stroke={GOLD_GLINT}
              strokeWidth="0.45"
            />
          </g>
          <g className="wm-p-curtain-l">
            <path
              d="M4 5.2h6.6c-.4 4.2-1.2 6.8-3.4 8.7 1.3 1.5 1.8 3.6 1.8 6.1H4z"
              fill={CANDY}
              stroke={INK}
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
            <path d="M5.6 13.7h2.4" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" />
          </g>
          <g className="wm-p-curtain-r">
            <path
              d="M20 5.2h-6.6c.4 4.2 1.2 6.8 3.4 8.7-1.3 1.5-1.8 3.6-1.8 6.1H20z"
              fill={CANDY}
              stroke={INK}
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
            <path d="M18.4 13.7h-2.4" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" />
          </g>
          <path
            d="M3.2 4.8h17.6v2.1c-1.4.8-3 .8-4.4 0-1.4.8-3 .8-4.4 0-1.4.8-3 .8-4.4 0-1.4.8-3 .8-4.4 0z"
            fill={GOLD}
            stroke={INK}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
        </>
      )}

      {icon === "flask" && (
        <>
          <g className="wm-p-bub1">
            <circle cx="10.8" cy="12" r="1.15" fill={PAPER} stroke={INK} strokeWidth="1" />
          </g>
          <g className="wm-p-bub2">
            <circle cx="13.8" cy="10.2" r="0.95" fill={GOLD} stroke={INK} strokeWidth="0.9" />
          </g>
          <g className="wm-p-tip">
            <path
              d="M9.2 4h5.6M10.4 4v5.2L6.2 17.6A1.7 1.7 0 007.7 20h8.6a1.7 1.7 0 001.5-2.4l-4.2-8.4V4"
              fill={PAPER}
              stroke={INK}
              strokeWidth="1.65"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <path
              d="M7.6 15.2h8.8l1.2 2.4a1.3 1.3 0 01-1.2 1.9H7.6a1.3 1.3 0 01-1.2-1.9z"
              fill={color}
              stroke={INK}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
          </g>
        </>
      )}

      {icon === "passport" && (
        <g className="wm-p-press">
          <g transform="rotate(-10 12 12)">
            <rect x="3.2" y="5.6" width="17.6" height="12.8" rx="3.1" fill={PAPER} stroke={CANDY} strokeWidth="1.65" />
            <rect
              x="5"
              y="7.4"
              width="14"
              height="9.2"
              rx="1.7"
              fill="none"
              stroke={CANDY}
              strokeWidth="0.95"
              strokeDasharray="2.3 1.25"
            />
            <circle cx="8.9" cy="12" r="2.25" fill="none" stroke={INK} strokeWidth="1.55" />
            <path
              d="M16.9 10.65a2.25 2.25 0 1 0 .2 2.75v-1.25h-1.85"
              fill="none"
              stroke={INK}
              strokeWidth="1.55"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      )}

      {icon === "quill" && (
        <>
          <path className="wm-p-ink" d="M4.2 19.6c3.2-1.6 6.8-.4 10.6-1.8" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
          <g className="wm-p-quill">
            <path
              d="M19.2 4.2C13.6 4.8 8.8 9.2 6.8 16.4l3.3-.9c3.7-1.1 7.3-4.3 9.1-11.3z"
              fill={color}
              stroke={INK}
              strokeWidth="1.65"
              strokeLinejoin="round"
            />
            <path d="M14.5 8.5L5.2 19" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          </g>
        </>
      )}

      {icon === "scroll" && (
        <g className="wm-p-pop">
          <path d="M4.1 7.6V6.1a2.1 2.1 0 0 1 4.2 0v1.5z" fill="#e2be7d" stroke={INK} strokeWidth="1.55" strokeLinejoin="round" />
          <path
            d="M6.2 4h10.2a2.2 2.2 0 0 1 2.2 2.2v11.6a2.2 2.2 0 0 1-2.2 2.2H9.6a2.3 2.3 0 0 1-2.3-2.3V6.1A2.1 2.1 0 0 0 6.2 4z"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <path
            d="M10.1 16.5h9.8v1.2a2.3 2.3 0 0 1-2.3 2.3H9.6a2.3 2.3 0 0 0 2.3-2.3c0-.5-.7-1.2-1.8-1.2z"
            fill="#e2be7d"
            stroke={INK}
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <path
            className="wm-p-ink"
            d="M10.1 7.7h5.8M10.1 10.1h5.8M10.1 12.5h5.8M10.1 14.6h4.2"
            fill="none"
            stroke={INK}
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </g>
      )}

      {icon === "ribbon" && (
        <>
          <g className="wm-p-swing">
            <path d="M9.1 13.6L7.4 21l4.6-2.1L16.6 21l-1.7-7.4" fill="#2f6fe0" stroke={INK} strokeWidth="1.55" strokeLinejoin="round" />
          </g>
          <g className="wm-p-pop">
            <circle cx="12" cy="9.4" r="5.3" fill={GOLD} stroke={INK} strokeWidth="1.65" />
            <circle cx="12" cy="9.4" r="2.6" fill={PAPER} stroke={INK} strokeWidth="1.15" />
          </g>
        </>
      )}

      {icon === "gem" && (
        <>
          <g className="wm-p-pop">
            <polygon points="7.2,5 16.8,5 20.5,9.6 12,19.8 3.5,9.6" fill="#9a72e3" stroke={INK} strokeWidth="1.65" strokeLinejoin="round" />
            <polygon points="7.2,5 16.8,5 15.2,9.6 8.8,9.6" fill="#dccbff" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
            <polygon points="8.8,9.6 15.2,9.6 12,19.8" fill="#7c52cc" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
            <path d="M3.5 9.6h17M7.2 5l1.6 4.6M16.8 5l-1.6 4.6" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
            <path d="M8.6 6.7h4.2" stroke="#ffffff" strokeWidth="1.25" strokeLinecap="round" />
          </g>
          <path className="wm-p-sheen" d="M7.5 4.8l4 13.5" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" opacity="0" />
        </>
      )}

      {icon === "grid" && (
        <>
          <g className="wm-p-hop1">
            <rect x="4" y="4" width="6.8" height="6.8" rx="1.6" fill={color} stroke={INK} strokeWidth="1.55" />
            <rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.6" fill={GOLD} stroke={INK} strokeWidth="1.55" />
          </g>
          <g className="wm-p-hop2">
            <rect x="13.2" y="4" width="6.8" height="6.8" rx="1.6" fill={PAPER} stroke={INK} strokeWidth="1.55" />
            <rect x="4" y="13.2" width="6.8" height="6.8" rx="1.6" fill={PAPER} stroke={INK} strokeWidth="1.55" />
          </g>
        </>
      )}

      {icon === "mythic" && (
        <>
          <circle className="wm-p-halo" cx="12" cy="12" r="8.2" fill="none" stroke="#8455d6" strokeWidth="1.4" opacity="0" />
          <g className="wm-p-pop">
            <path
              d="M12 2.4l2.7 6.9 6.9 2.7-6.9 2.7-2.7 6.9-2.7-6.9-6.9-2.7 6.9-2.7z"
              fill="#8455d6"
              stroke={INK}
              strokeWidth="1.65"
              strokeLinejoin="round"
            />
            <path
              d="M12 5.4l1.3 3.9 3.9 1.3"
              fill="none"
              stroke="#dccbff"
              strokeWidth="1"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.85"
            />
            <circle cx="12" cy="12" r="2.3" fill={GOLD} stroke={INK} strokeWidth="1.2" />
          </g>
        </>
      )}

      {icon === "prism" && (
        <>
          <path className="wm-p-beam" d="M2.2 14.2L8.4 11.4" stroke={INK} strokeWidth="2.1" strokeLinecap="round" />
          <path className="wm-p-beam" d="M2.2 14.2L8.4 11.4" stroke="#ffffff" strokeWidth="1.15" strokeLinecap="round" />
          <g className="wm-p-beam" strokeLinecap="round" strokeWidth="1.55">
            <path d="M14.1 10.6L21.5 7.4" stroke={CANDY} />
            <path d="M14.6 11.6L21.8 9.8" stroke={GOLD} />
            <path d="M15.0 12.6L21.8 12.4" stroke={TEAL} />
            <path d="M15.4 13.6L21.6 14.9" stroke="#3b82f6" />
            <path d="M15.8 14.6L21.2 17.4" stroke="#8b5cf6" />
          </g>
          <g className="wm-p-pop">
            <polygon points="11.2,4.4 17.6,18.2 4.8,18.2" fill="#f2f7fc" stroke={INK} strokeWidth="1.65" strokeLinejoin="round" />
            <path d="M11.2 5.4L8.6 17.6" stroke={SKY} strokeWidth="1.2" opacity="0.7" />
          </g>
        </>
      )}

      {icon === "handshake" && (
        <>
          <g className="wm-p-sparks" stroke={GOLD} strokeWidth="1.4" strokeLinecap="round">
            <path d="M12 3.1v1.9M8.6 4.5l1.0 1.2M15.4 4.5l-1.0 1.2" />
          </g>
          <g className="wm-p-shake" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M4.6 12.8l2-3.2 2.6-1.4c1-.5 2.1-.4 3 .2l4.4 2.5 2.7 1.8-3.4 1.6-4.2 3.4c-.8.6-2 .6-2.8 0z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="1.5"
            />
            <path
              d="M19.3 12.8l-3.4 2.6-2.2 2.1c-.6.5-1.5.6-2.1.1l-.4-.3 4.6-3.7-2.9-2.2-1.4 1.3c-.5.5-1.3.5-1.8 0s-.5-1.3 0-1.8l2-2c.8-.8 1.9-1 2.9-.6l2.9 1.3z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="1.5"
            />
            <path d="M14.3 14.9l-1.6-1.2M13 16.3l-1.6-1.2M11.5 17.5l-1.3-1" fill="none" stroke={INK} strokeWidth="1.35" />
            <path d="M2.2 11.2l2.3-3.2 2.4 1.7-2.3 3.2z" fill={SKY} stroke={INK} strokeWidth="1.45" />
            <path d="M21.8 11.2l-2.3-3.2-2.4 1.7 2.3 3.2z" fill={GOLD} stroke={INK} strokeWidth="1.45" />
          </g>
        </>
      )}

      {icon === "up" && (
        <g className="wm-p-hop1">
          <path d="M12 4.2l6.8 7.3h-4.1v8.2H9.3v-8.2H5.2z" fill={GOLD} stroke={INK} strokeWidth="1.65" strokeLinejoin="round" />
          <path d="M12 7.4l2.8 3.1h-5.6z" fill={PAPER} />
        </g>
      )}

      {icon === "gilded" && (
        <>
          <defs>
            <linearGradient id={`gl-${uid}`} x1="15%" y1="5%" x2="88%" y2="95%">
              <stop offset="0%" stopColor="#fff4b8" />
              <stop offset="38%" stopColor="#f0be43" />
              <stop offset="76%" stopColor="#d59421" />
              <stop offset="100%" stopColor="#b47412" />
            </linearGradient>
          </defs>
          <g className="wm-p-tip">
            <path
              d="M11.4 3.6c4.5 1.4 6.9 5.1 6.1 10-.6 3.5-3.1 5.9-6.1 6.7-3-.8-5.5-3.2-6.1-6.7-.8-4.9 1.6-8.6 6.1-10z"
              fill={`url(#gl-${uid})`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path d="M11.4 4.2c-3.8 1.5-5.6 4.7-5 9 .5 3 2.5 5.1 5 5.9z" fill="#fff6cc" fillOpacity="0.32" />
            <path d="M7.8 9.2c.7-2 1.8-3.3 3.1-4.1" fill="none" stroke="#ffffff" strokeWidth="1.25" strokeLinecap="round" opacity="0.82" />
            <path d="M11.4 5.7v13.4M11.4 10.2l2.9-2.1M11.4 13.6l-2.9-2.1" stroke={INK} strokeWidth="1.18" strokeLinecap="round" />
          </g>
          <path className="wm-p-sheen" d="M7 6.5l8.8 11.5" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0" />
          <g className="wm-p-twinkle1">
            <path
              d="M18.4 3.4l.75 1.95 1.95.75-1.95.75-.75 1.95-.75-1.95-1.95-.75 1.95-.75z"
              fill={GOLD_GLINT}
              stroke={INK}
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
          </g>
          <g className="wm-p-twinkle2">
            <path
              d="M5.2 15.6l.55 1.35 1.35.55-1.35.55-.55 1.35-.55-1.35-1.35-.55 1.35-.55z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="0.85"
              strokeLinejoin="round"
            />
          </g>
        </>
      )}

      {icon === "holo" && (
        <>
          <defs>
            <linearGradient id={`hg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ff5ccf" />
              <stop offset="26%" stopColor="#ffd447" />
              <stop offset="52%" stopColor="#2ee6b8" />
              <stop offset="76%" stopColor="#3b9eff" />
              <stop offset="100%" stopColor="#9b5cff" />
            </linearGradient>
            <linearGradient id={`hgi-${uid}`} x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ff9be6" />
              <stop offset="35%" stopColor="#fff099" />
              <stop offset="68%" stopColor="#7ef7e4" />
              <stop offset="100%" stopColor="#a88cff" />
            </linearGradient>
          </defs>
          <g className="wm-p-pop wm-p-holo">
            <polygon points="12,2.6 20,7.2 20,16.8 12,21.4 4,16.8 4,7.2" fill={`url(#hg-${uid})`} stroke={INK} strokeWidth="1.65" strokeLinejoin="round" />
            <polygon points="12,6.2 17,9.1 17,14.9 12,17.8 7,14.9 7,9.1" fill={`url(#hgi-${uid})`} stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
            <path d="M12 2.6v3.6M20 7.2l-3 1.9M20 16.8l-3-1.9M12 21.4v-3.6M4 16.8l3-1.9M4 7.2l3 1.9" stroke="#ffffff" strokeWidth="0.95" strokeOpacity="0.8" />
            <path d="M12 9.1l1 1.9 1.9 1-1.9 1-1 1.9-1-1.9-1.9-1 1.9-1z" fill="#ffffff" stroke={INK} strokeWidth="0.85" strokeLinejoin="round" />
          </g>
          <path className="wm-p-sheen" d="M6.5 4.8l11 14.4" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" opacity="0" />
        </>
      )}

      {icon === "flipclock" && (
        <>
          <rect x="2.6" y="5.4" width="18.8" height="13.4" rx="2.6" fill={WOOD} stroke={INK} strokeWidth="1.6" />
          <path d="M6.2 18.8v1.6M17.8 18.8v1.6M21.4 10.2h1.2v3.8h-1.2" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          <rect x="4.6" y="7.4" width="6.6" height="9.4" rx="1.3" fill="#1e1b18" stroke={INK} strokeWidth="1.15" />
          <rect x="6.5" y="9.1" width="2.8" height="6" rx="1.1" fill="none" stroke="#ffffff" strokeWidth="1.35" />
          <path d="M4.6 12.1h6.6" stroke={WOOD} strokeWidth="1.15" />
          <rect x="12.8" y="7.4" width="6.6" height="9.4" rx="1.3" fill="#1e1b18" stroke={INK} strokeWidth="1.15" />
          <g className="wm-p-flap">
            <rect x="12.9" y="7.5" width="6.4" height="4.5" rx="1" fill="#2c2724" />
            <path d="M15.1 9.1h2v2.9" fill="none" stroke={GOLD_GLINT} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <path d="M15.1 15.1h2v-2.7" fill="none" stroke="#ffffff" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12.8 12.1h6.6" stroke={WOOD} strokeWidth="1.15" />
        </>
      )}

      {icon === "case" && (
        <>
          <g className="wm-p-pop">
            <rect x="5.4" y="3.2" width="13.2" height="17.6" rx="2.4" fill={PAPER} stroke={INK} strokeWidth="1.65" />
            <rect x="7.4" y="5.2" width="9.2" height="3.2" rx="0.8" fill={color} stroke={INK} strokeWidth="1.15" />
            <rect x="7.4" y="10" width="9.2" height="8.6" rx="1.2" fill="#e6d5b0" stroke={INK} strokeWidth="1.25" />
          </g>
          <path className="wm-p-sheen" d="M6.5 18L17.5 6" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" opacity="0" />
        </>
      )}

      {icon === "pot" && (
        <>
          <ellipse cx="12" cy="6.4" rx="6.8" ry="4" fill="#f0a617" opacity="0.22" />
          <g className="wm-p-hop1">
            <ellipse cx="9.4" cy="7.4" rx="2.7" ry="1.65" fill={GOLD} stroke={INK} strokeWidth="1.35" />
            <ellipse cx="9.2" cy="7.1" rx="1.3" ry="0.55" fill={GOLD_GLINT} />
          </g>
          <g className="wm-p-hop2">
            <ellipse cx="14.4" cy="6.5" rx="2.8" ry="1.7" fill={GOLD} stroke={INK} strokeWidth="1.35" />
            <ellipse cx="14.2" cy="6.2" rx="1.4" ry="0.58" fill={GOLD_GLINT} />
          </g>
          <g className="wm-p-pop">
            <path d="M5.6 10.2C2.9 13.5 3.6 19.6 8 21.5h8c4.4-1.9 5.1-8 2.4-11.3z" fill={WOOD} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
            <rect x="4.5" y="8.2" width="15" height="2.8" rx="1.4" fill={WOOD} stroke={INK} strokeWidth="1.6" />
            <path d="M15.4 13.3c1.1 1.9 1.1 4.2 0 5.9M17.2 13c.9 1.7 1 3.8 .3 5.4" fill="none" stroke={INK} strokeWidth="0.95" opacity="0.48" strokeLinecap="round" />
          </g>
          <g className="wm-p-rays" stroke={INK} strokeWidth="1.15" strokeLinecap="round">
            <path d="M18.4 1.8v3.4M16.9 3.5h3M6.2 2.8v2.2M5.2 3.9h2" />
          </g>
        </>
      )}

      {icon === "target" && (
        <>
          <circle cx="11.2" cy="12.8" r="7.5" fill={PAPER} stroke={INK} strokeWidth="1.6" />
          <circle cx="11.2" cy="12.8" r="4.7" fill={TEAL} stroke={INK} strokeWidth="1.3" />
          <circle cx="11.2" cy="12.8" r="1.9" fill={GOLD} stroke={INK} strokeWidth="1.15" />
          <g className="wm-p-dart">
            <path d="M11.6 12.4L18.2 5.8" stroke={INK} strokeWidth="1.75" strokeLinecap="round" />
            <path d="M16.2 7.8l.4-3.2 2.4-1.2-.8 2.4 2.4-.8-1.2 2.4z" fill={CANDY} stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
          </g>
        </>
      )}

      {icon === "stall" && (
        <>
          <g className="wm-p-hop2">
            <circle cx="12" cy="15.8" r="2.3" fill={GOLD} stroke={INK} strokeWidth="1.3" />
          </g>
          <g className="wm-p-hop1">
            <path
              d="M4.2 9.4l1.5-4.6h12.6l1.5 4.6v1.4a2.2 2.2 0 01-4.4 0 2.2 2.2 0 01-4.4 0 2.2 2.2 0 01-4.4 0 2.2 2.2 0 01-2.4-1.4z"
              fill={color}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </g>
          <path d="M6.2 13v6.5h11.6V13" fill="none" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        </>
      )}

      {icon === "venn" && (
        <>
          <g className="wm-p-venn-l">
            <circle cx="9.1" cy="12" r="6.1" fill={SKY} fillOpacity="0.72" stroke={INK} strokeWidth="1.65" />
          </g>
          <g className="wm-p-venn-r">
            <circle cx="14.9" cy="12" r="6.1" fill={TEAL} fillOpacity="0.72" stroke={INK} strokeWidth="1.65" />
          </g>
          <g className="wm-p-pop">
            <path d="M12 6.62A6.1 6.1 0 0 1 12 17.38A6.1 6.1 0 0 1 12 6.62Z" fill={GOLD} fillOpacity="0.88" stroke={INK} strokeWidth="1.45" />
          </g>
        </>
      )}

      {icon === "horn" && (
        <>
          <g className="wm-p-rays" stroke={GOLD} strokeWidth="1.5" strokeLinecap="round">
            <path d="M18.6 8.2l2-1.4M19.3 11.8h2.3M18.6 15.4l2 1.4" />
          </g>
          <g className="wm-p-tip">
            <path
              d="M4.2 10.2h3.4l8.8-4.4v12.4l-8.8-4.4H4.2a1.4 1.4 0 01-1.4-1.4v-.8a1.4 1.4 0 011.4-1.4z"
              fill={GOLD}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path d="M6.4 13.8l1.2 4.6h2.2l-1-4.1" fill={CANDY} stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M15.4 7.8v8.4" stroke={PAPER} strokeWidth="1.15" strokeLinecap="round" opacity="0.75" />
          </g>
        </>
      )}
    </svg>
  );
}

export function WordmarkMedallion({
  id,
  tier = 1,
  size = "sm",
  ghost = false,
  playing = false,
  lockIn = false,
  className = "",
}: {
  id: WordmarkId;
  tier?: WordmarkTier;
  size?: WordmarkMedallionSize;
  ghost?: boolean;
  playing?: boolean;
  lockIn?: boolean;
  className?: string;
}) {
  const def = WORDMARK_BY_ID[id];
  const metal = !ghost && def.tiers && tier > 0 ? tierMetal(tier) : "silver";
  const showPips = !ghost && size !== "xs" && Boolean(def.tiers) && tier > 0;
  const metalClass = metal === "gold" ? "wm-tier-gold" : metal === "prism" ? "wm-tier-prism" : "";

  return (
    <span
      className={`wm-wrap ${className}`}
      data-wm-play={playing ? "" : undefined}
      data-wm-lock={lockIn ? "" : undefined}
    >
      <span className={`wm-medallion wm-${size} ${metalClass} ${ghost ? "wm-ghost" : ""}`}>
        {size !== "xs" && <MedallionFrame />}
        <WordmarkGlyph icon={def.icon} color={def.color} size={GLYPH_PX[size]} />
      </span>
      {showPips && (
        <span className="wm-pips" aria-hidden="true">
          {Array.from({ length: tier }, (_, i) => (
            <i key={i} className={`wm-pip ${tier >= 3 ? "wm-pip-max" : ""}`} />
          ))}
        </span>
      )}
    </span>
  );
}
