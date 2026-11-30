/**
 * Operator Dictionary planning & private launch holds (stored in `app_values` under
 * `DICTIONARY_PLAN_KEY`, migration 0026). Pure: no database, no chain, no React.
 *
 * Why a separate layer from `word_sets`?
 * `word_sets` is scoped per network (`chain_id`) and directly drives the active chain's Merkle
 * root and locked slots in the live game. Before mainnet launch, the operator still needs a
 * private workspace to:
 *  - reserve sponsor words (e.g. founding launch partners) without muddying the active testnet
 *    game or Merkle root;
 *  - plan internal themed sets and ensure zero overlap across sponsors, themed plans, and active
 *    sets;
 *  - control what the collab pitch pages show (remaining founding slots, optionally confirmed
 *    founding partner names once approved, and a flat list of sponsor-reserved words marked
 *    unavailable) WITHOUT ever committing private set words or partner commitments to this public
 *    repository.
 *
 * Privacy boundary: `pitchAvailabilityOf` is the ONE function that decides what the collab pitch
 * pages receive. `themed` buckets are ALWAYS excluded (`blockOnPitch` is forced false on every themed
 * bucket both on read and on write), and bucket names/notes never leave `/api/admin/dictionary`.
 */
import { CATEGORIES, isWord } from "@/lib/dictionary";
import type { Tier } from "@/lib/economy";
import { NO_COLLAB, tierWith } from "@/lib/rarity";
import {
  GATE_HOURS_DEFAULT,
  PER_PLAYER_DEFAULT,
  cleanWord,
  type SetStatus,
  type SetsFile,
} from "@/lib/sets/rules";

export const DICTIONARY_PLAN_KEY = "admin.dictionary.plan";
/** Total free founding partner launch sets (mirrors TERMS.foundingSets in CollabPage). */
export const FOUNDING_SETS = 2;

export const HOLD_KINDS = ["sponsor", "themed"] as const;
export type HoldKind = (typeof HOLD_KINDS)[number];

export const MAX_BUCKETS = 200;
export const BUCKET_NAME_MAX = 60;
export const BUCKET_NOTES_MAX = 500;
export const MAX_FOUNDING_PARTNERS = 10;

export interface WordHoldBucket {
  /** Stable identifier for editing/reordering. */
  id: string;
  /** Human label (sponsor name or themed-set concept). Private to /admin. */
  name: string;
  /** "sponsor" = external collab/sponsor hold; "themed" = internal themed set draft for mainnet. */
  kind: HoldKind;
  /** UPPERCASE five-letter dictionary words, sorted and deduplicated. */
  words: string[];
  /** Operator reminders (e.g. token-gate TBD, card art status). Private to /admin. */
  notes: string;
  /**
   * For `kind === "sponsor"` only: when true, these words are marked unavailable in the collab
   * pitch page's dictionary search (without naming the sponsor). Always false for `themed`.
   */
  blockOnPitch: boolean;
}

export interface PitchSlotsConfig {
  /** How many founding launch partner slots are already committed. */
  foundingTaken: number;
  /** Names of committed founding partners (e.g. shown as "alongside …" once approved). */
  foundingPartners: string[];
  /** Off by default so a partner is never named on pitch pages until they approve. */
  showFoundingPartners: boolean;
}

export interface DictionaryPlan {
  v: 1;
  pitch: PitchSlotsConfig;
  buckets: WordHoldBucket[];
}

export const EMPTY_DICTIONARY_PLAN: DictionaryPlan = {
  v: 1,
  pitch: {
    foundingTaken: 0,
    foundingPartners: [],
    showFoundingPartners: false,
  },
  buckets: [],
};

/**
 * The narrow public projection passed to collab pitch page server components.
 * NEVER carries `themed` buckets, bucket names, notes, or partner-to-word links.
 */
export interface PitchAvailability {
  foundingTaken: number;
  /** Non-empty ONLY when `showFoundingPartners` is explicitly enabled by the operator. */
  foundingPartners: string[];
  /** Flat sorted list of sponsor-held words with `blockOnPitch === true`. */
  reservedWords: string[];
}

export const EMPTY_PITCH_AVAILABILITY: PitchAvailability = {
  foundingTaken: 0,
  foundingPartners: [],
  reservedWords: [],
};

