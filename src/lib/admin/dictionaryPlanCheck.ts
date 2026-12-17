/**
 * The dictionary plan's checks that need the whole dictionary (decisions.md #93, #111): reading a
 * stored plan (`dictionaryPlanOf`), checking one sent to be saved (`checkDictionaryPlan`), and each
 * word's provenance label (`wordCategoryMap`). SERVER ONLY: the console's tabs load
 * `dictionaryPlan.ts`, and the browser carries no word list. Pure: no database, no chain, no React.
 */
import { CATEGORIES, isWord } from "@/lib/dictionary";
import { cleanWord } from "@/lib/sets/rules";
import {
  BUCKET_NAME_MAX,
  BUCKET_NOTES_MAX,
  EMPTY_DICTIONARY_PLAN,
  FOUNDING_SETS,
  HOLD_KINDS,
  MAX_BUCKETS,
  MAX_FOUNDING_PARTNERS,
  type DictionaryPlan,
  type HoldKind,
  type WordCategory,
  type WordHoldBucket,
} from "./dictionaryPlan";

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
  const foundingTaken = Math.max(0, Math.min(FOUNDING_SETS, takenRaw));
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
  if (typeof taken !== "number" || !Number.isInteger(taken) || taken < 0 || taken > FOUNDING_SETS) {
    errors.push(`foundingTaken must be a whole number from 0 to ${FOUNDING_SETS}`);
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

/** Map each dictionary word to its provenance label. Built lazily once. */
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
    [CATEGORIES.ROUND_41_ADDITIONS, "Round 41"],
    [CATEGORIES.ROUND_42_ADDITIONS, "Round 42"],
  ];
  for (const [list, label] of entries) {
    for (const w of list) {
      if (!m.has(w)) m.set(w, label);
    }
  }
  _catMap = m;
  return m;
}

