/**
 * The seeded jackpot schedule (src/lib/answerChain.ts) and the keeper's pre-reveal check
 * (src/lib/keeper/answerSchedule.ts). A seed small enough for a hosting secret is what lets a
 * scheduled keeper run without the 200+ KB schedule file.
 */
import { describe, it, expect } from "vitest";
import {
  ANSWER_POOLS,
  CURRENT_ANSWER_POOL,
  FULL_SCHEDULE_DAYS,
  buildAnswerChain,
  fullScheduleDays,
  inAnswerPool,
  parseAnswerPool,
  parseSeed,
  schemeOf,
  seededSchedule,
  verifyAnswerChain,
} from "@/lib/answerChain";
import { linkToReveal, loadAnswerSchedule } from "@/lib/keeper/answerSchedule";
import { BANNED, WORDS, isWord } from "@/lib/dictionary";
import {
  ANSWER_POOL_V1,
  ANSWER_POOL_V1_SHA256,
  ANSWER_POOL_V2,
  ANSWER_POOL_V2_SHA256,
  ANSWER_POOL_V3,
  ANSWER_POOL_V3_SHA256,
} from "@/lib/answerPool";
import sepoliaRegistry from "../config/deployments.base-sepolia.json";
import mainnetRegistry from "../config/deployments.json";
import { createHash } from "node:crypto";

const v1 = () => "v1" as const;
const v2 = () => "v2" as const;

// Public test seeds only. A real seed never appears in code, logs, or chat.
const SEED_A = `0x${"11".repeat(32)}`;
const SEED_B = "22".repeat(32);

