/**
 * A jackpot day whose word is held back (decisions.md #97; lib/sets/sealed): the game, the bot, and
 * the pictures never show the word until its set is released, and then show it with the set's name.
 * Rollovers stack. The admin counts the days that rolled over on a held word.
 *
 * Made-up words and sets only ("QQAAZ" is no dictionary word): no real held word is in this file.
 */
import { describe, it, expect } from "vitest";
import { STANDARD_FIELDS, GATE_HOURS_DEFAULT, PER_PLAYER_DEFAULT, type SetStatus, type WordSet } from "@/lib/sets/rules";
import { drawTimeOf, heldRollovers, isSecret, sealDraws } from "@/lib/sets/sealed";
import { HELD_DAY, dropNote } from "@/lib/sets/copy";
import { jackpotText } from "@/lib/telegramCommands";
import { recapPost } from "@/lib/telegramRecap";
import { TEST_DROP, pickRandomWords } from "@/lib/sets/testCollab";

const [W1, W2, W3, W4, W5] = ["QQAAZ", "QQABZ", "QQACZ", "QQADZ", "QQAEZ"];
const DAY = 20_400; // a UTC day number

function set(id: number, name: string, status: SetStatus, words: string[], over: Partial<WordSet> = {}): WordSet {
  return {
    id, name, status, revealAt: null, releaseAt: null, gateHours: GATE_HOURS_DEFAULT, perPlayerLimit: PER_PLAYER_DEFAULT, sort: id,
    revealedAt: null, releasedAt: null, gateUntil: null, releaseBlock: null, releaseRoot: null,
    words: words.map((word) => ({ word, headliner: false })), ...STANDARD_FIELDS, ...over,
  };
}

const released = new Date(drawTimeOf(DAY + 1).getTime() + 3_600_000); // the day after the second draw
const sets = [
  set(1, "Waiting", "draft", [W1]),
  set(2, "Kept", "draft", [W2], { type: "reserve" }),
  set(3, "Harvest", "released", [W3], { releasedAt: released }),
];

describe("sealDraws", () => {
  const draws = [
    { day: DAY + 3, word: W1, rolled: 40 }, // held now: hidden
    { day: DAY + 2, word: W2, rolled: 30 }, // a reserve's word: hidden the same way
    { day: DAY + 1, word: W3, rolled: 20 }, // held on its day, released since: shown, with the drop
    { day: DAY, word: W4, winner: "0xabc", amount: 10 }, // won: never sealed
    { day: DAY - 1, word: W5, rolled: 5 }, // never held
  ];
  const drawn = { [W1]: 5, [W2]: 4, [W3]: 3, [W4]: 2, [W5]: 1 };
  const now = new Date(released.getTime() + 60_000);

  it("hides a held word, a reserve's as much as a themed set's, and never says which", () => {
    const out = sealDraws(draws, drawn, sets, now);
    expect(out.draws?.[0]).toEqual({ day: DAY + 3, word: null, rolled: 40, held: true });
    expect(out.draws?.[1]).toEqual({ day: DAY + 2, word: null, rolled: 30, held: true });
    const text = JSON.stringify(out);
    expect(text).not.toContain(W1);
    expect(text).not.toContain(W2);
    expect(text).not.toContain("Waiting");
    expect(text).not.toContain("Kept");
  });
  it("shows the word once its set is released, with the set it came out in", () => {
    const out = sealDraws(draws, drawn, sets, now);
    expect(out.draws?.[2]).toEqual({ day: DAY + 1, word: W3, rolled: 20, drop: "Harvest" });
    expect(out.drawn?.[W3]).toBe(3);
  });
  it("before that release, the same day is hidden", () => {
    const out = sealDraws(draws, drawn, sets, new Date(released.getTime() - 1));
    expect(out.draws?.[2]).toEqual({ day: DAY + 1, word: null, rolled: 20, held: true });
    expect(out.drawn).not.toHaveProperty(W3);
  });
  it("never seals a won day or a word that was never held", () => {
    const out = sealDraws(draws, drawn, sets, now);
    expect(out.draws?.[3]).toEqual(draws[3]);
    expect(out.draws?.[4]).toEqual(draws[4]);
  });
  it("the list of drawn words leaves out every word held now", () => {
    const out = sealDraws(draws, drawn, sets, now);
    expect(Object.keys(out.drawn ?? {}).sort()).toEqual([W3, W4, W5].sort());
  });
  it("sets that can't be read hide every rolled-over word, and the drawn list is left out (unknown is never 'not held')", () => {
    const out = sealDraws(draws, drawn, null, now);
    expect(out.draws?.filter((d) => d.word).map((d) => d.word)).toEqual([W4]);
    expect(out.drawn).toBeUndefined();
  });
  it("a word somebody owns is never sealed: owned before it was put in a set, it stays public (Bugbot on #488)", () => {
    // W1 is held, but owned: its rolled-over day (it wasn't staked and awake) and its drawn mark show.
    const out = sealDraws(draws, drawn, sets, now, (w) => w === W1);
    expect(out.draws?.[0]).toEqual(draws[0]);
    expect(out.drawn?.[W1]).toBe(5);
    // And a WON day's word stays in the drawn list even when it is held now.
    const wonHeld = [{ day: DAY + 3, word: W1, winner: "0xabc", amount: 9 }];
    expect(sealDraws(wonHeld, { [W1]: 5 }, sets, now).drawn?.[W1]).toBe(5);
  });
  it("an owned word keeps its drop note once its set is released, and never names a set that isn't out (Bugbot on #488)", () => {
    // W3's set is released: the note shows whether or not somebody has claimed W3 since.
    expect(sealDraws(draws, drawn, sets, now, (w) => w === W3).draws?.[2]).toEqual({ day: DAY + 1, word: W3, rolled: 20, drop: "Harvest" });
    // W1's set is a draft: owned, the word shows, but its set's name never does.
    const out = sealDraws(draws, drawn, sets, now, (w) => w === W1);
    expect(out.draws?.[0]).toEqual(draws[0]);
    expect(JSON.stringify(out)).not.toContain("Waiting");
  });
  it("isSecret is the one rule for the game and the bot: held (or can't tell) and owned by nobody", () => {
    const nobody = () => false;
    expect(isSecret(W1, sets, now, nobody)).toBe(true);
    expect(isSecret(W1, sets, now, (w) => w === W1)).toBe(false);
    expect(isSecret(W5, sets, now, nobody)).toBe(false);
    expect(isSecret(W5, null, now, nobody)).toBe(true); // can't tell
  });
  it("rollovers stack: each held day keeps its own rolled pot, and nothing is merged or dropped", () => {
    const out = sealDraws(draws, drawn, sets, now);
    expect(out.draws?.map((d) => d.rolled ?? null)).toEqual([40, 30, 20, null, 5]);
  });
});

