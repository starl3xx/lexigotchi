import { describe, it, expect } from "vitest";
import { isWord } from "@/lib/dictionary";
import { parseSetsFile } from "@/lib/sets/rules";
import {
  EMPTY_DICTIONARY_PLAN,
  checkCandidateWords,
  exportPlanAsSetsFile,
  pitchAvailabilityOf,
  type DictionaryPlan,
} from "@/lib/admin/dictionaryPlan";
import { checkDictionaryPlan, dictionaryPlanOf, wordCategoryMap } from "@/lib/admin/dictionaryPlanCheck";

describe("dictionaryPlanOf and checkDictionaryPlan", () => {
  it("returns an empty plan for missing or malformed input", () => {
    expect(dictionaryPlanOf(null)).toEqual(EMPTY_DICTIONARY_PLAN);
    expect(dictionaryPlanOf("nonsense")).toEqual(EMPTY_DICTIONARY_PLAN);
  });

  it("forces blockOnPitch=false on themed buckets so private themed sets can never leak", () => {
    const parsed = dictionaryPlanOf({
      v: 1,
      pitch: { foundingTaken: 1, foundingPartners: ["Acme"], showFoundingPartners: false },
      buckets: [
        { id: "s1", name: "Acme", kind: "sponsor", words: ["CRANE", "PLUMB"], notes: "notes", blockOnPitch: true },
        { id: "t1", name: "Space Theme", kind: "themed", words: ["ORBIT", "COMET"], notes: "secret", blockOnPitch: true },
      ],
    });
    expect(parsed.buckets[0].blockOnPitch).toBe(true);
    expect(parsed.buckets[1].blockOnPitch).toBe(false);

    const checked = checkDictionaryPlan({
      v: 1,
      pitch: { foundingTaken: 1, foundingPartners: ["Acme"], showFoundingPartners: false },
      buckets: [
        { id: "t1", name: "Space Theme", kind: "themed", words: ["ORBIT", "COMET"], notes: "secret", blockOnPitch: true },
      ],
    });
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.plan.buckets[0].blockOnPitch).toBe(false);
    }
  });

  it("rejects unknown words, malformed entries, and cross-bucket collisions", () => {
    const res = checkDictionaryPlan({
      v: 1,
      pitch: { foundingTaken: 0, foundingPartners: [], showFoundingPartners: false },
      buckets: [
        { id: "a", name: "Sponsor A", kind: "sponsor", words: ["CRANE", "ZZZZZ", "HI"], notes: "", blockOnPitch: true },
        { id: "b", name: "Theme B", kind: "themed", words: ["CRANE"], notes: "", blockOnPitch: false },
      ],
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const joined = res.errors.join("\n");
      expect(joined).toContain("not five letters: HI");
      expect(joined).toContain("not in the dictionary: ZZZZZ");
      expect(joined).toContain("CRANE is already held in “Sponsor A”");
    }
  });

  it("bounds foundingTaken to FOUNDING_SETS on both validation and parsing", () => {
    const clamped = dictionaryPlanOf({
      v: 1,
      pitch: { foundingTaken: 7, foundingPartners: ["Acme"], showFoundingPartners: false },
      buckets: [],
    });
    expect(clamped.pitch.foundingTaken).toBe(2);

    const rejected = checkDictionaryPlan({
      v: 1,
      pitch: { foundingTaken: 3, foundingPartners: [], showFoundingPartners: false },
      buckets: [],
    });
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.errors.join("\n")).toContain("foundingTaken must be a whole number from 0 to 2");
    }
  });
});

describe("pitchAvailabilityOf privacy boundary", () => {
  const plan: DictionaryPlan = {
    v: 1,
    pitch: { foundingTaken: 1, foundingPartners: ["Acme"], showFoundingPartners: false },
    buckets: [
      { id: "s1", name: "Acme", kind: "sponsor", words: ["CRANE", "PLUMB"], notes: "private memo", blockOnPitch: true },
      { id: "s2", name: "Stealth Co", kind: "sponsor", words: ["SLATE"], notes: "do not block yet", blockOnPitch: false },
      { id: "t1", name: "Secret Theme", kind: "themed", words: ["ORBIT", "COMET"], notes: "secret theme", blockOnPitch: false },
    ],
  };

  it("carries no held word at all, nor bucket names, notes, or unapproved partner names (decisions.md #97)", () => {
    const avail = pitchAvailabilityOf(plan);
    expect(avail).toEqual({
      foundingTaken: 1,
      foundingPartners: [],
    });
    const raw = JSON.stringify(avail);
    // a pitch page's props reach the browser: not even a sponsor hold's words go there
    expect(raw).not.toContain("CRANE");
    expect(raw).not.toContain("PLUMB");
    expect(raw).not.toContain("ORBIT");
    expect(raw).not.toContain("COMET");
    expect(raw).not.toContain("SLATE");
    expect(raw).not.toContain("Acme");
    expect(raw).not.toContain("Secret Theme");
    expect(raw).not.toContain("private memo");
  });

  it("includes foundingPartners only when showFoundingPartners is true", () => {
    const avail = pitchAvailabilityOf({
      ...plan,
      pitch: { ...plan.pitch, showFoundingPartners: true },
    });
    expect(avail.foundingPartners).toEqual(["Acme"]);
    expect(avail).not.toHaveProperty("reservedWords");
  });
});

describe("checkCandidateWords", () => {
  it("classifies sponsor holds, themed plans, active sets, onchain claims, and available words", () => {
    const plan: DictionaryPlan = {
      v: 1,
      pitch: { foundingTaken: 1, foundingPartners: [], showFoundingPartners: false },
      buckets: [
        { id: "s1", name: "Acme", kind: "sponsor", words: ["CRANE"], notes: "", blockOnPitch: true },
        { id: "t1", name: "Space", kind: "themed", words: ["ORBIT"], notes: "", blockOnPitch: false },
      ],
    };
    const results = checkCandidateWords("CRANE ORBIT PLUMB SLATE ZZZZZ HI", {
      plan,
      activeSets: [{ id: 1, name: "Active Set", status: "draft", type: "standard", partnerName: null, words: ["PLUMB"] }],
      claimed: new Set(["SLATE"]),
      isWord,
      categories: wordCategoryMap(),
    });

    expect(results.map((r) => [r.state, "word" in r ? r.word : r.raw])).toEqual([
      ["blocked", "CRANE"],
      ["warning", "ORBIT"],
      ["blocked", "PLUMB"],
      ["warning", "SLATE"],
      ["unknown", "ZZZZZ"],
      ["malformed", "HI"],
    ]);
  });
});

describe("exportPlanAsSetsFile", () => {
  it("exports buckets into SetsFile JSON accepted by parseSetsFile", () => {
    const file = exportPlanAsSetsFile([
      { id: "s1", name: "Acme", kind: "sponsor", words: ["CRANE", "PLUMB", "SLATE", "ORBIT", "COMET"], notes: "", blockOnPitch: true },
      { id: "t1", name: "Garden", kind: "themed", words: ["BLOOM", "PLANT"], notes: "", blockOnPitch: false },
    ]);
    expect(file.sets).toHaveLength(2);
    expect(file.sets[0].type).toBe("collab");
    expect(file.sets[0].partnerName).toBe("Acme");
    expect(file.sets[0].name).toBe("The Acme Set");
    expect(file.sets[1].type).toBeUndefined();

    const roundTrip = parseSetsFile(JSON.stringify(file), isWord, new Set());
    expect(roundTrip.ok).toBe(true);
  });
});
