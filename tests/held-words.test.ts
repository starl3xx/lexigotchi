/**
 * Held words stay private (decisions.md #97): the set's kind (themed, collab, reserve), the import
 * that updates by name, the teaser at reveal, `isHeldAt`, and the counts-only summary.
 *
 * Everything here runs on a MADE-UP dictionary: strings that are not words ("QQAAA" and so on),
 * with an `isWord` and a `tierOf` of the test's own. No real set, and no real held word, is named
 * anywhere in this repository; the real lists live only in the database.
 */
import { describe, it, expect } from "vitest";
import {
  GATE_HOURS_DEFAULT,
  PER_PLAYER_DEFAULT,
  STANDARD_FIELDS,
  THEMED_SET_WORDS,
  checkSettings,
  exportSets,
  heldOf,
  importSummary,
  isHeldAt,
  parseSetsFile,
  publicSets,
  revealProblems,
  type SetStatus,
  type WordSet,
} from "@/lib/sets/rules";
import { heldLine, HELD_SENTENCE } from "@/lib/sets/copy";
import { knownHeld } from "@/components/game/heldWords";

/** A made-up dictionary of 60 non-words: QQAAA, QQAAB, … */
const FAKE = Array.from({ length: 60 }, (_, i) => `QQ${String.fromCharCode(65 + Math.floor(i / 26) % 26)}${String.fromCharCode(65 + (i % 26))}Z`);
const isFake = (w: string) => FAKE.includes(w);
/** A made-up tier for each: the first 3 Mythic, the next 6 Legendary, then Rare, Uncommon, Common. */
const fakeTier = (w: string) => {
  const i = FAKE.indexOf(w);
  return i < 3 ? "Mythic" : i < 9 ? "Legendary" : i < 20 ? "Rare" : i < 35 ? "Uncommon" : "Common";
};
const pick = (from: number, n: number) => FAKE.slice(from, from + n);

function set(id: number, name: string, status: SetStatus, words: string[], over: Partial<WordSet> = {}): WordSet {
  return {
    id,
    name,
    status,
    revealAt: null,
    releaseAt: null,
    gateHours: GATE_HOURS_DEFAULT,
    perPlayerLimit: PER_PLAYER_DEFAULT,
    sort: id,
    revealedAt: null,
    releasedAt: null,
    gateUntil: null,
    releaseBlock: null,
    releaseRoot: null,
    words: words.map((word, i) => ({ word, headliner: i < 2 })),
    ...STANDARD_FIELDS,
    ...over,
  };
}

const file = (sets: unknown[]) => JSON.stringify({ v: 1, sets });

describe("a set's kind", () => {
  it("themed is a standard set, and the default", () => {
    expect(checkSettings({ kind: "themed" })).toEqual({ ok: true, value: { type: "standard" } });
    expect(checkSettings({})).toEqual({ ok: true, value: {} });
  });
  it("reserve and collab are their own kinds; `type` still works, and the two must agree", () => {
    expect(checkSettings({ kind: "reserve" })).toEqual({ ok: true, value: { type: "reserve" } });
    expect(checkSettings({ kind: "collab" })).toEqual({ ok: true, value: { type: "collab" } });
    expect(checkSettings({ type: "reserve" })).toEqual({ ok: true, value: { type: "reserve" } });
    expect(checkSettings({ kind: "reserve", type: "reserve" }).ok).toBe(true);
    expect(checkSettings({ kind: "reserve", type: "collab" }).ok).toBe(false);
    expect(checkSettings({ kind: "sponsor" }).ok).toBe(false);
  });
  it("a reserve is never revealed", () => {
    expect(revealProblems({ type: "reserve", words: pick(0, 5).map((word) => ({ word, headliner: false })), partnerName: null, colorA: null, colorB: null, stampAt: null })).toEqual([
      "a reserve is never revealed: change its kind to themed or collab first",
    ]);
  });
  it("the export names the kind of a reserve and a collab, and leaves a themed set's out (as v1 files do)", () => {
    const out = exportSets([set(1, "T", "draft", pick(0, 3)), set(2, "R", "draft", pick(3, 2), { type: "reserve" })]);
    expect(out.sets[0]).not.toHaveProperty("kind");
    expect(out.sets[1].kind).toBe("reserve");
    // and the file goes back in as it came out
    const back = parseSetsFile(JSON.stringify(out), isFake, new Set());
    expect(back.ok && back.sets.map((s) => s.type)).toEqual(["standard", "reserve"]);
  });
});

