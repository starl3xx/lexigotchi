/**
 * Pure types, presets, sanitization, and payload validation for the /admin Card Studio.
 * Shared between the client studio UI (`components/admin/tabs/CardStudioTab.tsx`) and the
 * server-gated render route (`app/api/admin/card-studio/render/route.ts`).
 */
import { TIERS, type Tier } from "@/lib/economy";
import { SCENE_IDS, type SceneId } from "@/lib/scenes";

export const CARD_STUDIO_MIN_LEN = 1;
export const CARD_STUDIO_MAX_LEN = 10;

export const CARD_STUDIO_FORMATS = ["x", "farcaster", "square", "front", "stage", "back"] as const;
export type CardStudioFormat = (typeof CARD_STUDIO_FORMATS)[number];

export const CARD_STUDIO_GROUNDS = ["light", "dark", "navy"] as const;
export type CardStudioGround = (typeof CARD_STUDIO_GROUNDS)[number];

export const CARD_STUDIO_MOODS = ["idle", "peckish", "hungry"] as const;
export type CardStudioMood = (typeof CARD_STUDIO_MOODS)[number];

export const CARD_STUDIO_TIERS: readonly Tier[] = TIERS.map((t) => t.name);

export const STUDIO_FORMAT_META: Record<
  Exclude<CardStudioFormat, "stage">,
  { label: string; size: string; framed: boolean; width: number; height: number }
> = {
  x: { label: "X / Twitter (16:9)", size: "1920×1080", framed: true, width: 1920, height: 1080 },
  farcaster: { label: "Farcaster 3:2", size: "1920×1280", framed: true, width: 1920, height: 1280 },
  square: { label: "Square / NFT", size: "2048×2048", framed: true, width: 2048, height: 2048 },
  front: { label: "Bare front", size: "1920×1080", framed: false, width: 1920, height: 1080 },
  back: { label: "Card back", size: "1920×1080", framed: false, width: 1920, height: 1080 },
};

export interface StudioCollabConfig {
  a: string;
  b: string;
  partner?: string;
  /** Optional safe base64 `data:image/...` URI for the front collab seal. */
  stampDataUrl?: string | null;
}

export interface StudioBackConfig {
  finder?: string;
  set?: string;
  subtitle?: string;
}

export interface CardStudioRenderPayload {
  word: string;
  upper: boolean[];
  scene: SceneId;
  /** `null` renders a plain house card with no rarity ribbon (front) and Common plate (back). */
  tier: Tier | null;
  gild: number;
  mood: CardStudioMood;
  number: number | null;
  collab: StudioCollabConfig | null;
  /** Wrap the card in its Collector's case slab. */
  cased: boolean;
  /** Optional `YYYY-MM-DD` date printed under "Authenticated" on the case sticker (null omits date). */
  caseDate: string | null;
  /** Whether to bake plastic gloss onto a cased `front` PNG (false when used as a WebGL video texture). */
  gloss?: boolean;
  /** Keep square 90° corners on bare `front` PNGs (true only for WebGL video textures, where the shader clips `LOOP_CORNER`). */
  squareCorners?: boolean;
  format: CardStudioFormat;
  ground: CardStudioGround;
  watermark: boolean;
  back: StudioBackConfig;
}

/**
 * Faces Randomize never picks: the ones nobody can get yet (tests/faces-not-out-yet.test.ts holds
 * this list equal to its NOT_OUT_YET). The pickers still offer them, for an operator who means it.
 */
export const STUDIO_RANDOM_SKIP: readonly SceneId[] = ["gondola", "harborsunset", "newyear2027"];

export const STUDIO_QUICK_WORDS: readonly { word: string; note: string }[] = [
  { word: "HEYOO", note: "House greeting" },
  { word: "CRANE", note: "Dictionary" },
  { word: "JAZZY", note: "Mythic" },
  { word: "BASED", note: "Dictionary" },
  { word: "HELLO", note: "Dictionary" },
  { word: "GM", note: "Promo" },
  { word: "WAGMI", note: "Promo" },
  { word: "LEXIGOTCHI", note: "10 letters" },
];

/** Keep only A–Z characters, uppercased, capped at CARD_STUDIO_MAX_LEN. */
export function sanitizeStudioWord(raw: string): string {
  return raw
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase()
    .slice(0, CARD_STUDIO_MAX_LEN);
}

