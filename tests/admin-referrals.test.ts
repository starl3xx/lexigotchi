// @vitest-environment jsdom
/**
 * Admin referrals rollup (lib/admin/playerReferrals.ts), optional `?ref=` wallet sighting parsing
 * (lib/sightings.ts), and cross-route first-touch `?ref=` capture (lib/referrals.ts).
 */
import { describe, it, expect, beforeEach } from "vitest";
import { buildPlayerRows, emptyActivity, groupPlayers, type PlayerGroup, type PlayerInputs } from "@/lib/admin/playerRows";
import { buildReferrals, summarizeReferralLinks } from "@/lib/admin/playerReferrals";
import { parseSighting } from "@/lib/sightings";
import { captureRefFromUrl, readPendingRef, REF_STORAGE_KEY, storePendingRef } from "@/lib/referrals";

const REF_TEAM = "0x0000000000000000000000000000000000000001";
const REF_ALICE = "0x0000000000000000000000000000000000000002";
const INV_STAKED = "0x00000000000000000000000000000000000000a1";
const INV_LETTERS = "0x00000000000000000000000000000000000000a2";
const INV_CONNECTED = "0x00000000000000000000000000000000000000a3";
const INV_LINKED_ALT = "0x00000000000000000000000000000000000000a4";
const INV_TEAM_TEST = "0x00000000000000000000000000000000000000a5";

const OPEN = Date.UTC(2026, 11, 23, 18, 0);
const T1 = new Date(OPEN + 3_600_000).toISOString();
const T2 = new Date(OPEN + 7_200_000).toISOString();
const T3 = new Date(OPEN + 10_800_000).toISOString();
const PRE_OPEN = new Date(OPEN - 86_400_000).toISOString();

function makePlayers(accountOf: (a: string) => string = (a) => a): PlayerGroup[] {
  const chain = new Map([
    [INV_STAKED, { ...emptyActivity(OPEN + 3_700_000), packs: 1, reveals: 1, claims: 1, rolls: 2, rollWins: 1, stakes: 1, feeds: 2 }],
    [INV_LETTERS, { ...emptyActivity(OPEN + 7_300_000), dailies: 1, reveals: 1 }],
  ]);
  const base: PlayerInputs = {
    operators: new Set([REF_TEAM, INV_TEAM_TEST]),
    contracts: new Set(),
    sightings: [
      { address: INV_STAKED, firstSeenAt: OPEN + 3_600_000, lastSeenAt: OPEN + 9_000_000, daysSeen: 2, firstVia: "web", lastVia: "web", fid: null },
      { address: INV_LETTERS, firstSeenAt: OPEN + 7_200_000, lastSeenAt: OPEN + 7_400_000, daysSeen: 1, firstVia: "farcaster", lastVia: "farcaster", fid: 55 },
      { address: INV_CONNECTED, firstSeenAt: OPEN + 10_800_000, lastSeenAt: OPEN + 10_800_000, daysSeen: 1, firstVia: "web", lastVia: "web", fid: null },
    ],
    chain,
    holdings: {
      letters: { [INV_LETTERS]: { lower: 1, upper: 0 } },
      words: [{ owner: INV_STAKED, staked: true }],
    },
    profiles: [],
    pushBrowsers: new Map(),
    listings: new Map(),
    accountOf,
    faces: {
      [REF_TEAM]: { username: "starl3xx", pfpUrl: null, source: "x" },
      [REF_ALICE]: { username: "alice", pfpUrl: null, source: "farcaster" },
      [INV_STAKED]: { username: "wordfan", pfpUrl: null, source: "x" },
    },
  };
  return groupPlayers(buildPlayerRows(base));
}