describe("the admin's counter", () => {
  it("counts the days that rolled over on a word held on its day, once each", () => {
    const rounds = [
      { day: DAY + 3, word: W1, won: false },
      { day: DAY + 2, word: W2, won: false },
      { day: DAY + 1, word: W3, won: false }, // held then
      { day: DAY + 5, word: W3, won: false }, // released by then (a schedule never repeats a word; this only tests the time)
      { day: DAY, word: W4, won: true },
      { day: DAY - 1, word: null, won: false },
    ];
    expect(heldRollovers(rounds, sets)).toBe(3);
  });
});

describe("the Sepolia test drop (npm run sets -- test-drop)", () => {
  it("picks n different words at random, sorted, from what it is given; null when there aren't enough", () => {
    const pool = [W1, W2, W3, W4, W5, W1];
    const out = pickRandomWords(pool, 3, () => 0);
    expect(out).toEqual([W1, W2, W3].sort());
    expect(new Set(pickRandomWords(pool, 5)!).size).toBe(5);
    expect(pickRandomWords(pool, 6)).toBeNull();
    expect(TEST_DROP).toEqual({ name: "Test drop", words: 5, headliners: 2 });
  });
});

describe("the copy", () => {
  it("names no word and no set", () => {
    expect(HELD_DAY).toBe("That day’s word is part of an upcoming themed set. The jackpot rolls over.");
    expect(dropNote("Harvest")).toBe("revealed at the Harvest drop");
  });
  it("the bot's /jackpot says the day's word is in an upcoming set, and names nothing", () => {
    const text = jackpotText({ pot: 1000, last: { word: null, winner: null, held: true }, lastDrawDay: DAY }, DAY * 86_400 + 7_200);
    expect(text).toContain("the word is part of an upcoming themed set, so nobody could hold it and the pot rolled over");
    expect(text).not.toMatch(/couldn.t be read/);
  });
  it("the daily recap says so too, with the pot it rolled into", () => {
    const post = recapPost({ draw: { word: null, winner: null, held: true }, pot: 1000, made: [], newTheme: null } as Parameters<typeof recapPost>[0]);
    expect(post.text).toContain("The secret word is part of an upcoming themed set, so nobody could hold it and the jackpot rolled over: it is now");
  });
});
