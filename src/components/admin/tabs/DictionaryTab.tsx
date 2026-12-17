"use client";
/**
 * Dictionary — full-dictionary catalog + private launch holds (sponsors & themed-set plans) +
 * sponsor candidate checker + live collab pitch slot controls.
 *
 * Stored privately in Postgres (`app_values`, migration 0026) so nothing about sponsor deals or
 * planned themed sets is ever committed to the public repository, and nothing touches the active
 * testnet's `word_sets` or Merkle root before mainnet launch.
 *
 * Gated on the server (`/api/admin/dictionary`, `no-store`). Never imports any server module value,
 * and never the word list: the words come from the gated `/api/admin/words` (`useAdminWords`;
 * decisions.md #111), because the console's chunks are public files.
 */
import { useMemo, useState } from "react";
import type { AdminDictionaryPayload } from "@/app/api/admin/dictionary/route";
import { DICTIONARY_SIZE } from "@/lib/dictionaryStats";
import { TIERS, type Tier } from "@/lib/economy";
import { NO_COLLAB, tierWith } from "@/lib/rarity";
import { COLLAB_WORDS, cleanWord } from "@/lib/sets/rules";
import {
  FOUNDING_SETS,
  joinPartnerNames,
  checkCandidateWords,
  exportPlanAsSetsFile,
  type ActiveSetRef,
  type DictionaryPlan,
  type HoldKind,
  type WordCategory,
  type WordHoldBucket,
} from "@/lib/admin/dictionaryPlan";
import { useAdminApi } from "../useAdminApi";
import { useAdminWords } from "../useAdminWords";
import { GatedState } from "../GatedState";
import {
  AdminCard,
  Banner,
  ConfirmButton,
  CopyButton,
  ErrorState,
  Field,
  MetricCard,
  RefreshButton,
  Spinner,
  StatusBadge,
  TextField,
  Toggle,
  type Tone,
} from "../ui";
import { BookOpen, Info, Lock, MagnifyingGlass, Plus, Sparkle, Stack, Warning } from "../icons";
import { when } from "../time";

const ROUTE = "/api/admin/dictionary";

const BTN =
  "inline-flex items-center gap-1.5 rounded-xl border-[3px] border-ink bg-paper px-3 py-1.5 text-xs font-extrabold shadow-[2px_2px_0_#1b1714] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-40";
const SELECT =
  "w-full rounded-xl border-[3px] border-ink bg-paper px-2.5 py-1.5 text-sm font-bold outline-none disabled:opacity-50";

const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "available", label: "Available" },
  { id: "sponsor", label: "Sponsor holds" },
  { id: "themed", label: "Themed plans" },
  { id: "active_set", label: "Active sets" },
  { id: "claimed", label: "Claimed" },
] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number]["id"];

const CATEGORIES_LIST: readonly WordCategory[] = ["Core", "Places", "Names", "Forms", "Slang", "Round 36", "Round 41", "Round 42"];
const TIER_NAMES: readonly Tier[] = TIERS.map((t) => t.name);

const PAGE_STEP = 120;

function makeBucketId(name: string, existing: readonly WordHoldBucket[]): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "hold";
  const taken = new Set(existing.map((b) => b.id));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

function parseWordTokens(text: string): string[] {
  return text
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Preview of the collab pitch pages' free-launch-sets line (under the hero's buttons, CollabPage)
 * with the current slot settings. Its words follow that line's; the price after it is left out.
 */
function pitchPreviewText(taken: number, partners: readonly string[], showNames: boolean): string {
  const total = FOUNDING_SETS;
  const remaining = Math.max(0, total - taken);
  const named = showNames ? joinPartnerNames(partners) : null;
  // spelled where the page spells it (its first and last lines), digits where it uses digits
  const spelled = ["no", "one", "two", "three", "four", "five"][total] ?? String(total);
  if (taken <= 0) return `First ${spelled} launch sets are $0`;
  if (remaining > 0) return `${remaining} of ${total} free launch sets ${remaining === 1 ? "remains" : "remain"}${named ? `, alongside ${named}` : ""}`;
  return `All ${spelled} free launch sets are filled${named ? ` (${named})` : ""}`;
}