function cleanId(raw: unknown, fallbackIndex: number): string {
  if (typeof raw === "string") {
    const s = raw.trim().slice(0, 64);
    if (/^[a-zA-Z0-9_-]+$/.test(s)) return s;
  }
  return `hold-${fallbackIndex + 1}`;
}

function cleanPartnerList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().slice(0, BUCKET_NAME_MAX);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= MAX_FOUNDING_PARTNERS) break;
  }
  return out;
}

/**
 * Parse whatever is stored in `app_values` into a clean `DictionaryPlan`.
 * Defensive: drops unknown/duplicate words, clamps bounds, and forces `blockOnPitch: false` on
 * every `themed` bucket so malformed stored data can never leak internal themed sets.
 */
export function dictionaryPlanOf(raw: unknown): DictionaryPlan {
  if (!raw || typeof raw !== "object") return EMPTY_DICTIONARY_PLAN;
  const r = raw as Record<string, unknown>;
  const rawPitch = (r.pitch && typeof r.pitch === "object" ? r.pitch : {}) as Record<string, unknown>;
  const takenRaw = typeof rawPitch.foundingTaken === "number" && Number.isInteger(rawPitch.foundingTaken) ? rawPitch.foundingTaken : 0;
  const foundingTaken = Math.max(0, Math.min(MAX_FOUNDING_PARTNERS, takenRaw));
  const foundingPartners = cleanPartnerList(rawPitch.foundingPartners);
  const showFoundingPartners = rawPitch.showFoundingPartners === true;

  const rawBuckets = Array.isArray(r.buckets) ? r.buckets : [];
  const usedWords = new Set<string>();
  const usedIds = new Set<string>();
  const buckets: WordHoldBucket[] = [];

  for (let i = 0; i < rawBuckets.length && buckets.length < MAX_BUCKETS; i++) {
    const item = rawBuckets[i];
    if (!item || typeof item !== "object") continue;
    const b = item as Record<string, unknown>;
    const name = typeof b.name === "string" ? b.name.trim().slice(0, BUCKET_NAME_MAX) : "";
    if (!name) continue;
    const kind: HoldKind = b.kind === "sponsor" ? "sponsor" : "themed";
    let id = cleanId(b.id, i);
    while (usedIds.has(id)) id = `${id}-${buckets.length + 1}`;
    usedIds.add(id);

    const rawWords = Array.isArray(b.words) ? b.words : [];
    const words: string[] = [];
    for (const w of rawWords) {
      const c = cleanWord(w);
      if (!c || !isWord(c) || usedWords.has(c)) continue;
      usedWords.add(c);
      words.push(c);
    }
    words.sort();

    const notes = typeof b.notes === "string" ? b.notes.trim().slice(0, BUCKET_NOTES_MAX) : "";
    // Structural guarantee: themed plans can never be exposed on pitch pages.
    const blockOnPitch = kind === "sponsor" ? b.blockOnPitch !== false : false;

    buckets.push({ id, name, kind, words, notes, blockOnPitch });
  }

  return {
    v: 1,
    pitch: { foundingTaken, foundingPartners, showFoundingPartners },
    buckets,
  };
}

/**
 * Strict validation for admin writes: reports every problem instead of silently dropping data so
 * an operator typo or accidental cross-bucket collision is caught immediately.
 */