describe("seededSchedule", () => {
  it("is pinned: scheme v1 never silently reinterprets an existing seed", () => {
    // (Re-pinned 2026-11-21 when the pool was frozen at 4,584 words, before any production seed
    // existed. From here on the pool never changes, so neither may these values.)
    const built = buildAnswerChain(seededSchedule(SEED_A, 3, "v1"), inAnswerPool("v1"));
    expect(built.links.map((l) => l.word)).toEqual(["YACHT", "SNAPS", "WREAK"]);
    expect(built.links[0].salt).toBe("0x8cfa90b07df0ab49ce7a4522e0468808a61d000e0fa1f602068023737349f6a3");
    expect(built.head).toBe("0x9db0e7881eff9ebf43590147b1d918f96bbb6d72516802325cdcc2c0bfe7c1e1");
  });

  it("is pinned: scheme v2 never silently reinterprets a seed either (pinned 2026-11-28, before any v2 seed)", () => {
    const built = buildAnswerChain(seededSchedule(SEED_A, 3, "v2"), inAnswerPool("v2"));
    expect(built.links.map((l) => l.word)).toEqual(["FOCUS", "TUBER", "GYOZA"]);
    expect(built.links[0].salt).toBe("0x6b9751bab9f4ceb05823caf6051eb3e8ce394150126619a4fbec214275880d74");
    expect(built.head).toBe("0x3de99a15e9bcac1b64760762f8026b02f81572465f616e6729a7bb05235ff3d8");
    // The same seed under another pool is an unrelated schedule, not a near copy.
    expect(seededSchedule(SEED_A, 3, "v1").map((e) => e.word)).not.toEqual(built.links.map((l) => l.word));
    expect(schemeOf("v1")).toBe("seeded-v1");
    expect(schemeOf("v2")).toBe("seeded-v2");
  });

  it("shuffles the FROZEN pool, so a dictionary re-vendor can't move a future answer", () => {
    expect(createHash("sha256").update(ANSWER_POOL_V1.join("\n")).digest("hex")).toBe(ANSWER_POOL_V1_SHA256);
    expect(ANSWER_POOL_V1_SHA256).toBe("f830f138be8fa4b781f1b10b3c0ec2fc5b1e4f5e97ad6d758970b7ef15188cfb");
    expect(ANSWER_POOL_V1).toHaveLength(4584);
    expect([...ANSWER_POOL_V1]).toEqual([...new Set(ANSWER_POOL_V1)].sort());
    const words = (pool?: readonly string[]) => seededSchedule(SEED_A, 50, "v1", pool).map((e) => e.word);
    // The pool's own list IS the frozen pool…
    expect(words()).toEqual(words(ANSWER_POOL_V1));
    // …and that matters: a grown, re-sorted dictionary would have moved the answers.
    const grown = [...ANSWER_POOL_V1, "AAAAB", "MMMMN", "ZZZZY"].sort();
    expect(words(grown)).not.toEqual(words());
  });

  it("keeps a v1 chain buildable after the cleanup removed 509 of its words from the dictionary", () => {
    // The Sepolia chain of 2026-11-25 commits to v1. Its words are checked against v1 itself, never
    // the live dictionary, so the keeper still derives it.
    const gone = ANSWER_POOL_V1.filter((w) => !isWord(w));
    expect(gone).toHaveLength(509);
    expect(() => buildAnswerChain(seededSchedule(SEED_A, fullScheduleDays("v1"), "v1"), inAnswerPool("v1"))).not.toThrow();
  });

  it("freezes v2 as the dictionary after the cleanup: 4,379 words, no banned or removed word", () => {
    expect(createHash("sha256").update(ANSWER_POOL_V2.join("\n")).digest("hex")).toBe(ANSWER_POOL_V2_SHA256);
    expect(ANSWER_POOL_V2_SHA256).toBe("3a95fa018573c67e159a511165df7fd36f74317a40caab453698b7da2640fb3e");
    expect(ANSWER_POOL_V2).toHaveLength(4379);
    expect([...ANSWER_POOL_V2]).toEqual([...new Set(ANSWER_POOL_V2)].sort());
    // It was the full dictionary on 2026-11-28, set-held words included (a set holds words back from
    // the root, never from the dictionary). The dictionary has since gained DEYSI, MELLO, and PAXOS
    // (decisions.md #136), and v2 stays as it was.
    expect(WORDS.filter((w) => !ANSWER_POOL_V2.includes(w))).toEqual(["DEYSI", "MELLO", "PAXOS"]);
    expect(ANSWER_POOL_V2.every((w) => isWord(w))).toBe(true);
    expect(ANSWER_POOL_V2.filter((w) => BANNED.includes(w))).toEqual([]);
    const inV2 = new Set(ANSWER_POOL_V2);
    const inV1 = new Set(ANSWER_POOL_V1);
    expect(ANSWER_POOL_V1.filter((w) => !inV2.has(w))).toHaveLength(509); // removed
    expect(ANSWER_POOL_V2.filter((w) => !inV1.has(w))).toHaveLength(304); // added
  });

  it("freezes v3 as the dictionary with DEYSI, MELLO, and PAXOS: 4,382 words, v2 and three more", () => {
    expect(createHash("sha256").update(ANSWER_POOL_V3.join("\n")).digest("hex")).toBe(ANSWER_POOL_V3_SHA256);
    expect(ANSWER_POOL_V3_SHA256).toBe("03ef05098a62880547c15d408fd6b2ef31afe603738dccc0ee3c727174692abc");
    expect(ANSWER_POOL_V3).toHaveLength(4382);
    expect([...ANSWER_POOL_V3]).toEqual([...new Set(ANSWER_POOL_V3)].sort());
    // Today it IS the full dictionary, set-held words included. If the dictionary changes later, v3 stays.
    expect([...ANSWER_POOL_V3]).toEqual([...WORDS]);
    expect(ANSWER_POOL_V3.filter((w) => BANNED.includes(w))).toEqual([]);
    const inV2 = new Set(ANSWER_POOL_V2);
    expect(ANSWER_POOL_V3.filter((w) => !inV2.has(w))).toEqual(["DEYSI", "MELLO", "PAXOS"]);
    expect(ANSWER_POOL_V2.filter((w) => !ANSWER_POOL_V3.includes(w))).toEqual([]);
  });

  it("covers every v3 word exactly once in a full v3 schedule, the three new words included", () => {
    const all = seededSchedule(SEED_A, fullScheduleDays("v3"), "v3");
    expect(all).toHaveLength(4382);
    expect([...all.map((e) => e.word)].sort()).toEqual([...ANSWER_POOL_V3]);
    for (const w of ["DEYSI", "MELLO", "PAXOS"]) expect(all.map((e) => e.word)).toContain(w);
    expect(new Set(all.map((e) => e.salt)).size).toBe(4382);
    expect(() => seededSchedule(SEED_A, 4383, "v3")).toThrow();
    // The labels carry the version, so the same seed under v2 and v3 gives unrelated schedules.
    expect(schemeOf("v3")).toBe("seeded-v3");
    const v2Days = seededSchedule(SEED_A, 30, "v2").map((e) => e.salt);
    const v3Days = seededSchedule(SEED_A, 30, "v3").map((e) => e.salt);
    expect(v3Days.filter((s) => v2Days.includes(s))).toEqual([]);
  });

  it("covers every v2 word exactly once in a full v2 schedule", () => {
    const all = seededSchedule(SEED_A, fullScheduleDays("v2"), "v2");
    expect(all).toHaveLength(4379);
    expect([...all.map((e) => e.word)].sort()).toEqual([...ANSWER_POOL_V2]);
    expect(new Set(all.map((e) => e.salt)).size).toBe(4379);
    expect(() => seededSchedule(SEED_A, 4380, "v2")).toThrow();
  });

  it("makes v3 the pool of every new chain, and names each network's pool in its registry", () => {
    expect(CURRENT_ANSWER_POOL).toBe("v3");
    expect(FULL_SCHEDULE_DAYS).toBe(4382);
    expect(fullScheduleDays("v1")).toBe(4584);
    expect(fullScheduleDays("v2")).toBe(4379);
    expect(ANSWER_POOLS.v1).toBe(ANSWER_POOL_V1);
    expect(ANSWER_POOLS.v2).toBe(ANSWER_POOL_V2);
    expect(ANSWER_POOLS.v3).toBe(ANSWER_POOL_V3);
    // Sepolia's chain of 2026-12-02 was committed from v2 and keeps it. Mainnet's chain, not
    // deployed yet, is new, so it is v3 (decisions.md #136).
    expect(["v1", "v2"]).toContain(parseAnswerPool(sepoliaRegistry.answerPool));
    expect(parseAnswerPool(mainnetRegistry.answerPool)).toBe("v3");
    expect(() => parseAnswerPool(undefined)).toThrow();
    expect(() => parseAnswerPool("v4")).toThrow();
  });

  it("rebuilds the identical chain from the seed, every time", () => {
    const a = buildAnswerChain(seededSchedule(SEED_A, 730, "v1"), inAnswerPool("v1"));
    const b = buildAnswerChain(seededSchedule(SEED_A, 730, "v1"), inAnswerPool("v1"));
    expect(b.head).toBe(a.head);
    expect(b.links).toEqual(a.links);
    verifyAnswerChain(a); // walks forward exactly as AnswerChain.reveal would
  });

  it("gives a different seed a different chain", () => {
    expect(buildAnswerChain(seededSchedule(SEED_B, 30, "v2")).head).not.toBe(buildAnswerChain(seededSchedule(SEED_A, 30, "v2")).head);
  });

  it("draws distinct, claimable words, up to the whole pool", () => {
    const all = seededSchedule(SEED_A, ANSWER_POOL_V2.length, "v2");
    expect(new Set(all.map((e) => e.word)).size).toBe(ANSWER_POOL_V2.length);
    expect(all.every((e) => isWord(e.word))).toBe(true);
    expect(new Set(all.map((e) => e.salt)).size).toBe(ANSWER_POOL_V2.length);
    expect(() => seededSchedule(SEED_A, ANSWER_POOL_V1.length + 1, "v1")).toThrow();
    expect(() => seededSchedule(SEED_A, 0, "v2")).toThrow();
  });

  it("spreads day one across the dictionary (no obvious bias)", () => {
    const firsts = new Set<string>();
    for (let i = 0; i < 300; i++) firsts.add(seededSchedule(i.toString(16).padStart(64, "0"), 1, "v2")[0].word);
    expect(firsts.size).toBeGreaterThan(250); // 300 draws from 4,379 words rarely collide
  });

  it("refuses a seed that isn't 32 bytes of hex", () => {
    expect(() => parseSeed("abc")).toThrow();
    expect(() => parseSeed(`0x${"zz".repeat(32)}`)).toThrow();
    expect(parseSeed(SEED_A)).toHaveLength(32);
  });
});