function BucketCard({
  bucket,
  otherBuckets,
  allHeldWords,
  activeSetByWord,
  claimedSet,
  saving,
  onChange,
  onDelete,
  onMoveWords,
  isWord,
}: {
  bucket: WordHoldBucket;
  otherBuckets: readonly WordHoldBucket[];
  allHeldWords: ReadonlyMap<string, WordHoldBucket>;
  activeSetByWord: ReadonlyMap<string, ActiveSetRef>;
  claimedSet: ReadonlySet<string> | null;
  saving: boolean;
  onChange: (next: WordHoldBucket) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  onMoveWords: (words: string[], targetId: string) => Promise<boolean>;
  /** Is it a dictionary word? From the console's word list (`useAdminWords`). */
  isWord: (word: string) => boolean;
}) {
  const [metaDraft, setMetaDraft] = useState<{ name: string; notes: string; blockOnPitch: boolean } | null>(null);
  const [addInput, setAddInput] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [moveTo, setMoveTo] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const name = metaDraft ? metaDraft.name : bucket.name;
  const notes = metaDraft ? metaDraft.notes : bucket.notes;
  const blockOnPitch = metaDraft ? metaDraft.blockOnPitch : bucket.blockOnPitch;

  const dirty =
    name.trim() !== bucket.name ||
    notes.trim() !== bucket.notes ||
    (bucket.kind === "sponsor" && blockOnPitch !== bucket.blockOnPitch);

  const setMeta = (patch: Partial<{ name: string; notes: string; blockOnPitch: boolean }>) =>
    setMetaDraft({ name, notes, blockOnPitch, ...patch });

  const saveMeta = async () => {
    setFeedback(null);
    const trimmed = name.trim();
    if (!trimmed) return void setFeedback("Bucket needs a name.");
    const ok = await onChange({
      ...bucket,
      name: trimmed,
      notes: notes.trim(),
      blockOnPitch: bucket.kind === "sponsor" ? blockOnPitch : false,
    });
    if (ok) {
      setMetaDraft(null);
      setFeedback("Saved.");
    }
  };

  const addWords = async () => {
    setFeedback(null);
    const tokens = parseWordTokens(addInput);
    const added: string[] = [];
    const malformed: string[] = [];
    const unknown: string[] = [];
    const takenElsewhere: string[] = [];
    const alreadyHere = new Set(bucket.words);

    for (const raw of tokens) {
      const w = cleanWord(raw);
      if (!w) {
        malformed.push(raw.slice(0, 16));
        continue;
      }
      if (!isWord(w)) {
        unknown.push(w);
        continue;
      }
      if (alreadyHere.has(w)) continue;
      const other = allHeldWords.get(w);
      if (other && other.id !== bucket.id) {
        takenElsewhere.push(`${w} (${other.name})`);
        continue;
      }
      alreadyHere.add(w);
      added.push(w);
    }

    const parts: string[] = [];
    if (added.length > 0) {
      const ok = await onChange({ ...bucket, words: [...bucket.words, ...added].sort() });
      if (!ok) return;
      setAddInput("");
      parts.push(`added ${added.length}`);
    }
    if (takenElsewhere.length) parts.push(`already held: ${takenElsewhere.join(", ")}`);
    if (unknown.length) parts.push(`not in dictionary: ${unknown.join(" ")}`);
    if (malformed.length) parts.push(`not 5 letters: ${malformed.join(" ")}`);
    if (parts.length === 0) parts.push("nothing new to add");
    setFeedback(parts.join(" · "));
  };

  const removePicked = async () => {
    if (picked.length === 0) return;
    const drop = new Set(picked);
    const ok = await onChange({ ...bucket, words: bucket.words.filter((w) => !drop.has(w)) });
    if (ok) {
      setPicked([]);
      setFeedback(`Removed ${drop.size}.`);
    }
  };

  const movePicked = async () => {
    if (picked.length === 0 || !moveTo) return;
    const ok = await onMoveWords(picked, moveTo);
    if (ok) {
      setPicked([]);
      setMoveTo("");
      setFeedback("Moved.");
    }
  };

  const toggleWord = (w: string) =>
    setPicked((cur) => (cur.includes(w) ? cur.filter((x) => x !== w) : [...cur, w]));

  const sponsorSizeNote =
    bucket.kind === "sponsor" && bucket.words.length !== COLLAB_WORDS
      ? `Collab sets use ${COLLAB_WORDS} words (${bucket.words.length} now)`
      : null;

  return (
    <AdminCard
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span>{bucket.name}</span>
          <StatusBadge tone={bucket.kind === "sponsor" ? "warning" : "accent"}>
            {bucket.kind === "sponsor" ? "Sponsor hold" : "Themed · private"}
          </StatusBadge>
          <span className="text-xs font-normal text-ink/50">
            {bucket.words.length} {bucket.words.length === 1 ? "word" : "words"}
          </span>
        </span>
      }
      action={
        <CopyButton text={bucket.words.join(" ")} small label="Copy words" />
      }
    >
      {sponsorSizeNote && (
        <div className="mb-3">
          <Banner tone="warning" icon={<Info weight="bold" size={14} />}>
            {sponsorSizeNote}
          </Banner>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" hint="private to /admin">
          <TextField value={name} onChange={(e) => setMeta({ name: e.target.value })} disabled={saving} />
        </Field>
        <Field label="Notes / launch reminders" hint="private to /admin">
          <TextField
            value={notes}
            onChange={(e) => setMeta({ notes: e.target.value })}
            placeholder="e.g. token holder gate + finalize card art before mainnet"
            disabled={saving}
          />
        </Field>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-ink/55">
          {bucket.kind === "sponsor"
            ? "Sponsor holds stay private to /admin: pitch pages never list a held word (decisions.md #97). Hold them in the game through Sets, as a reserve."
            : "Themed plans stay private to /admin and never appear on pitch pages or in the game."}
        </span>
        {dirty && (
          <button type="button" className={BTN} onClick={saveMeta} disabled={saving}>
            Save details
          </button>
        )}
      </div>

      {/* Words in bucket */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {bucket.words.map((w) => {
          const isPicked = picked.includes(w);
          const activeSet = activeSetByWord.get(w);
          const isClaimed = claimedSet?.has(w) ?? false;
          const tier = tierWith(w, NO_COLLAB);
          const titleParts: string[] = [tier];
          if (activeSet) titleParts.push(`in active ${activeSet.status} set: ${activeSet.name}`);
          if (isClaimed) titleParts.push("claimed on active network");
          return (
            <button
              key={w}
              type="button"
              onClick={() => toggleWord(w)}
              title={titleParts.join(" · ")}
              className={`rounded-lg border-2 px-2 py-0.5 font-mono text-xs transition-colors ${
                isPicked
                  ? "border-ink bg-ink text-paper"
                  : activeSet
                    ? "border-candy bg-candy/10 text-candy"
                    : "border-ink/25 bg-paper text-ink"
              }`}
            >
              {w}
              <span className="ml-1 text-[10px] opacity-60">{tier[0]}</span>
              {activeSet ? " !" : ""}
            </button>
          );
        })}
        {bucket.words.length === 0 && <span className="text-xs text-ink/50">No words in this bucket yet.</span>}
      </div>

      {picked.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold">{picked.length} selected:</span>
          <button type="button" className={BTN} onClick={removePicked} disabled={saving}>
            Remove
          </button>
          {otherBuckets.length > 0 && (
            <>
              <select
                value={moveTo}
                onChange={(e) => setMoveTo(e.target.value)}
                className="rounded-xl border-[3px] border-ink bg-paper px-2 py-1 text-xs font-bold"
              >
                <option value="">Move to…</option>
                {otherBuckets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.kind})
                  </option>
                ))}
              </select>
              <button type="button" className={BTN} disabled={!moveTo || saving} onClick={movePicked}>
                Move
              </button>
            </>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="min-w-[220px] flex-1">
          <Field label="Add words" hint="spaces, commas, or lines">
            <TextField
              value={addInput}
              onChange={(e) => setAddInput(e.target.value)}
              placeholder="CRANE PLUMB …"
              disabled={saving}
              onKeyDown={(e) => {
                if (e.key === "Enter" && addInput.trim()) {
                  e.preventDefault();
                  void addWords();
                }
              }}
            />
          </Field>
        </div>
        <button type="button" className={BTN} disabled={!addInput.trim() || saving} onClick={addWords}>
          <Plus weight="bold" size={13} /> Add
        </button>
        <ConfirmButton phrase="delete" onConfirm={() => void onDelete()} disabled={saving}>
          Delete
        </ConfirmButton>
      </div>

      {feedback && <p className="mt-2 text-xs font-bold text-ink/70">{feedback}</p>}
    </AdminCard>
  );
}

export function DictionaryTab() {
  const api = useAdminApi<AdminDictionaryPayload>(ROUTE);
  // The dictionary itself, from the gated route: the tab shows nothing until it is in.
  const dict = useAdminWords();
  const dictWords = dict.words;
  // Keep the latest payload returned by POST so consecutive saves (e.g. rapid "+ Hold" clicks)
  // always see the updated `rev` and `plan` immediately instead of racing an unawaited GET reload.
  // Dropped automatically if `api.data` clears (e.g. sign-out) or catches up to a newer `rev`.
  const [freshData, setFreshData] = useState<AdminDictionaryPayload | null>(null);
  const data = api.data && freshData && freshData.rev >= api.data.rev ? freshData : api.data;
  const reload = () => {
    setFreshData(null);
    api.reload();
  };

  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  // Pitch slot settings local form state (synced on explicit save or reset)
  const [pitchDraft, setPitchDraft] = useState<{
    taken: string;
    partners: string;
    showNames: boolean;
    dirty: boolean;
  } | null>(null);
  const [pitchNote, setPitchNote] = useState<string | null>(null);

  // New bucket form
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<HoldKind>("sponsor");
  const [newNotes, setNewNotes] = useState("");
  const [newWords, setNewWords] = useState("");
  const [newErr, setNewErr] = useState<string | null>(null);

  // Candidate word-list checker
  const [checkerInput, setCheckerInput] = useState("");
  const [checkerTargetBucket, setCheckerTargetBucket] = useState("");
  const [checkerNote, setCheckerNote] = useState<string | null>(null);

  // Full dictionary browser filters
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [tierFilter, setTierFilter] = useState<Tier | "all">("all");
  const [catFilter, setCatFilter] = useState<WordCategory | "all">("all");
  const [quickAssignBucket, setQuickAssignBucket] = useState("");
  const [shown, setShown] = useState(PAGE_STEP);

  const plan = data?.plan;

  const effectivePitch = useMemo(() => {
    if (pitchDraft) return pitchDraft;
    if (!plan) return { taken: "0", partners: "", showNames: false, dirty: false };
    return {
      taken: String(plan.pitch.foundingTaken),
      partners: plan.pitch.foundingPartners.join(", "),
      showNames: plan.pitch.showFoundingPartners,
      dirty: false,
    };
  }, [pitchDraft, plan]);

  const holdByWord = useMemo(() => {
    const m = new Map<string, WordHoldBucket>();
    if (!plan) return m;
    for (const b of plan.buckets) {
      for (const w of b.words) m.set(w, b);
    }
    return m;
  }, [plan]);

  const activeSetByWord = useMemo(() => {
    const m = new Map<string, ActiveSetRef>();
    if (!data?.activeSets) return m;
    for (const s of data.activeSets) {
      for (const w of s.words) m.set(w, s);
    }
    return m;
  }, [data?.activeSets]);

  const claimedSet = useMemo(() => {
    if (!data?.claimedWords) return null;
    return new Set(data.claimedWords);
  }, [data?.claimedWords]);

  const categories = useMemo(() => dictWords?.categories ?? new Map<string, WordCategory>(), [dictWords]);

  const summary = useMemo(() => {
    let sponsorWords = 0;
    let sponsorBlocked = 0;
    let sponsorBuckets = 0;
    let themedWords = 0;
    let themedBuckets = 0;
    if (plan) {
      for (const b of plan.buckets) {
        if (b.kind === "sponsor") {
          sponsorBuckets++;
          sponsorWords += b.words.length;
          if (b.blockOnPitch) sponsorBlocked += b.words.length;
        } else {
          themedBuckets++;
          themedWords += b.words.length;
        }
      }
    }
    const activeSetWords = activeSetByWord.size;
    let available = 0;
    for (const w of dictWords?.words ?? []) {
      if (!holdByWord.has(w) && !activeSetByWord.has(w)) available++;
    }
    return {
      sponsorWords,
      sponsorBlocked,
      sponsorBuckets,
      themedWords,
      themedBuckets,
      activeSetWords,
      available,
      claimed: claimedSet ? claimedSet.size : null,
    };
  }, [plan, holdByWord, activeSetByWord, claimedSet, dictWords]);

  const savePlan = async (next: DictionaryPlan): Promise<boolean> => {
    if (!data || saving) return false;
    setSaving(true);
    setSaveErr(null);
    const res = await api.send<AdminDictionaryPayload>(ROUTE, { plan: next, rev: data.rev });
    setSaving(false);
    if (!res.ok) {
      setSaveErr(res.errors?.join(" · ") ?? res.detail ?? res.error);
      return false;
    }
    setFreshData(res);
    return true;
  };

  const savePitchConfig = async () => {
    if (!plan) return;
    setPitchNote(null);
    const takenNum = Number(effectivePitch.taken);
    if (!Number.isInteger(takenNum) || takenNum < 0 || takenNum > FOUNDING_SETS) {
      return void setPitchNote(`Founding slots taken must be a whole number from 0 to ${FOUNDING_SETS}.`);
    }
    const partners = effectivePitch.partners
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const ok = await savePlan({
      ...plan,
      pitch: {
        foundingTaken: takenNum,
        foundingPartners: partners,
        showFoundingPartners: effectivePitch.showNames,
      },
    });
    if (ok) {
      setPitchDraft(null);
      setPitchNote("Saved. Pitch pages now reflect this setting.");
    }
  };

  const createBucket = async () => {
    if (!plan || !dictWords) return;
    setNewErr(null);
    const name = newName.trim();
    if (!name) return void setNewErr("Give the bucket a name.");
    const tokens = parseWordTokens(newWords);
    const words: string[] = [];
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const raw of tokens) {
      const w = cleanWord(raw);
      if (!w) {
        problems.push(`${raw} is not 5 letters`);
        continue;
      }
      if (!dictWords.isWord(w)) {
        problems.push(`${w} is not in the dictionary`);
        continue;
      }
      if (seen.has(w)) continue;
      const existing = holdByWord.get(w);
      if (existing) {
        problems.push(`${w} is already held in “${existing.name}”`);
        continue;
      }
      seen.add(w);
      words.push(w);
    }
    if (problems.length > 0) return void setNewErr(problems.join(" · "));
    words.sort();

    const bucket: WordHoldBucket = {
      id: makeBucketId(name, plan.buckets),
      name,
      kind: newKind,
      words,
      notes: newNotes.trim(),
      blockOnPitch: newKind === "sponsor",
    };
    const ok = await savePlan({ ...plan, buckets: [...plan.buckets, bucket] });
    if (ok) {
      setNewName("");
      setNewNotes("");
      setNewWords("");
    }
  };

  const updateBucket = async (nextBucket: WordHoldBucket): Promise<boolean> => {
    if (!plan) return false;
    return savePlan({
      ...plan,
      buckets: plan.buckets.map((b) => (b.id === nextBucket.id ? nextBucket : b)),
    });
  };

  const deleteBucket = async (id: string): Promise<boolean> => {
    if (!plan) return false;
    return savePlan({
      ...plan,
      buckets: plan.buckets.filter((b) => b.id !== id),
    });
  };

  const moveWordsBetweenBuckets = async (words: string[], fromId: string, toId: string): Promise<boolean> => {
    if (!plan || fromId === toId) return false;
    const moving = new Set(words);
    return savePlan({
      ...plan,
      buckets: plan.buckets.map((b) => {
        if (b.id === fromId) return { ...b, words: b.words.filter((w) => !moving.has(w)) };
        if (b.id === toId) return { ...b, words: [...new Set([...b.words, ...words])].sort() };
        return b;
      }),
    });
  };

  const quickAddWord = async (word: string, bucketId: string) => {
    if (!plan || !bucketId) return;
    const target = plan.buckets.find((b) => b.id === bucketId);
    if (!target || holdByWord.has(word)) return;
    await updateBucket({ ...target, words: [...target.words, word].sort() });
  };

  const checkerResults = useMemo(() => {
    if (!plan || !dictWords || !checkerInput.trim()) return [];
    return checkCandidateWords(checkerInput, {
      plan,
      activeSets: data?.activeSets ?? [],
      claimed: claimedSet,
      isWord: dictWords.isWord,
      categories: dictWords.categories,
    });
  }, [plan, checkerInput, data?.activeSets, claimedSet, dictWords]);

  const addCheckedAvailable = async () => {
    if (!plan || !checkerTargetBucket) return;
    setCheckerNote(null);
    const target = plan.buckets.find((b) => b.id === checkerTargetBucket);
    if (!target) return;
    const toAdd: string[] = [];
    for (const r of checkerResults) {
      if (r.state === "available" && !holdByWord.has(r.word)) toAdd.push(r.word);
    }
    if (toAdd.length === 0) return void setCheckerNote("No free words in the list to add.");
    const ok = await updateBucket({ ...target, words: [...target.words, ...toAdd].sort() });
    if (ok) {
      setCheckerNote(`Added ${toAdd.length} word${toAdd.length === 1 ? "" : "s"} to “${target.name}”.`);
      setCheckerInput("");
    }
  };

  const cleanQ = query.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);

  const filteredWords = useMemo(() => {
    const matches: string[] = [];
    for (const w of dictWords?.words ?? []) {
      if (cleanQ && !w.includes(cleanQ)) continue;
      const hold = holdByWord.get(w);
      const active = activeSetByWord.get(w);
      const claimed = claimedSet?.has(w) ?? false;

      if (statusFilter === "available" && (hold || active)) continue;
      if (statusFilter === "sponsor" && hold?.kind !== "sponsor") continue;
      if (statusFilter === "themed" && hold?.kind !== "themed") continue;
      if (statusFilter === "active_set" && !active) continue;
      if (statusFilter === "claimed" && !claimed) continue;

      if (tierFilter !== "all" && tierWith(w, NO_COLLAB) !== tierFilter) continue;
      if (catFilter !== "all" && categories.get(w) !== catFilter) continue;
      matches.push(w);
    }
    if (cleanQ) {
      matches.sort((a, b) => {
        const as = a.startsWith(cleanQ) ? 0 : 1;
        const bs = b.startsWith(cleanQ) ? 0 : 1;
        return as - bs || (a < b ? -1 : 1);
      });
    }
    return matches;
  }, [cleanQ, statusFilter, tierFilter, catFilter, holdByWord, activeSetByWord, claimedSet, categories, dictWords]);

  const exportSetsJson = useMemo(() => {
    if (!plan) return "";
    return JSON.stringify(exportPlanAsSetsFile(plan.buckets), null, 2);
  }, [plan]);

  const previewPartners = effectivePitch.partners
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen weight="bold" size={18} />
          <h2 className="font-display text-lg font-extrabold">Dictionary</h2>
          {data && (
            <span className="text-xs text-ink/50">
              {DICTIONARY_SIZE.toLocaleString("en-US")} words · {data.network}
              {data.saved ? ` · saved ${when(data.saved.at)}` : ""}
            </span>
          )}
        </div>
        <RefreshButton onClick={reload} loading={api.loading} />
      </div>

      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        Organize sponsor reservations and private themed-set plans ahead of mainnet without touching the active network’s{" "}
        <code>word_sets</code> or Merkle root. Everything saved here stays private in Postgres (never committed to GitHub). Only{" "}
        <strong>Sponsor holds</strong> with <em>Block on pitch pages</em> turned on are marked unavailable in collab pitch search;
        <strong> Themed plans</strong> never leave <code>/admin</code>.
      </Banner>

      {api.refusal || dict.api.refusal ? (
        <GatedState
          refusal={(api.refusal ?? dict.api.refusal)!}
          canSignIn={api.canSignIn}
          signIn={api.signIn}
          signingIn={api.signingIn}
          signInError={api.signInError}
          address={api.address}
        />
      ) : (api.loading && !data) || (dict.api.loading && !dictWords) ? (
        <Spinner />
      ) : api.error || dict.api.error || !data || !plan || !dictWords ? (
        <ErrorState
          msg={api.error ?? dict.api.error ?? "Failed to load"}
          onRetry={() => {
            reload();
            if (!dictWords) dict.api.reload();
          }}
        />
      ) : (
        <>
          {data.ready !== true && (
            <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
              {data.ready === "no_table"
                ? "The settings table isn’t in this database yet: run migration 0026_app_values before saving holds."
                : "Couldn’t read saved holds from the database just now. Refresh to try again."}
            </Banner>
          )}

          {data.claimedWords === null && (
            // Null only where a suite is deployed and the claims weren't read in time (the route waits 8 s
            // for the shared world scan, which carries on, so a refresh soon after usually has it).
            <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
              Couldn&apos;t read which words are claimed on {data.network} yet, so a word that isn&apos;t held shows &ldquo;Open?&rdquo;, and the
              checker can&apos;t flag a claimed word. Refresh in a minute.
            </Banner>
          )}

          {saveErr && (
            <Banner tone="error" icon={<Warning weight="bold" size={14} />}>
              {saveErr}
            </Banner>
          )}

          {/* Summary metrics */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              icon={<BookOpen weight="bold" size={14} />}
              label="Available"
              value={summary.available.toLocaleString("en-US")}
              sub={`of ${DICTIONARY_SIZE.toLocaleString("en-US")} dictionary words`}
              tone="ok"
            />
            <MetricCard
              icon={<Lock weight="bold" size={14} />}
              label="Sponsor holds"
              value={summary.sponsorWords}
              sub={`${summary.sponsorBuckets} ${summary.sponsorBuckets === 1 ? "sponsor" : "sponsors"} · ${summary.sponsorBlocked} blocked on pitch`}
              tone="warning"
            />
            <MetricCard
              icon={<Sparkle weight="bold" size={14} />}
              label="Themed plans"
              value={summary.themedWords}
              sub={`${summary.themedBuckets} private ${summary.themedBuckets === 1 ? "set" : "sets"} for mainnet`}
              tone="accent"
            />
            <MetricCard
              icon={<Stack weight="bold" size={14} />}
              label={`Active (${data.network})`}
              value={summary.activeSetWords}
              sub={
                summary.claimed !== null
                  ? `in word_sets · ${summary.claimed} claimed onchain`
                  : "in word_sets"
              }
              tone="ok"
            />
          </div>

          {/* Live collab pitch page slot settings */}
          <AdminCard title="Collab pitch pages">
            <p className="mb-3 text-xs text-ink/65">
              Controls the founding-slot availability copy on live pitch pages without committing partner names into the public repository.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Founding slots taken" hint={`out of ${FOUNDING_SETS} free launch slots`}>
                <TextField
                  inputMode="numeric"
                  value={effectivePitch.taken}
                  onChange={(e) =>
                    setPitchDraft({ ...effectivePitch, taken: e.target.value, dirty: true })
                  }
                  disabled={saving || data.ready !== true}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Confirmed founding partner names" hint="comma-separated; private until toggle below is on">
                  <TextField
                    value={effectivePitch.partners}
                    onChange={(e) =>
                      setPitchDraft({ ...effectivePitch, partners: e.target.value, dirty: true })
                    }
                    placeholder="Partner name(s), comma-separated"
                    disabled={saving || data.ready !== true}
                  />
                </Field>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <Toggle
                checked={effectivePitch.showNames}
                onChange={(v) => setPitchDraft({ ...effectivePitch, showNames: v, dirty: true })}
                label="Name confirmed founding partners on pitch pages (“alongside …”)"
              />
              <button
                type="button"
                className={BTN}
                onClick={savePitchConfig}
                disabled={saving || data.ready !== true || !effectivePitch.dirty}
              >
                Save pitch settings
              </button>
            </div>
            <p className="mt-2 rounded-xl border-2 border-ink/15 bg-paper px-3 py-1.5 text-xs text-ink/75">
              <strong>The pitch page’s free-sets line:</strong>{" "}
              {pitchPreviewText(Number(effectivePitch.taken) || 0, previewPartners, effectivePitch.showNames)}
            </p>
            {pitchNote && <p className="mt-2 text-xs font-bold text-teal">{pitchNote}</p>}
          </AdminCard>

          {/* Sponsor candidate word checker */}
          <AdminCard title="Check a candidate word list">
            <p className="mb-2 text-xs text-ink/65">
              Paste words from a prospective sponsor or a new themed set to check dictionary status, natural rarity, and collisions across
              sponsor holds, themed plans, active sets, and onchain claims.
            </p>
            <textarea
              value={checkerInput}
              onChange={(e) => {
                setCheckerInput(e.target.value);
                setCheckerNote(null);
              }}
              rows={2}
              spellCheck={false}
              placeholder="Paste words separated by spaces, commas, or new lines…"
              className="w-full rounded-xl border-[3px] border-ink bg-paper px-3 py-2 font-mono text-xs outline-none"
            />
            {checkerResults.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap gap-2">
                  {checkerResults.map((r, i) => {
                    if (r.state === "malformed") {
                      return (
                        <div key={`${r.raw}-${i}`} className="rounded-xl border-2 border-candy/50 bg-candy/10 px-2.5 py-1.5 text-xs">
                          <span className="font-mono font-bold text-candy">{r.raw}</span>{" "}
                          <span className="text-ink/70">not 5 letters</span>
                        </div>
                      );
                    }
                    if (r.state === "unknown") {
                      return (
                        <div key={`${r.word}-${i}`} className="rounded-xl border-2 border-candy/50 bg-candy/10 px-2.5 py-1.5 text-xs">
                          <span className="font-mono font-bold text-candy">{r.word}</span>{" "}
                          <span className="text-ink/70">not in dictionary</span>
                        </div>
                      );
                    }
                    const toneCls: Record<typeof r.state, string> = {
                      available: "border-teal/50 bg-teal/10",
                      warning: "border-gold-deep/50 bg-gold/15",
                      blocked: "border-candy/50 bg-candy/10",
                    };
                    return (
                      <div key={r.word} className={`rounded-xl border-2 px-2.5 py-1.5 text-xs ${toneCls[r.state]}`}>
                        <span className="font-mono font-extrabold">{r.word}</span>{" "}
                        <span className="text-ink/60">
                          {r.tier}
                          {r.category ? ` · ${r.category}` : ""}
                        </span>
                        {r.conflicts.length > 0 ? (
                          <div className="mt-0.5 text-[11px] font-bold text-ink/80">
                            {r.conflicts.map((c) => c.label).join(" · ")}
                          </div>
                        ) : (
                          <div className="mt-0.5 text-[11px] font-bold text-teal">Available</div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {plan.buckets.length > 0 && checkerResults.some((r) => r.state === "available") && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={checkerTargetBucket}
                      onChange={(e) => setCheckerTargetBucket(e.target.value)}
                      className="rounded-xl border-[3px] border-ink bg-paper px-2.5 py-1 text-xs font-bold"
                    >
                      <option value="">Add available words to…</option>
                      {plan.buckets.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.kind})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={BTN}
                      disabled={!checkerTargetBucket || saving}
                      onClick={addCheckedAvailable}
                    >
                      <Plus weight="bold" size={13} /> Add available
                    </button>
                  </div>
                )}
              </div>
            )}
            {checkerNote && <p className="mt-2 text-xs font-bold text-teal">{checkerNote}</p>}
          </AdminCard>

          {/* Create a new hold bucket + Export for Sets */}
          <AdminCard
            title="Launch holds (sponsors & private themed plans)"
            action={
              plan.buckets.some((b) => b.words.length > 0) ? (
                <CopyButton text={exportSetsJson} small label="Copy Sets JSON for mainnet" />
              ) : undefined
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Bucket name" hint="sponsor or theme">
                <TextField
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Partner or theme name"
                  disabled={saving || data.ready !== true}
                />
              </Field>
              <Field label="Kind">
                <select
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as HoldKind)}
                  disabled={saving || data.ready !== true}
                  className={SELECT}
                >
                  <option value="sponsor">Sponsor hold (collab)</option>
                  <option value="themed">Themed plan (private)</option>
                </select>
              </Field>
              <Field label="Initial words" hint="optional">
                <TextField
                  value={newWords}
                  onChange={(e) => setNewWords(e.target.value)}
                  placeholder="WORDS HERE …"
                  disabled={saving || data.ready !== true}
                />
              </Field>
              <Field label="Notes / TODOs" hint="optional">
                <TextField
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Token gate, card art, etc."
                  disabled={saving || data.ready !== true}
                />
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className={BTN}
                onClick={createBucket}
                disabled={!newName.trim() || saving || data.ready !== true}
              >
                <Plus weight="bold" size={13} /> Create hold bucket
              </button>
              {newErr && <span className="text-xs font-bold text-candy">{newErr}</span>}
            </div>
          </AdminCard>

          {/* Existing hold buckets */}
          {plan.buckets.map((bucket) => (
            <BucketCard
              key={bucket.id}
              bucket={bucket}
              otherBuckets={plan.buckets.filter((o) => o.id !== bucket.id)}
              allHeldWords={holdByWord}
              activeSetByWord={activeSetByWord}
              claimedSet={claimedSet}
              saving={saving || data.ready !== true}
              onChange={updateBucket}
              onDelete={() => deleteBucket(bucket.id)}
              onMoveWords={(words, toId) => moveWordsBetweenBuckets(words, bucket.id, toId)}
              isWord={dictWords.isWord}
            />
          ))}

          {/* The whole dictionary's catalog browser */}
          <AdminCard
            title={
              <span className="flex items-center gap-2">
                <MagnifyingGlass weight="bold" size={15} />
                <span>Browse dictionary</span>
                <span className="text-xs font-normal text-ink/50">
                  {filteredWords.length.toLocaleString("en-US")} matching
                </span>
              </span>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Search letters" hint="prefix matches first">
                <TextField
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setShown(PAGE_STEP);
                  }}
                  placeholder="A few letters…"
                  maxLength={5}
                />
              </Field>
              <Field label="Status">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as StatusFilter);
                    setShown(PAGE_STEP);
                  }}
                  className={SELECT}
                >
                  {STATUS_FILTERS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Natural rarity">
                <select
                  value={tierFilter}
                  onChange={(e) => {
                    setTierFilter(e.target.value as Tier | "all");
                    setShown(PAGE_STEP);
                  }}
                  className={SELECT}
                >
                  <option value="all">All rarities</option>
                  {TIER_NAMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Category">
                <select
                  value={catFilter}
                  onChange={(e) => {
                    setCatFilter(e.target.value as WordCategory | "all");
                    setShown(PAGE_STEP);
                  }}
                  className={SELECT}
                >
                  <option value="all">All categories</option>
                  {CATEGORIES_LIST.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            {plan.buckets.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-ink/65">Quick-assign clicks to:</span>
                <select
                  value={quickAssignBucket}
                  onChange={(e) => setQuickAssignBucket(e.target.value)}
                  className="rounded-xl border-[3px] border-ink bg-paper px-2.5 py-1 text-xs font-bold"
                >
                  <option value="">(Browse only)</option>
                  {plan.buckets.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.kind})
                    </option>
                  ))}
                </select>
                {quickAssignBucket && (
                  <span className="text-ink/55">Tap any available word below to add it to this bucket.</span>
                )}
              </div>
            )}

            <div className="mt-3 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredWords.slice(0, shown).map((w) => {
                const hold = holdByWord.get(w);
                const active = activeSetByWord.get(w);
                const claimed = claimedSet?.has(w) ?? false;
                const tier = tierWith(w, NO_COLLAB);
                const cat = categories.get(w);
                const canQuickAssign = Boolean(quickAssignBucket) && !hold && !saving && data.ready === true;

                let badge: { label: string; tone: Tone } | null = null;
                if (hold) {
                  badge = {
                    label: `${hold.kind === "sponsor" ? "Sponsor" : "Themed"}: ${hold.name}`,
                    tone: hold.kind === "sponsor" ? "warning" : "accent",
                  };
                } else if (active) {
                  badge = { label: `${active.status}: ${active.name}`, tone: "error" };
                } else if (claimed) {
                  badge = { label: "Claimed", tone: "ok" };
                }

                return (
                  <div
                    key={w}
                    className="flex items-center justify-between gap-2 rounded-xl border-2 border-ink/15 bg-paper px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-sm font-extrabold">{w}</span>{" "}
                      <span className="text-[11px] text-ink/55">
                        {tier}
                        {cat ? ` · ${cat}` : ""}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {badge ? (
                        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                      ) : canQuickAssign ? (
                        <button
                          type="button"
                          onClick={() => void quickAddWord(w, quickAssignBucket)}
                          className="rounded-lg border-2 border-ink bg-card px-2 py-0.5 text-[11px] font-extrabold hover:bg-teal/15"
                        >
                          + Hold
                        </button>
                      ) : claimedSet === null ? (
                        // Unknown is not "no": the claims couldn't be read, so this word may be owned.
                        <span className="text-[11px] font-bold text-ink/60" title="couldn’t read the claims on this network">Open?</span>
                      ) : (
                        <span className="text-[11px] font-bold text-teal">Open</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredWords.length === 0 && (
              <p className="mt-4 text-center text-xs text-ink/55">No words match those filters.</p>
            )}

            {filteredWords.length > shown && (
              <div className="mt-3 flex justify-center">
                <button
                  type="button"
                  className={BTN}
                  onClick={() => setShown((n) => n + PAGE_STEP)}
                >
                  Show more ({(filteredWords.length - shown).toLocaleString("en-US")} remaining)
                </button>
              </div>
            )}
          </AdminCard>
        </>
      )}
    </div>
  );
}