describe("buildReferrals and summarizeReferralLinks", () => {
  it("joins verified and connect-only referrals with each invitee's in-game progress", () => {
    const players = makePlayers();
    const res = buildReferrals({
      players,
      verified: [
        { referrer: REF_TEAM, invitee: INV_STAKED, via: "starl3xx", claimedAt: T1 },
      ],
      sightings: [
        { referrer: REF_TEAM, invitee: INV_LETTERS, via: "starl3xx", seenAt: T2 },
        { referrer: REF_ALICE, invitee: INV_CONNECTED, via: "alice", seenAt: T3 },
      ],
      accountOf: (a) => a,
      faces: {
        [REF_TEAM]: { username: "starl3xx", pfpUrl: null },
        [REF_ALICE]: { username: "alice", pfpUrl: null },
      },
      operators: new Set([REF_TEAM, INV_TEAM_TEST]),
      since: OPEN,
    });

    expect(res.known).toBe(true);
    expect(res.rows.map((r) => r.invitee)).toEqual([INV_CONNECTED, INV_LETTERS, INV_STAKED]);

    const staked = res.rows.find((r) => r.invitee === INV_STAKED)!;
    expect(staked).toMatchObject({
      status: "verified",
      stage: "staked",
      active: true,
      referrerOperator: true,
      inviteeOperator: false,
      referrerName: "starl3xx",
      inviteeName: "wordfan",
      packs: 1,
      claims: 1,
      stakes: 1,
      feeds: 2,
    });

    const letters = res.rows.find((r) => r.invitee === INV_LETTERS)!;
    expect(letters).toMatchObject({
      status: "seen",
      stage: "letters",
      active: true,
      dailies: 1,
      holds: { letters: 1, upper: 0, words: 0, staked: 0 },
    });

    const connected = res.rows.find((r) => r.invitee === INV_CONNECTED)!;
    expect(connected).toMatchObject({
      status: "seen",
      stage: "connected",
      active: false,
      referrerName: "alice",
    });

    const { links, totals } = summarizeReferralLinks(res.rows);
    expect(totals).toEqual({
      linksUsed: 2,
      total: 3,
      verified: 1,
      seenOnly: 2,
      active: 2,
      gotLetters: 2,
      claimedWord: 1,
      staked: 1,
    });
    expect(links[0]).toMatchObject({
      via: "starl3xx",
      referrer: REF_TEAM,
      total: 2,
      verified: 1,
      seenOnly: 1,
      active: 2,
      claimedWord: 1,
      staked: 1,
    });
    expect(links[1]).toMatchObject({
      via: "alice",
      referrer: REF_ALICE,
      total: 1,
      verified: 0,
      seenOnly: 1,
      active: 0,
    });
  });

  it("prefers verified over connect-only for the same canonical account and drops self-referrals", () => {
    // INV_LINKED_ALT is linked into INV_STAKED; INV_TEAM_TEST is linked into REF_TEAM.
    const accountOf = (a: string) => {
      if (a === INV_LINKED_ALT) return INV_STAKED;
      if (a === INV_TEAM_TEST) return REF_TEAM;
      return a;
    };
    const res = buildReferrals({
      players: makePlayers(accountOf),
      verified: [
        { referrer: REF_TEAM, invitee: INV_STAKED, via: "starl3xx", claimedAt: T2 },
        // Pre-opening row is dropped when `since` is set.
        { referrer: REF_ALICE, invitee: INV_CONNECTED, via: "alice", claimedAt: PRE_OPEN },
      ],
      sightings: [
        // Earlier connect sighting on a linked alt wallet must still yield to the verified row.
        { referrer: REF_ALICE, invitee: INV_LINKED_ALT, via: "alice", seenAt: T1 },
        // Linked self-referral must be dropped.
        { referrer: REF_TEAM, invitee: INV_TEAM_TEST, via: "starl3xx", seenAt: T3 },
      ],
      accountOf,
      faces: {},
      operators: new Set([REF_TEAM]),
      since: OPEN,
    });

    expect(res.rows).toHaveLength(1);
    expect(res.rows[0]).toMatchObject({
      invitee: INV_STAKED,
      referrer: REF_TEAM,
      via: "starl3xx",
      status: "verified",
    });
  });

  it("reports known: false when either database read failed", () => {
    const res = buildReferrals({
      players: [],
      verified: null,
      sightings: [],
      accountOf: (a) => a,
      faces: {},
      operators: new Set(),
      since: null,
    });
    expect(res).toEqual({ known: false, rows: [] });
  });
});

describe("parseSighting optional ref", () => {
  it("accepts and normalizes a valid ref slug while omitting ref when absent or invalid", () => {
    expect(parseSighting({ address: INV_STAKED, via: "web", ref: "@Starl3xx" })).toEqual({
      address: INV_STAKED,
      via: "web",
      ref: "starl3xx",
    });
    expect(parseSighting({ address: INV_STAKED, via: "web", ref: "bad slug!" })).toEqual({
      address: INV_STAKED,
      via: "web",
    });
    expect(parseSighting({ address: INV_STAKED, via: "farcaster" })).toEqual({
      address: INV_STAKED,
      via: "farcaster",
    });
  });
});

describe("cross-page ?ref= capture", () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("captures ?ref= on /, strips only ref from the URL, and preserves first-touch", () => {
    window.history.replaceState(null, "", "/?ref=Starl3xx&utm_source=x#try-a-pack");
    expect(readPendingRef()).toBe("starl3xx");
    expect(captureRefFromUrl()).toBe("starl3xx");
    expect(sessionStorage.getItem(REF_STORAGE_KEY)).toBe("starl3xx");
    expect(window.location.pathname + window.location.search + window.location.hash).toBe("/?utm_source=x#try-a-pack");

    // A later referral link in the same tab never overwrites the first-touch referrer.
    window.history.replaceState(null, "", "/s/CRANE?ref=alice");
    expect(captureRefFromUrl()).toBe("starl3xx");
    expect(storePendingRef("bob")).toBe("starl3xx");
    expect(window.location.pathname + window.location.search).toBe("/s/CRANE");
  });
});
