import { describe, expect, it } from "vitest";
import { nextFaceMilestoneNudge, nextHoloMilestoneNudge, pickPackNearMiss } from "@/lib/nearMiss";
import { computeWelcomeBack, WELCOME_BACK_DAYS } from "@/lib/welcomeBack";
import { askLetterPostText, askLetterXText } from "@/lib/showcase";
import { NO_COLLAB, tierWith } from "@/lib/rarity";

const zeros = () => Array.from({ length: 26 }, () => 0);
const bagOf = (letters: string) => {
  const lower = zeros();
  for (const ch of letters.toUpperCase()) {
    const i = ch.charCodeAt(0) - 65;
    if (i >= 0 && i < 26) lower[i]++;
  }
  return { lower, upper: zeros() };
};

describe("Forever Loops Phase 1: Near-Miss (#1)", () => {
  it("picks the highest-priority 1-letter-away word (wished > touched by pull > rarest)", () => {
    // Player holds M, A, I, C (1 away from MAGIC needing G) and C, R, A, N (1 away from CRANE needing E)
    const bag = bagOf("MAICRN");
    const tierOf = (w: string) => tierWith(w, NO_COLLAB);

    // Pulled 'M' -> MAGIC is touched by pull and rarer than CRANE
    const picked = pickPackNearMiss({
      here: bag,
      all: bag,
      unclaimed: ["CRANE", "MAGIC"],
      pulledLetters: [12], // 'M'
      tierOf,
    });
    expect(picked?.word).toBe("MAGIC");
    expect(picked?.missingLetter).toBe("g");
    expect(picked?.touchedByPull).toBe(true);

    // If CRANE is wished, it wins even though MAGIC is rarer and touched
    const wishedPick = pickPackNearMiss({
      here: bag,
      all: bag,
      unclaimed: ["CRANE", "MAGIC"],
      pulledLetters: [12],
      tierOf,
      wished: new Set(["CRANE"]),
    });
    expect(wishedPick?.word).toBe("CRANE");
    expect(wishedPick?.missingLetter).toBe("e");
    expect(wishedPick?.wished).toBe(true);
  });

  it("ignores words where the missing letter is held in another wallet", () => {
    const here = bagOf("MAIC");
    const all = bagOf("MAICG"); // G is in another wallet -> it's a move, not a Market buy
    const picked = pickPackNearMiss({
      here,
      all,
      unclaimed: ["MAGIC"],
      pulledLetters: [12],
      tierOf: (w) => tierWith(w, NO_COLLAB),
    });
    expect(picked).toBeNull();
  });

  it("returns face-unlock nudges only when 1 word away (2->3, 4->5, 9->10)", () => {
    expect(nextFaceMilestoneNudge(0)).toBeNull();
    expect(nextFaceMilestoneNudge(1)).toBeNull();
    expect(nextFaceMilestoneNudge(2)?.target).toBe(3);
    expect(nextFaceMilestoneNudge(3)).toBeNull();
    expect(nextFaceMilestoneNudge(4)?.target).toBe(5);
    expect(nextFaceMilestoneNudge(8)).toBeNull();
    expect(nextFaceMilestoneNudge(9)?.target).toBe(10);
    expect(nextFaceMilestoneNudge(10)).toBeNull();
  });

  it("returns a Holographic nudge for the rarest connected-wallet Gilded 4 word not listed for sale", () => {
    const tierOf = (w: string) => tierWith(w, NO_COLLAB);
    const res = nextHoloMilestoneNudge(
      [
        { word: "CRANE", mine: true, prestigeLevel: 4 },
        { word: "QUILL", mine: true, prestigeLevel: 4 },
        { word: "FIZZY", mine: false, prestigeLevel: 4 }, // other wallet
        { word: "MAGIC", mine: true, prestigeLevel: 5 }, // already Holographic
      ],
      tierOf,
    );
    expect(res?.word).toBe("QUILL");

    const listed = nextHoloMilestoneNudge(
      [{ word: "QUILL", mine: true, prestigeLevel: 4 }],
      tierOf,
      new Set(["QUILL"]),
    );
    expect(listed).toBeNull();
  });
});