describe("loadAnswerSchedule", () => {
  it("prefers the seed, with the day count from ANSWER_CHAIN_DAYS", () => {
    const s = loadAnswerSchedule({ ANSWER_CHAIN_SEED: SEED_A, ANSWER_CHAIN_DAYS: "3" }, () => {
      throw new Error("must not read a file when a seed is set");
    }, v1);
    expect(s.source).toBe("seed");
    expect(s.pool).toBe("v1");
    expect(s.links[0].commit).toBe("0x9db0e7881eff9ebf43590147b1d918f96bbb6d72516802325cdcc2c0bfe7c1e1");
  });

  it("treats an empty ANSWER_CHAIN_DAYS as unset (the whole pool the registry names)", () => {
    for (const [pool, days] of [[v1, 4584], [v2, 4379]] as const) {
      const fromEmpty = loadAnswerSchedule({ ANSWER_CHAIN_SEED: SEED_A, ANSWER_CHAIN_DAYS: "" }, undefined, pool);
      const fromDefault = loadAnswerSchedule({ ANSWER_CHAIN_SEED: SEED_A }, undefined, pool);
      expect(fromEmpty.links).toHaveLength(days);
      expect(fromEmpty.links[0].commit).toBe(fromDefault.links[0].commit);
    }
  });

  it("derives the chain from the registry's pool: the same seed under the wrong pool fails the onchain check", () => {
    const right = loadAnswerSchedule({ ANSWER_CHAIN_SEED: SEED_A, ANSWER_CHAIN_DAYS: "5" }, undefined, v2);
    const wrong = loadAnswerSchedule({ ANSWER_CHAIN_SEED: SEED_A, ANSWER_CHAIN_DAYS: "5" }, undefined, v1);
    expect(linkToReveal(right.links, 0, right.links[0].commit).day).toBe(1);
    expect(() => linkToReveal(wrong.links, 0, right.links[0].commit)).toThrow(/answerPool/);
  });

  it("by default draws every word in the pool exactly once, so a drawn word is never drawn again", () => {
    for (const pool of ["v1", "v2"] as const) {
      const words = seededSchedule(SEED_A, fullScheduleDays(pool), pool).map((e) => e.word);
      expect(new Set(words).size).toBe(words.length);
      expect([...words].sort()).toEqual([...ANSWER_POOLS[pool]].sort());
    }
  });

  it("keeps the first days of a shorter schedule when the same seed is lengthened", () => {
    // Why re-committing Sepolia's 730-day list at full length kept every planned answer: a partial
    // shuffle's first picks don't depend on how many days follow.
    const short = seededSchedule(SEED_A, 730, "v1");
    const full = seededSchedule(SEED_A, fullScheduleDays("v1"), "v1");
    expect(full.slice(0, 730)).toEqual(short);
  });

  it("falls back to the schedule file", () => {
    const built = buildAnswerChain(seededSchedule(SEED_B, 2, "v2"));
    const s = loadAnswerSchedule({ ANSWER_CHAIN_FILE: "x.secret.json" }, () => JSON.stringify({ schedule: built.links }), v2);
    expect(s.source).toBe("file");
    expect(s.pool).toBeNull();
    expect(s.links).toEqual(built.links);
  });
});

describe("linkToReveal", () => {
  const { links, head } = buildAnswerChain(seededSchedule(SEED_A, 5, "v2"));

  it("returns today's link when it matches the onchain commit", () => {
    expect(linkToReveal(links, 0, head).day).toBe(1);
    expect(linkToReveal(links, 2, links[2].commit.toUpperCase().replace("0X", "0x")).day).toBe(3);
  });

  it("stops a wrong schedule before anything is sent, without leaking the word", () => {
    const wrong = buildAnswerChain(seededSchedule(SEED_B, 5, "v2"));
    let msg = "";
    try {
      linkToReveal(wrong.links, 0, head);
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).toMatch(/does not match the chain/);
    expect(msg).not.toContain(wrong.links[0].word);
    expect(msg).not.toContain(wrong.links[0].salt);
  });

  it("says when the schedule is used up", () => {
    expect(() => linkToReveal(links, 5, "0x00")).toThrow(/exhausted/);
  });
});