describe("what a visitor is told (publicSets)", () => {
  const sets = [
    set(1, "Draft", "draft", pick(0, 4)),
    set(2, "Reserve", "draft", pick(4, 4), { type: "reserve" }),
    set(3, "Teased", "revealed", pick(8, 5), { releaseAt: new Date("2027-01-01T00:00:00Z") }),
    set(4, "Out", "released", pick(13, 3), { releasedAt: new Date("2026-12-01T00:00:00Z") }),
    set(5, "Partner", "revealed", pick(16, 5), { type: "collab", partnerName: "Example", colorA: "#112233", colorB: "#aabbcc", stampAt: new Date(0) }),
  ];
  const pub = publicSets(sets);
  const text = JSON.stringify(pub);

  it("a reserve is never shown: not even as a locked slot", () => {
    expect(pub.filter((p) => p.kind === "locked")).toHaveLength(1); // the draft's slot only
    expect(text).not.toContain("Reserve");
    for (const w of pick(4, 4)) expect(text).not.toContain(w);
  });
  it("a revealed themed set is a teaser: its name and headliners, never its other words", () => {
    const teased = pub.find((p) => p.kind === "revealed" && p.name === "Teased");
    expect(teased && teased.kind === "revealed" && teased.words.map((w) => w.word)).toEqual(pick(8, 2));
    expect(teased && "more" in teased && teased.more).toBe(true);
    for (const w of pick(10, 3)) expect(text).not.toContain(w);
  });
  it("a revealed collab set shows its five (its card and rarity start at the reveal)", () => {
    const partner = pub.find((p) => p.kind === "revealed" && p.name === "Partner");
    expect(partner && partner.kind === "revealed" && partner.words).toHaveLength(5);
  });
  it("a released set shows every word", () => {
    const out = pub.find((p) => p.kind === "released");
    expect(out && out.kind === "released" && out.words.map((w) => w.word).sort()).toEqual(pick(13, 3));
  });
  it("a reserve still holds its words back", () => {
    for (const w of pick(4, 4)) expect(heldOf(sets).has(w)).toBe(true);
  });
});

describe("isHeldAt: held at a given time", () => {
  const released = new Date("2026-12-10T00:00:00Z");
  const sets = [
    set(1, "Later", "released", pick(0, 3), { releasedAt: released }),
    set(2, "Waiting", "revealed", pick(3, 3)),
    set(3, "Kept", "draft", pick(6, 3), { type: "reserve" }),
  ];
  it("a word of a set released later was held before its release, and isn't after", () => {
    expect(isHeldAt(sets, FAKE[0], new Date("2026-12-09T23:59:59Z"))).toBe(true);
    expect(isHeldAt(sets, FAKE[0], released)).toBe(false);
    expect(isHeldAt(sets, FAKE[0], new Date("2027-01-01T00:00:00Z"))).toBe(false);
  });
  it("an unreleased set's word, a reserve's included, is held at any time", () => {
    expect(isHeldAt(sets, FAKE[3], new Date())).toBe(true);
    expect(isHeldAt(sets, FAKE[7], new Date())).toBe(true);
  });
  it("a word in no set is never held, and case doesn't matter", () => {
    expect(isHeldAt(sets, FAKE[30], new Date())).toBe(false);
    expect(isHeldAt(sets, FAKE[0].toLowerCase(), new Date("2026-12-01T00:00:00Z"))).toBe(true);
  });
  it("a set marked released with no time read counts as released", () => {
    expect(isHeldAt([set(1, "X", "released", pick(0, 1))], FAKE[0], new Date(0))).toBe(false);
  });
});