describe("Forever Loops Phase 1: Safe Return (#2)", () => {
  const DAY = 86_400_000;
  const now = Date.UTC(2026, 11, 28, 12, 0, 0);
  const todayUtc = Math.floor(now / DAY);

  it("stays hidden for active players away fewer than 3 days with no asleep words", () => {
    const res = computeWelcomeBack({
      lastSeenAt: now - (WELCOME_BACK_DAYS - 1) * DAY,
      now,
      hasActivity: true,
      words: [{ word: "CRANE", mine: true, staked: true, daysUnfed: 1 }],
      tierOf: (w) => tierWith(w, NO_COLLAB),
    });
    expect(res).toBeNull();
  });

  it("triggers after 3+ days away or when staked words fell asleep, picking the rarest asleep word first", () => {
    const tierOf = (w: string) => tierWith(w, NO_COLLAB);
    const res = computeWelcomeBack({
      lastSeenAt: now - 5 * DAY,
      now,
      hasActivity: true,
      words: [
        { word: "CRANE", mine: true, staked: true, daysUnfed: 4 },
        { word: "QUILL", mine: true, staked: true, daysUnfed: 5 },
      ],
      days: [
        { day: todayUtc - 1, word: "MOTEL", rolled: 100 },
        { day: todayUtc - 2, word: "GRAPE", winner: "0x123", amount: 50 },
        { day: todayUtc - 10, word: "OLDIE", rolled: 10 }, // outside away window
      ],
      tierOf,
    });
    expect(res).not.toBeNull();
    expect(res!.awayDays).toBe(5);
    expect(res!.returnedAfterAbsence).toBe(true);
    expect(res!.drawsWhileAway).toBe(2);
    expect(res!.rolledWhileAway).toBe(1);
    expect(res!.leadWord).toBe("QUILL");
    expect(res!.asleepWords).toEqual(["QUILL", "CRANE"]);
  });

  it("does not claim absence when a player visited recently even if a word is asleep, and marks fresh browsers cleanly", () => {
    const tierOf = (w: string) => tierWith(w, NO_COLLAB);
    // Visited yesterday -> no welcome-back card even though a word is asleep
    expect(
      computeWelcomeBack({
        lastSeenAt: now - 1 * DAY,
        now,
        hasActivity: true,
        words: [{ word: "QUILL", mine: true, staked: true, daysUnfed: 5 }],
        tierOf,
      }),
    ).toBeNull();

    // Fresh browser (lastSeenAt null) with asleep words -> shows card without claiming absence days
    const fresh = computeWelcomeBack({
      lastSeenAt: null,
      now,
      hasActivity: true,
      words: [{ word: "QUILL", mine: true, staked: true, daysUnfed: 5 }],
      tierOf,
    });
    expect(fresh).not.toBeNull();
    expect(fresh!.returnedAfterAbsence).toBe(false);
    expect(fresh!.awayDays).toBe(0);
    expect(fresh!.leadWord).toBe("QUILL");
  });

  it("never greets brand-new empty accounts", () => {
    expect(
      computeWelcomeBack({
        lastSeenAt: now - 10 * DAY,
        now,
        hasActivity: false,
        words: [],
        tierOf: (w) => tierWith(w, NO_COLLAB),
      }),
    ).toBeNull();
  });
});

describe("Forever Loops Phase 1: Ask-for-Letter Share (#4A)", () => {
  it("tags @lexigotchi on X and omits it on Farcaster, with proper a/an articles", () => {
    const xText = askLetterXText("QUILL", "q", "Legendary");
    const fcText = askLetterPostText("QUILL", "q", "Legendary");
    expect(xText).toContain("@lexigotchi");
    expect(xText).toContain("a q");
    expect(fcText).not.toContain("@lexigotchi");
    expect(fcText).toContain("Lexigotchi");

    expect(askLetterXText("FIZZY", "f", "Mythic")).toContain("an f");
  });
});