/** Resize per-letter casing array when the word length changes. */
export function syncUpper(prev: readonly boolean[], length: number, defaultUpper = true): boolean[] {
  return Array.from({ length }, (_, i) => (i < prev.length ? prev[i] : defaultUpper));
}

export type CasePreset = "lower" | "upper" | "title" | "alternating";

export function applyCasePreset(length: number, preset: CasePreset): boolean[] {
  return Array.from({ length }, (_, i) => {
    if (preset === "lower") return false;
    if (preset === "upper") return true;
    if (preset === "title") return i === 0;
    return i % 2 === 0;
  });
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
/** Allow base64 image data URIs only (PNG/JPEG/WebP/SVG), capped at ~512 KB, never remote URLs. */
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const MAX_STAMP_DATA_LEN = 700_000;

export function isValidHexColor(v: unknown): v is string {
  return typeof v === "string" && HEX_RE.test(v);
}

export function isValidStampDataUrl(v: unknown): v is string {
  return typeof v === "string" && v.length <= MAX_STAMP_DATA_LEN && SAFE_DATA_IMAGE_RE.test(v);
}

function cleanShortText(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const trimmed = v.trim().replace(/\s+/g, " ").slice(0, max);
  return trimmed.length > 0 ? trimmed : undefined;
}

const SCENE_SET = new Set<string>(SCENE_IDS);
const TIER_SET = new Set<string>(CARD_STUDIO_TIERS);
const FORMAT_SET = new Set<string>(CARD_STUDIO_FORMATS);
const GROUND_SET = new Set<string>(CARD_STUDIO_GROUNDS);
const MOOD_SET = new Set<string>(CARD_STUDIO_MOODS);

export function parseCardStudioRenderPayload(
  raw: unknown,
): { ok: true; value: CardStudioRenderPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Invalid request body" };
  const r = raw as Record<string, unknown>;

  if (typeof r.word !== "string") return { ok: false, error: "Word is required" };
  const word = sanitizeStudioWord(r.word);
  if (word.length < CARD_STUDIO_MIN_LEN || word.length > CARD_STUDIO_MAX_LEN) {
    return { ok: false, error: `Word must be ${CARD_STUDIO_MIN_LEN}–${CARD_STUDIO_MAX_LEN} letters` };
  }

  let upper: boolean[];
  if (Array.isArray(r.upper)) {
    if (r.upper.length !== word.length || r.upper.some((v) => typeof v !== "boolean")) {
      return { ok: false, error: "Letter casing array must match word length" };
    }
    upper = r.upper;
  } else {
    upper = Array.from({ length: word.length }, () => true);
  }

  if (typeof r.scene !== "string" || !SCENE_SET.has(r.scene)) {
    return { ok: false, error: "Unknown card face" };
  }
  const scene = r.scene as SceneId;

  let tier: Tier | null = null;
  if (r.tier !== null && r.tier !== undefined && r.tier !== "") {
    if (typeof r.tier !== "string" || !TIER_SET.has(r.tier)) {
      return { ok: false, error: "Unknown rarity tier" };
    }
    tier = r.tier as Tier;
  }

  const gildRaw = r.gild === undefined ? 0 : Number(r.gild);
  if (!Number.isInteger(gildRaw) || gildRaw < 0 || gildRaw > 5) {
    return { ok: false, error: "Ascension stage must be an integer 0–5" };
  }

  const moodRaw = r.mood === undefined ? "idle" : r.mood;
  if (typeof moodRaw !== "string" || !MOOD_SET.has(moodRaw)) {
    return { ok: false, error: "Unknown mood" };
  }
  const mood = moodRaw as CardStudioMood;

  let number: number | null = null;
  if (r.number !== null && r.number !== undefined && r.number !== "") {
    const n = Number(r.number);
    if (!Number.isInteger(n) || n < 1 || n > 99_999) {
      return { ok: false, error: "Card number must be 1–99,999" };
    }
    number = n;
  }

  let collab: StudioCollabConfig | null = null;
  if (r.collab !== null && r.collab !== undefined) {
    if (typeof r.collab !== "object") return { ok: false, error: "Invalid collab settings" };
    const c = r.collab as Record<string, unknown>;
    if (!isValidHexColor(c.a) || !isValidHexColor(c.b)) {
      return { ok: false, error: "Collab colors must be #rrggbb hex values" };
    }
    let stampDataUrl: string | null = null;
    if (c.stampDataUrl !== null && c.stampDataUrl !== undefined && c.stampDataUrl !== "") {
      if (!isValidStampDataUrl(c.stampDataUrl)) {
        return { ok: false, error: "Stamp must be a base64 PNG, JPEG, WebP, or SVG image under 512 KB" };
      }
      stampDataUrl = c.stampDataUrl;
    }
    collab = {
      a: c.a.toLowerCase(),
      b: c.b.toLowerCase(),
      partner: cleanShortText(c.partner, 40),
      stampDataUrl,
    };
  }

  const cased = Boolean(r.cased);
  let caseDate: string | null = null;
  if (r.caseDate !== null && r.caseDate !== undefined && r.caseDate !== "") {
    if (typeof r.caseDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.caseDate)) {
      return { ok: false, error: "Case date must be YYYY-MM-DD" };
    }
    const parsedDate = new Date(`${r.caseDate}T12:00:00Z`);
    if (Number.isNaN(parsedDate.getTime())) {
      return { ok: false, error: "Invalid case date" };
    }
    caseDate = r.caseDate;
  }

  const formatRaw = r.format === undefined ? "x" : r.format;
  if (typeof formatRaw !== "string" || !FORMAT_SET.has(formatRaw)) {
    return { ok: false, error: "Unknown export format" };
  }
  const format = formatRaw as CardStudioFormat;

  const groundRaw = r.ground === undefined ? "light" : r.ground;
  if (typeof groundRaw !== "string" || !GROUND_SET.has(groundRaw)) {
    return { ok: false, error: "Unknown background" };
  }
  const ground = groundRaw as CardStudioGround;

  const watermark = r.watermark === undefined ? true : Boolean(r.watermark);
  const gloss = r.gloss === undefined ? true : Boolean(r.gloss);
  const squareCorners = Boolean(r.squareCorners);

  const backRaw = r.back && typeof r.back === "object" ? (r.back as Record<string, unknown>) : {};
  const back: StudioBackConfig = {
    finder: cleanShortText(backRaw.finder, 32),
    set: cleanShortText(backRaw.set, 40),
    subtitle: cleanShortText(backRaw.subtitle, 48),
  };

  return {
    ok: true,
    value: {
      word,
      upper,
      scene,
      tier,
      gild: gildRaw,
      mood,
      number,
      collab,
      cased,
      caseDate,
      gloss,
      squareCorners,
      format,
      ground,
      watermark,
      back,
    },
  };
}

