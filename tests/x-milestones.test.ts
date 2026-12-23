/**
 * Automated @lexigotchi milestone posts (`lib/xMilestones`, `app/_og/milestonePicture`,
 * `/api/cron/x-posts`):
 * - Pure threshold detection, priority ordering, burst-coalescing, and no-backfill guard.
 * - House copy rules across all 6 tracks (<= 280 weighted chars, no USD talk, no em dashes,
 *   no banned vocab, testnet footer on Sepolia).
 * - Real 1920x1080 PNG rendering via `drawMilestonePicture` (magic bytes + IHDR dimensions).
 * - Cron route guards: fails closed on DB mark unread or graphic render failure, claims superseded
 *   lower marks after a burst, and respects `X_MILESTONES=off`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  findCrossedMilestones,
  milestoneXPost,
  milestonePictureSpec,
  type MilestoneSnapshot,
} from "@/lib/xMilestones";
import { TESTNET_LINE, X_MAX, xLength } from "@/lib/xPosts";
import { drawMilestonePicture } from "@/app/_og/milestonePicture";

vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");

const marks = vi.hoisted(() => ({
  taken: new Set<string>(),
  hasNull: false,
  claimed: [] as string[],
  released: [] as string[],
}));

vi.mock("@/lib/db/reminderMarks", () => ({
  hasMark: async (_acct: string, kind: string, mark: string) => {
    if (kind === "reveal") return true; // skip daily reveal during milestone tests
    if (marks.hasNull) return null;
    return marks.taken.has(`${kind}:${mark}`);
  },
  claimMark: async (_acct: string, kind: string, mark: string) => {
    const k = `${kind}:${mark}`;
    if (marks.taken.has(k)) return "taken";
    marks.taken.add(k);
    marks.claimed.push(k);
    return "claimed";
  },
  releaseMark: async (_acct: string, kind: string, mark: string) => {
    const k = `${kind}:${mark}`;
    marks.taken.delete(k);
    marks.released.push(k);
  },
  markAgeSeconds: async () => undefined,
}));

vi.mock("@/lib/telegramAlerts", async (orig) => ({
  ...(await orig<typeof import("@/lib/telegramAlerts")>()),
  readAlertClaims: async () => [],
}));
vi.mock("@/lib/raritySoon", async (orig) => ({
  ...(await orig<typeof import("@/lib/raritySoon")>()),
  collabSoon: async () => ({ has: () => false, get: () => undefined }),
}));

const snapState = vi.hoisted(() => ({ current: null as MilestoneSnapshot | null }));
vi.mock("@/lib/xMilestoneRead", async (orig) => ({
  ...(await orig<typeof import("@/lib/xMilestoneRead")>()),
  readMilestoneSnapshot: async () => snapState.current,
}));

const picState = vi.hoisted(() => ({ fail: false, useReal: false }));
vi.mock("@/app/_og/milestonePicture", async (orig) => {
  const real = await orig<typeof import("@/app/_og/milestonePicture")>();
  return {
    ...real,
    drawMilestonePicture: async (spec: Parameters<typeof real.drawMilestonePicture>[0]) => {
      if (picState.fail) throw new Error("render boom");
      if (picState.useReal) return real.drawMilestonePicture(spec);
      return new Uint8Array([137, 80, 78, 71]).buffer;
    },
  };
});

const tf = vi.hoisted(() => ({
  uploads: [] as { name: string; alt: string }[],
  published: [] as { text: string; media: readonly string[]; reply?: string | null }[],
}));
vi.mock("@/lib/typefully", async (orig) => {
  const real = await orig<typeof import("@/lib/typefully")>();
  return {
    ...real,
    typefullyConfigured: () => true,
    listFailedAutoPosts: async () => [],
    uploadMedia: async (_buf: ArrayBuffer, name: string, alt: string) => {
      tf.uploads.push({ name, alt });
      return `media-${name}`;
    },
    publishPost: async (text: string, media: readonly string[] = [], _f?: unknown, _w?: number, reply?: { text: string } | null) => {
      tf.published.push({ text, media, reply: reply?.text });
      return { id: 42, url: "https://x.com/lexigotchi/status/42" };
    },
  };
});

vi.mock("@/lib/telegram", async (orig) => ({
  ...(await orig<typeof import("@/lib/telegram")>()),
  mayPostUnasked: () => true,
}));

const { GET } = await import("@/app/api/cron/x-posts/route");
const { liveClaimedWords } = await import("@/lib/xMilestoneRead");

beforeEach(() => {
  marks.taken.clear();
  marks.hasNull = false;
  marks.claimed.length = 0;
  marks.released.length = 0;
  snapState.current = null;
  picState.fail = false;
  picState.useReal = false;
  tf.uploads.length = 0;
  tf.published.length = 0;
  vi.stubEnv("X_POSTS", "");
  vi.stubEnv("X_MILESTONES", "");
  vi.stubEnv("CRON_SECRET", "test-secret");
});

describe("xMilestones pure ladder & copy", () => {
  it("coalesces bursts to the highest crossed threshold and never backfills lower thresholds", () => {
    const snap: MilestoneSnapshot = {
      packsOpened: 1_050,
      lettersMinted: 5_400,
      wordsClaimed: 12,
    };
    const c = findCrossedMilestones(snap, new Set());
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({
      track: "packs",
      mark: "packs:1000",
      threshold: 1_000,
      supersedes: ["packs:250", "packs:500"],
    });

    // If a higher threshold is already posted, lower thresholds must never backfill.
    expect(findCrossedMilestones({ packsOpened: 600, lettersMinted: 3_000, wordsClaimed: 10 }, new Set(["packs:1000"]))).toEqual([]);
  });

  it("orders live jackpot pot first so a payout never swallows it, then collector firsts and volume", () => {
    const snap: MilestoneSnapshot = {
      packsOpened: 300,
      lettersMinted: 1_550,
      wordsClaimed: 60,
      jackpotPot: 120_000_000,
      firstGildedWord: "CRANE",
      firstHoloWord: "OXBOW",
    };
    const found = findCrossedMilestones(snap, new Set());
    expect(found.map((f) => f.mark)).toEqual(["jackpot:100000000", "first:holo", "first:gilded", "packs:250", "words:50"]);
  });

  it("excludes dissolved words by tokenId (ignoring spoofed Dissolved.word) unless claimed again later", () => {
    const { liveWords } = liveClaimedWords(
      [
        { tokenId: 1n, word: "CRANE", blockNumber: 10n, logIndex: 0 },
        { tokenId: 2n, word: "FUNGI", blockNumber: 11n, logIndex: 0 },
        { tokenId: 1n, word: "CRANE", blockNumber: 20n, logIndex: 0 },
      ],
      [
        { tokenId: 1n, word: "CRANE", blockNumber: 15n, logIndex: 0 },
        // Spoofed caller-supplied word ("CRANE") on tokenId 2n must dissolve FUNGI, never CRANE
        { tokenId: 2n, word: "CRANE", blockNumber: 25n, logIndex: 0 },
      ],
    );
    expect([...liveWords]).toEqual(["CRANE"]);
  });

  it("keeps every track under 280 weighted chars and clean of house-rule violations", () => {
    const snap: MilestoneSnapshot = {
      packsOpened: 25_400,
      lettersMinted: 130_000,
      wordsClaimed: 1_020,
      openWords: 3_341,
      wordBurned: 1_200_000_000,
      jackpotPot: 250_000_000,
      firstGildedWord: "CRANE",
      firstHoloWord: "OXBOW",
    };
    const all = findCrossedMilestones(snap, new Set());
    expect(all).toHaveLength(6);

    for (const testnet of [false, true]) {
      for (const m of all) {
        const { text, spec } = milestoneXPost(m, snap, testnet);
        expect(xLength(text), `${m.mark} (${testnet})`).toBeLessThanOrEqual(X_MAX);
        expect(text).not.toContain("—");
        expect(text).not.toMatch(/\$\d/);
        expect(text).not.toMatch(/\b(yield|fed|NFT|scene|lottery|ticket|drawn)\b/i);
        expect(spec.alt.length).toBeGreaterThan(20);
        if (testnet) {
          expect(text).toContain(TESTNET_LINE);
          expect(text).not.toMatch(/\bon Base\b(?! Sepolia)/i);
          expect(spec.alt).not.toMatch(/\bon Base\b(?! Sepolia)/i);
        } else {
          expect(text).not.toContain(TESTNET_LINE);
        }
      }
    }
  });
});

describe("drawMilestonePicture real PNG render", () => {
  it("renders a valid 1920x1080 PNG for the Broadside graphic", async () => {
    picState.useReal = true;
    const snap: MilestoneSnapshot = {
      packsOpened: 254,
      lettersMinted: 1_285,
      wordsClaimed: 52,
      openWords: 3_341,
      wordBurned: 112_400_000,
      jackpotPot: 108_500_000,
    };
    const spec = milestonePictureSpec(
      { track: "packs", mark: "packs:250", threshold: 250, supersedes: [] },
      snap,
      false,
    );
    const bytes = new Uint8Array(await drawMilestonePicture(spec));
    // PNG magic bytes: 89 50 4E 47
    expect([...bytes.slice(0, 4)]).toEqual([137, 80, 78, 71]);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(16)).toBe(1920);
    expect(view.getUint32(20)).toBe(1080);
  }, 15_000);
});

describe("/api/cron/x-posts milestone integration", () => {
  const callCron = () =>
    GET(new Request("https://lexigotchi.fun/api/cron/x-posts", { headers: { authorization: "Bearer test-secret" } }));

  it("posts the highest crossed milestone with its graphic + self-reply, and claims superseded lower marks", async () => {
    snapState.current = {
      packsOpened: 1_020,
      lettersMinted: 5_200,
      wordsClaimed: 55,
      openWords: 3_341,
    };
    const res = await callCron();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, milestone: "packs:1000" });
    expect(tf.uploads).toHaveLength(1);
    expect(tf.uploads[0].name).toBe("milestone-packs-1000.png");
    expect(tf.published).toHaveLength(1);
    expect(tf.published[0].text).toContain("1,000+ PACKS RIPPED");
    expect(tf.published[0].media).toEqual(["media-milestone-packs-1000.png"]);
    expect(tf.published[0].reply).toContain("/play");
    // Superseded lower marks claimed so they never backfill
    expect(marks.taken.has("milestone:packs:250")).toBe(true);
    expect(marks.taken.has("milestone:packs:500")).toBe(true);
    expect(marks.taken.has("milestone:packs:1000")).toBe(true);

    // Second run picks the next unposted track (words:50), spacing out posts cleanly
    const res2 = await callCron();
    const body2 = await res2.json();
    expect(body2).toMatchObject({ ok: true, milestone: "words:50" });
  });

  it("fails closed without posting plain text when the milestone graphic fails to draw", async () => {
    snapState.current = { packsOpened: 260, lettersMinted: 1_300, wordsClaimed: 10 };
    picState.fail = true;
    const res = await callCron();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, milestone: "picture_failed" });
    expect(tf.published).toHaveLength(0);
    expect(marks.claimed).toHaveLength(0);
  });

  it("fails closed when reminder_marks cannot be read and respects X_MILESTONES=off", async () => {
    snapState.current = { packsOpened: 260, lettersMinted: 1_300, wordsClaimed: 10 };
    marks.hasNull = true;
    const res1 = await callCron();
    expect(await res1.json()).toMatchObject({ ok: true, milestone: "marks_unread" });
    expect(tf.published).toHaveLength(0);

    marks.hasNull = false;
    vi.stubEnv("X_MILESTONES", "off");
    const res2 = await callCron();
    expect(await res2.json()).toMatchObject({ ok: true, milestone: "off" });
    expect(tf.published).toHaveLength(0);
  });
});