export function checkDictionaryPlan(raw: unknown): { ok: true; plan: DictionaryPlan } | { ok: false; errors: string[] } {
  if (!raw || typeof raw !== "object") return { ok: false, errors: ["plan must be an object"] };
  const r = raw as Record<string, unknown>;
  const errors: string[] = [];

  const rawPitch = (r.pitch && typeof r.pitch === "object" ? r.pitch : {}) as Record<string, unknown>;
  const taken = rawPitch.foundingTaken;
  if (typeof taken !== "number" || !Number.isInteger(taken) || taken < 0 || taken > MAX_FOUNDING_PARTNERS) {
    errors.push(`foundingTaken must be a whole number from 0 to ${MAX_FOUNDING_PARTNERS}`);
  }
  const foundingPartners = cleanPartnerList(rawPitch.foundingPartners);
  const showFoundingPartners = rawPitch.showFoundingPartners === true;

  if (!Array.isArray(r.buckets)) {
    return { ok: false, errors: [...errors, "buckets must be a list"] };
  }
  if (r.buckets.length > MAX_BUCKETS) {
    errors.push(`at most ${MAX_BUCKETS} hold buckets are allowed`);
  }

  const usedWords = new Map<string, string>();
  const usedIds = new Set<string>();
  const buckets: WordHoldBucket[] = [];

  for (let i = 0; i < Math.min(r.buckets.length, MAX_BUCKETS); i++) {
    const item = r.buckets[i];
    const at = `bucket ${i + 1}`;
    if (!item || typeof item !== "object") {
      errors.push(`${at}: must be an object`);
      continue;
    }
    const b = item as Record<string, unknown>;
    const name = typeof b.name === "string" ? b.name.trim() : "";
    if (!name) errors.push(`${at}: needs a name`);
    else if (name.length > BUCKET_NAME_MAX) errors.push(`${at}: name is at most ${BUCKET_NAME_MAX} characters`);
    const label = name ? `“${name}”` : at;

    if (b.kind !== "sponsor" && b.kind !== "themed") {
      errors.push(`${label}: kind must be sponsor or themed`);
      continue;
    }
    const kind: HoldKind = b.kind;

    const id = cleanId(b.id, i);
    if (usedIds.has(id)) errors.push(`${label}: duplicate bucket id`);
    usedIds.add(id);

    const notes = typeof b.notes === "string" ? b.notes.trim() : "";
    if (notes.length > BUCKET_NOTES_MAX) errors.push(`${label}: notes are at most ${BUCKET_NOTES_MAX} characters`);

    if (!Array.isArray(b.words)) {
      errors.push(`${label}: words must be a list`);
      continue;
    }

    const malformed: string[] = [];
    const unknown: string[] = [];
    const bucketSeen = new Set<string>();
    const words: string[] = [];
    for (const w of b.words) {
      const c = cleanWord(w);
      if (!c) {
        malformed.push(String(w).slice(0, 24));
        continue;
      }
      if (bucketSeen.has(c)) continue;
      bucketSeen.add(c);
      if (!isWord(c)) {
        unknown.push(c);
        continue;
      }
      const existing = usedWords.get(c);
      if (existing) {
        errors.push(`${label}: ${c} is already held in ${existing}`);
        continue;
      }
      usedWords.set(c, label);
      words.push(c);
    }
    if (malformed.length) errors.push(`${label}: not five letters: ${malformed.join(", ")}`);
    if (unknown.length) errors.push(`${label}: not in the dictionary: ${unknown.join(", ")}`);
    words.sort();

    buckets.push({
      id,
      name,
      kind,
      words,
      notes,
      blockOnPitch: kind === "sponsor" ? b.blockOnPitch !== false : false,
    });
  }

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    plan: {
      v: 1,
      pitch: {
        foundingTaken: taken as number,
        foundingPartners,
        showFoundingPartners,
      },
      buckets,
    },
  };
}

/**
 * THE ONE boundary deciding what the collab pitch pages receive from the operator's dictionary plan.
 * - Excludes all `themed` buckets unconditionally.
 * - Excludes bucket names, notes, and partner-to-word associations.
 * - Excludes `foundingPartners` unless `showFoundingPartners` is true.
 */
export function pitchAvailabilityOf(plan: DictionaryPlan): PitchAvailability {
  const reserved = new Set<string>();
  for (const b of plan.buckets) {
    if (b.kind !== "sponsor" || !b.blockOnPitch) continue;
    for (const w of b.words) reserved.add(w);
  }
  return {
    foundingTaken: plan.pitch.foundingTaken,
    foundingPartners: plan.pitch.showFoundingPartners ? [...plan.pitch.foundingPartners] : [],
    reservedWords: [...reserved].sort(),
  };
}

/** Map each dictionary word to its provenance label. Built lazily once. */
export type WordCategory = "Core" | "Places" | "Names" | "Forms" | "Slang" | "Round 36";

let _catMap: ReadonlyMap<string, WordCategory> | null = null;

export function wordCategoryMap(): ReadonlyMap<string, WordCategory> {
  if (_catMap) return _catMap;
  const m = new Map<string, WordCategory>();
  const entries: readonly [readonly string[], WordCategory][] = [
    [CATEGORIES.CORE_COMMON, "Core"],
    [CATEGORIES.BIG_PLACES, "Places"],
    [CATEGORIES.COMMON_NAMES, "Names"],
    [CATEGORIES.MORPHOLOGICAL, "Forms"],
    [CATEGORIES.SLANG_ALLOWLIST, "Slang"],
    [CATEGORIES.ROUND_36_ADDITIONS, "Round 36"],
  ];
  for (const [list, label] of entries) {
    for (const w of list) {
      if (!m.has(w)) m.set(w, label);
    }
  }
  _catMap = m;
  return m;
}