describe("the import", () => {
  const twenty = (from: number) => pick(from, THEMED_SET_WORDS);

  it("takes a v1 file with no kind, and a reserve with only a name and words", () => {
    const r = parseSetsFile(
      file([
        { name: "Themed", revealAt: null, releaseAt: null, gateHours: 24, perPlayerLimit: 1, sort: 10, words: twenty(0), headliners: pick(0, 3) },
        { name: "Held for a partner", kind: "reserve", revealAt: null, releaseAt: null, words: pick(20, 5) },
      ]),
      isFake,
      new Set(),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sets.map((s) => s.type)).toEqual(["standard", "reserve"]);
    expect(r.sets[0].words.filter((w) => w.headliner).map((w) => w.word)).toEqual(pick(0, 3));
    expect(r.warnings).toEqual([]);
  });
  it("every word must be five letters and in the dictionary", () => {
    const r = parseSetsFile(file([{ name: "Bad", words: ["QQ", "ZZZZZ", ...pick(0, 3)] }]), isFake, new Set());
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.some((e) => e.includes("not five letters"))).toBe(true);
    expect(r.errors.some((e) => e.includes("not in the dictionary"))).toBe(true);
  });
  it("no word in two sets or reserves: in the file, in a set players have seen, or in a draft the file leaves be", () => {
    const twice = parseSetsFile(file([{ name: "A", words: pick(0, 2) }, { name: "B", kind: "reserve", words: pick(1, 2) }]), isFake, new Set());
    expect(twice.ok).toBe(false);
    const seen = parseSetsFile(file([{ name: "A", words: pick(0, 2) }]), isFake, { locked: new Set([FAKE[1]]) });
    expect(!seen.ok && seen.errors.some((e) => e.includes("already in a revealed or released set"))).toBe(true);
    const otherDraft = parseSetsFile(file([{ name: "A", words: pick(0, 2) }]), isFake, { locked: new Set(), drafts: [{ name: "Other", words: [FAKE[1]] }] });
    expect(!otherDraft.ok && otherDraft.errors.some((e) => e.includes('the draft "Other"'))).toBe(true);
  });
  it("a draft the file names is replaced, so its words are free to move inside the file", () => {
    const r = parseSetsFile(file([{ name: "Other", words: pick(5, 2) }, { name: "A", words: pick(0, 2) }]), isFake, { locked: new Set(), drafts: [{ name: "Other", words: [FAKE[1]] }] });
    expect(r.ok).toBe(true);
  });
  it("a skipped entry replaces no draft, so that draft keeps its words (Bugbot on #487)", () => {
    // "Shown" is a name players have seen: the file's set of that name is skipped. A draft also
    // named "Shown" therefore stays, and the file's other set can't take its word.
    const seenName = parseSetsFile(file([{ name: "Shown", words: pick(0, 1) }, { name: "A", words: [FAKE[9]] }]), isFake, {
      locked: new Set(),
      lockedNames: new Set(["Shown"]),
      drafts: [{ name: "Shown", words: [FAKE[9]] }],
    });
    expect(!seenName.ok && seenName.errors.some((e) => e.includes('the draft "Shown"'))).toBe(true);
    // The same for an exported revealed set in the file.
    const exported = parseSetsFile(file([{ name: "Old", status: "revealed", words: pick(0, 1) }, { name: "A", words: [FAKE[9]] }]), isFake, {
      locked: new Set(),
      drafts: [{ name: "Old", words: [FAKE[9]] }],
    });
    expect(!exported.ok && exported.errors.some((e) => e.includes('the draft "Old"'))).toBe(true);
  });
  it("two sets of one name in a file are refused (a set is matched by its name)", () => {
    const r = parseSetsFile(file([{ name: "Same", words: pick(0, 1) }, { name: "Same", words: pick(1, 1) }]), isFake, new Set());
    expect(!r.ok && r.errors.some((e) => e.includes('two sets in the file are named "Same"'))).toBe(true);
  });
  it("a set players have seen is left as it is, with a warning, never re-made", () => {
    const r = parseSetsFile(file([{ name: "Shown", words: pick(0, 20) }]), isFake, { locked: new Set(), lockedNames: new Set(["Shown"]) });
    expect(r.ok && r.sets).toEqual([]);
    expect(r.ok && r.warnings).toEqual(['"Shown" is already revealed or released: left as it is']);
  });
  it("a themed set of other than 20 words is a warning, never an error; a reserve has no size", () => {
    const r = parseSetsFile(file([{ name: "Short", words: pick(0, 19) }, { name: "Big reserve", kind: "reserve", words: pick(19, 22) }]), isFake, new Set());
    expect(r.ok).toBe(true);
    expect(r.ok && r.warnings).toEqual(['"Short" has 19 words (a themed set has 20)']);
  });
  it("headliners must come from the set's own words", () => {
    const r = parseSetsFile(file([{ name: "A", words: pick(0, 3), headliners: [FAKE[9]] }]), isFake, new Set());
    expect(!r.ok && r.errors.some((e) => e.includes(`headliner ${FAKE[9]} isn't one of the set's words`))).toBe(true);
  });
  it("a reserve takes no dates: it is never revealed or released", () => {
    const r = parseSetsFile(file([{ name: "R", kind: "reserve", revealAt: "2027-01-01T00:00:00Z", words: pick(0, 2) }]), isFake, new Set());
    expect(!r.ok && r.errors.some((e) => e.includes("a reserve is never revealed or released"))).toBe(true);
  });
  it("the summary counts by kind and by the FULL dictionary's tier, and names no word", () => {
    const r = parseSetsFile(
      file([
        { name: "T", words: twenty(0) },
        { name: "R", kind: "reserve", words: pick(20, 5) },
        { name: "C", kind: "collab", words: pick(25, 5) },
      ]),
      isFake,
      new Set(),
    );
    if (!r.ok) throw new Error(r.errors.join("; "));
    const sum = importSummary(r.sets, fakeTier);
    expect(sum.byKind).toEqual({ themed: { sets: 1, words: 20 }, reserve: { sets: 1, words: 5 }, collab: { sets: 1, words: 5 } });
    expect(sum.words).toBe(30);
    expect(sum.byTier).toEqual({ Mythic: 3, Legendary: 6, Rare: 11, Uncommon: 10 });
    const text = JSON.stringify(sum);
    for (const w of FAKE) expect(text).not.toContain(w);
  });
});

describe("what a player reads about a held word", () => {
  it("names the word, never its set, its kind, or a date; and never says it isn't a word", () => {
    expect(heldLine("crane")).toBe("CRANE joins the game in an upcoming themed set.");
    expect(HELD_SENTENCE).toBe("This word joins the game in an upcoming themed set.");
    expect(heldLine("crane")).not.toMatch(/not a word|reserve|partner|collab/i);
  });
});

describe("the held words a browser knows", () => {
  it("are a revealed set's public words and the words learned one at a time, less a released set's", () => {
    const learned = new Set([FAKE[0], FAKE[1]]);
    const known = knownHeld(learned, [FAKE[5]], new Set([FAKE[1]]));
    expect([...known].sort()).toEqual([FAKE[0], FAKE[5]].sort());
  });
});
