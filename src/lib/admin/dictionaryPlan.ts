/**
 * Operator Dictionary planning & private launch holds (stored in `app_values` under
 * `DICTIONARY_PLAN_KEY`, migration 0026). Pure: no database, no chain, no React. The console's
 * tab loads this file, so it holds no word list (decisions.md #111): reading and checking a stored
 * plan, which needs the dictionary, is the server's (`dictionaryPlanCheck.ts`).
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
export const FOUNDING_SETS = 3;

/** Format confirmed founding partner names for prose ("A", "A and B", "A, B, and C"), or null when empty. */
export function joinPartnerNames(names: readonly string[]): string | null {
  if (names.length === 0) return null;
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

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
}

export const EMPTY_PITCH_AVAILABILITY: PitchAvailability = {
  foundingTaken: 0,
  foundingPartners: [],
};

/**
 * THE ONE boundary deciding what the collab pitch pages receive from the operator's dictionary plan.
 * - Excludes all `themed` buckets unconditionally.
 * - Excludes bucket names, notes, and partner-to-word associations.
 * - Excludes `foundingPartners` unless `showFoundingPartners` is true.
 */
export function pitchAvailabilityOf(plan: DictionaryPlan): PitchAvailability {
  // No held word, ever (decisions.md #97): a pitch page is public, and its props reach the browser,
  // so a list of sponsor-held words here named them to every visitor. `blockOnPitch` stays in the
  // plan as the operator's note; nothing public reads it.
  return {
    foundingTaken: plan.pitch.foundingTaken,
    foundingPartners: plan.pitch.showFoundingPartners ? [...plan.pitch.foundingPartners] : [],
  };
}

/** A dictionary word's provenance label (lib/admin/dictionaryPlanCheck `wordCategoryMap`). */
export type WordCategory = "Core" | "Places" | "Names" | "Forms" | "Slang" | "Round 36" | "Round 41" | "Round 42";

export interface ActiveSetRef {
  id: number;
  name: string;
  status: SetStatus;
  type: "standard" | "collab" | "reserve";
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
    /** Is it a dictionary word? The console's word list (GET /api/admin/words): the browser has no other (decisions.md #111). */
    isWord: (word: string) => boolean;
    /** Each word's provenance label, from the same route. */
    categories: ReadonlyMap<string, WordCategory>;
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
  const cats = ctx.categories;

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
    if (!ctx.isWord(w)) {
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
