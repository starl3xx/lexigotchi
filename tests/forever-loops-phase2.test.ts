import { describe, expect, it } from "vitest";
import {
  POLL_CLOSED_WINDOW_MS,
  countCanonicalVotes,
  formatPollTimeLeft,
  isPollOpen,
  isPollVisible,
  tallyPoll,
  validatePollInput,
  type PollRecord,
} from "@/lib/polls";
import { DEMAND_MIN_PROFILES, aggregateLetterDemand, demandLabel } from "@/lib/market/demand";
import {
  computeMilestoneProgress,
  parseTableMilestone,
  tableMilestoneKey,
  validateTableMilestone,
} from "@/lib/tableMilestone";

const NOW = Date.UTC(2026, 11, 20, 12, 0, 0);

describe("player polls (lib/polls)", () => {
  it("validates poll input cleanly", () => {
    const ok = validatePollInput(
      {
        title: "  Next week's   bounty theme? ",
        kind: "bounty",
        options: ["Bookends", "Double letters", "Palindromes"],
        durationHours: 48,
      },
      NOW,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value.title).toBe("Next week's bounty theme?");
      expect(ok.value.kind).toBe("bounty");
      expect(ok.value.options).toEqual(["Bookends", "Double letters", "Palindromes"]);
      expect(ok.value.closesAt.getTime()).toBe(NOW + 48 * 3_600_000);
    }

    expect(validatePollInput({ title: "Hi", kind: "bounty", options: ["A", "B"], durationHours: 24 }, NOW).ok).toBe(false);
    expect(validatePollInput({ title: "Valid title", kind: "bounty", options: ["Only one"], durationHours: 24 }, NOW).ok).toBe(false);
    expect(validatePollInput({ title: "Valid title", kind: "bounty", options: ["A", "a"], durationHours: 24 }, NOW).ok).toBe(false);
    expect(
      validatePollInput({ title: "Valid title", kind: "bounty", options: ["A", "B", "C", "D", "E"], durationHours: 24 }, NOW).ok,
    ).toBe(false);
    expect(
      validatePollInput({ title: "Valid title", kind: "bounty", options: ["A", "B"], closesAt: new Date(NOW - 1_000).toISOString() }, NOW).ok,
    ).toBe(false);
    expect(validatePollInput({ title: "Valid title", kind: "bounty", options: ["A", "B"], durationHours: 24 * 35 }, NOW).ok).toBe(false);
  });

  it("tracks open state and the 48-hour post-close visibility window", () => {
    const openPoll: PollRecord = {
      id: 1,
      title: "Next card face?",
      kind: "face",
      options: ["Lighthouse", "Library"],
      closesAt: new Date(NOW + 3_600_000).toISOString(),
      closedAt: null,
      createdAt: new Date(NOW - 3_600_000).toISOString(),
    };
    expect(isPollOpen(openPoll, NOW)).toBe(true);
    expect(isPollVisible(openPoll, NOW)).toBe(true);

    const closedRecently: PollRecord = {
      ...openPoll,
      closesAt: new Date(NOW - 24 * 3_600_000).toISOString(),
    };
    expect(isPollOpen(closedRecently, NOW)).toBe(false);
    expect(isPollVisible(closedRecently, NOW)).toBe(true);

    const closedExpired: PollRecord = {
      ...openPoll,
      closesAt: new Date(NOW - POLL_CLOSED_WINDOW_MS - 1_000).toISOString(),
    };
    expect(isPollOpen(closedExpired, NOW)).toBe(false);
    expect(isPollVisible(closedExpired, NOW)).toBe(false);

    // Early close overrides a far-future scheduled closesAt
    const closedEarlyExpired: PollRecord = {
      ...openPoll,
      closesAt: new Date(NOW + 7 * 86_400_000).toISOString(),
      closedAt: new Date(NOW - POLL_CLOSED_WINDOW_MS - 60_000).toISOString(),
    };
    expect(isPollOpen(closedEarlyExpired, NOW)).toBe(false);
    expect(isPollVisible(closedEarlyExpired, NOW)).toBe(false);
  });

  it("tallies percentages, handles ties fairly, and collapses linked-wallet votes", () => {
    const links: Record<string, string> = {
      "0xbbb": "0xaaa",
    };
    const accountOf = (a: string) => links[a.toLowerCase()] ?? a.toLowerCase();

    const { counts, byAccount } = countCanonicalVotes(
      [
        { account: "0xaaa", optionIdx: 0, votedAt: new Date(NOW - 10_000) },
        // Secondary wallet linked to 0xaaa voted later -> replaces 0xaaa's earlier vote (still 1 vote total)
        { account: "0xbbb", optionIdx: 1, votedAt: new Date(NOW - 5_000) },
        { account: "0xccc", optionIdx: 0, votedAt: new Date(NOW - 3_000) },
      ],
      2,
      accountOf,
    );
    expect(counts).toEqual([1, 1]);
    expect(byAccount.get("0xaaa")).toBe(1);
    expect(byAccount.get("0xccc")).toBe(0);

    const closedPoll: PollRecord = {
      id: 7,
      title: "Tie test",
      kind: "game",
      options: ["Alpha", "Beta"],
      closesAt: new Date(NOW - 1_000).toISOString(),
      closedAt: null,
      createdAt: new Date(NOW - 10_000).toISOString(),
    };
    const tied = tallyPoll(closedPoll, counts, 1, NOW);
    expect(tied.totalVotes).toBe(2);
    expect(tied.options.map((o) => o.pct)).toEqual([50, 50]);
    expect(tied.winnerIndices).toEqual([0, 1]);
    expect(tied.myVote).toBe(1);

    expect(formatPollTimeLeft(new Date(NOW + 26 * 3_600_000).toISOString(), NOW)).toBe("1d 2h left");
    expect(formatPollTimeLeft(new Date(NOW + 45 * 60_000).toISOString(), NOW)).toBe("45m left");
    expect(formatPollTimeLeft(new Date(NOW - 1_000).toISOString(), NOW)).toBe("Closed");
  });
});