/** Build a clean download filename for a studio image or video. */
export function studioFileName(
  word: string,
  scene: SceneId,
  format: Exclude<CardStudioFormat, "stage"> | "video",
  ground: CardStudioGround,
  cased = false,
): string {
  const safeWord = sanitizeStudioWord(word).toLowerCase() || "card";
  const ext = format === "video" ? "mp4" : "png";
  const caseTag = cased ? "-cased" : "";
  const suffix =
    format === "front" || format === "back"
      ? `${scene}${caseTag}-${format}`
      : format === "video"
        ? `${scene}${caseTag}-${ground === "light" ? "light" : "dark"}`
        : `${scene}${caseTag}-${format}-${ground}`;
  return `lexigotchi-${safeWord}-${suffix}.${ext}`;
}

/**
 * Apply the W3C CSS `saturate(s)` Rec. 709 color matrix (`L = 0.2126R + 0.7152G + 0.0722B`) to
 * SVG paint colors (`fill`, `stroke`, `stop-color`, `color`) without touching `url(#id)` or
 * `href="#id"` references. Used by server PNG/stage exports so desaturated moods match the live
 * CSS preview (`saturate(0.55)` / `saturate(0.12)`).
 */
export function desaturateSvgColors(svg: string, saturation: number): string {
  const s = Math.max(0, Math.min(1, saturation));
  if (s >= 1) return svg;
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const hex2 = (n: number) => clampByte(n).toString(16).padStart(2, "0");
  return svg.replace(
    /((?:fill|stroke|stop-color|color)(?:\s*=\s*"|\s*:\s*))#(?!url)([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g,
    (_, prefix: string, hex: string) => {
      const full = hex.length === 3 ? `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}` : hex;
      const r = parseInt(full.slice(0, 2), 16);
      const g = parseInt(full.slice(2, 4), 16);
      const b = parseInt(full.slice(4, 6), 16);
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const nr = lum + (r - lum) * s;
      const ng = lum + (g - lum) * s;
      const nb = lum + (b - lum) * s;
      return `${prefix}#${hex2(nr)}${hex2(ng)}${hex2(nb)}`;
    },
  );
}