export interface ActiveSetRef {
  id: number;
  name: string;
  status: SetStatus;
  type: "standard" | "collab";
  partnerName: string | null;
  words: string[];
}

export interface CandidateConflict {
  kind: "sponsor_hold" | "themed_hold" | "active_set" | "claimed";
  label: string;
}

export type CandidateResult =
  | { raw: string; state: "malformed" }
  | { raw: string; word: string; state: "unknown" }
  | {
      raw: string;
      word: string;
      state: "blocked" | "warning" | "available";
      tier: Tier;
      category: WordCategory | null;
      conflicts: CandidateConflict[];
    };

/**
 * Evaluate a pasted list of candidate words (e.g. a sponsor's requested five words) against
 * sponsor holds, themed plans, active sets on this chain, and onchain claims.
 */
export function checkCandidateWords(
  rawInput: string | readonly string[],
  ctx: {
    plan: DictionaryPlan;
    activeSets: readonly ActiveSetRef[];
    claimed: ReadonlySet<string> | null;
  },
): CandidateResult[] {
  const parts = Array.isArray(rawInput)
    ? rawInput
    : typeof rawInput === "string"
      ? rawInput.split(/[\s,;]+/).filter(Boolean)
      : [];

  const holdByWord = new Map<string, WordHoldBucket>();
  for (const b of ctx.plan.buckets) {
    for (const w of b.words) holdByWord.set(w, b);
  }
  const activeByWord = new Map<string, ActiveSetRef>();
  for (const s of ctx.activeSets) {
    for (const w of s.words) activeByWord.set(w, s);
  }
  const cats = wordCategoryMap();

  const seen = new Set<string>();
  const out: CandidateResult[] = [];
  for (const part of parts) {
    const raw = String(part).trim();
    if (!raw) continue;
    const w = cleanWord(raw);
    if (!w) {
      out.push({ raw: raw.slice(0, 24), state: "malformed" });
      continue;
    }
    if (seen.has(w)) continue;
    seen.add(w);
    if (!isWord(w)) {
      out.push({ raw, word: w, state: "unknown" });
      continue;
    }
    const conflicts: CandidateConflict[] = [];
    const hold = holdByWord.get(w);
    if (hold) {
      conflicts.push({
        kind: hold.kind === "sponsor" ? "sponsor_hold" : "themed_hold",
        label: hold.kind === "sponsor" ? `Sponsor hold: ${hold.name}` : `Themed plan: ${hold.name}`,
      });
    }
    const active = activeByWord.get(w);
    if (active) {
      conflicts.push({
        kind: "active_set",
        label: `Active ${active.status} set: ${active.name}`,
      });
    }
    if (ctx.claimed?.has(w)) {
      conflicts.push({
        kind: "claimed",
        label: "Claimed on this network",
      });
    }
    const blocked = conflicts.some((c) => c.kind === "sponsor_hold" || c.kind === "active_set");
    const warning = !blocked && conflicts.length > 0;
    out.push({
      raw,
      word: w,
      state: blocked ? "blocked" : warning ? "warning" : "available",
      tier: tierWith(w, NO_COLLAB),
      category: cats.get(w) ?? null,
      conflicts,
    });
  }
  return out;
}

/**
 * Convert hold buckets into the `SetsFile` JSON shape accepted by `/admin → Sets → Import`, ready
 * to paste on mainnet launch without re-typing.
 */
export function exportPlanAsSetsFile(buckets: readonly WordHoldBucket[]): SetsFile {
  return {
    v: 1,
    sets: buckets
      .filter((b) => b.words.length > 0)
      .map((b, i) => ({
        name: b.kind === "sponsor" ? (/\bset$/i.test(b.name) ? b.name : `The ${b.name} Set`) : b.name,
        revealAt: null,
        releaseAt: null,
        gateHours: GATE_HOURS_DEFAULT,
        perPlayerLimit: PER_PLAYER_DEFAULT,
        sort: i,
        words: [...b.words].sort(),
        headliners: [],
        ...(b.kind === "sponsor"
          ? {
              type: "collab" as const,
              partnerName: b.name,
              partnerUrl: null,
              colorA: null,
              colorB: null,
            }
          : {}),
      })),
  };
}