describe("anonymous letter demand (lib/market/demand)", () => {
  it("enforces the >= 2 distinct profiles privacy floor and skips taken words", () => {
    const links: Record<string, string> = { "0x2": "0x1" };
    const accountOf = (a: string) => links[a.toLowerCase()] ?? a.toLowerCase();

    const counts = aggregateLetterDemand({
      swapRows: [
        { maker: "0x1", wantId: 25 }, // z
        { maker: "0x3", wantId: 51 }, // Z (same letter z)
      ],
      wishRows: [
        // Same profile via linked wallets wishing two words with Q -> still only 1 profile -> hidden (0)!
        { profile: "0x1", word: "QUILT" },
        { profile: "0x2", word: "QUART" },
        // Two distinct profiles wishing unclaimed words with X -> shown (2)!
        { profile: "0x1", word: "VIXEN" },
        { profile: "0x4", word: "PIXEL" },
        // Taken word with J -> skipped!
        { profile: "0x1", word: "JAZZY" },
        { profile: "0x4", word: "JAZZY" },
      ],
      takenWords: new Set(["JAZZY"]),
      accountOf,
    });

    expect(counts).toHaveLength(26);
    expect(counts[25]).toBe(2); // z from two swap makers
    expect(counts[16]).toBe(0); // q wanted by only 1 canonical profile -> hidden
    expect(counts[23]).toBe(2); // x wanted by 0x1 and 0x4
    expect(counts[9]).toBe(0); // j only appeared in taken word JAZZY -> skipped
    expect(demandLabel(0)).toBeNull();
    expect(demandLabel(DEMAND_MIN_PROFILES - 1)).toBeNull();
    expect(demandLabel(DEMAND_MIN_PROFILES)).toBe("2 looking");
  });
});

describe("community table milestones (lib/tableMilestone)", () => {
  it("isolates keys per chain and validates config strictly", () => {
    expect(tableMilestoneKey(84532)).toBe("table.milestone:84532");
    expect(tableMilestoneKey(8453)).toBe("table.milestone:8453");

    // Disabled config allows blank draft strings
    expect(validateTableMilestone({ enabled: false, title: "", targetWords: 250, rewardText: "" }).ok).toBe(true);
    // Enabled config requires title and reward
    expect(validateTableMilestone({ enabled: true, title: "", targetWords: 250, rewardText: "Free card face" }).ok).toBe(false);
    expect(validateTableMilestone({ enabled: true, title: "Opening Week", targetWords: 250, rewardText: "" }).ok).toBe(false);
    expect(validateTableMilestone({ enabled: true, title: "Opening Week", targetWords: 0, rewardText: "Free card face" }).ok).toBe(false);

    const ok = validateTableMilestone({
      enabled: true,
      title: "Opening Week: 250 words",
      targetWords: 250,
      rewardText: "Commemorative card face for every word holder",
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(parseTableMilestone(ok.config)).toEqual(ok.config);
    }
  });

  it("computes clamped progress and reached state", () => {
    expect(computeMilestoneProgress({ targetWords: 250 }, 0)).toEqual({
      current: 0,
      target: 250,
      pct: 0,
      reached: false,
      remaining: 250,
    });
    expect(computeMilestoneProgress({ targetWords: 250 }, 125)).toEqual({
      current: 125,
      target: 250,
      pct: 50,
      reached: false,
      remaining: 125,
    });
    expect(computeMilestoneProgress({ targetWords: 250 }, 310)).toEqual({
      current: 310,
      target: 250,
      pct: 100,
      reached: true,
      remaining: 0,
    });
  });
});
