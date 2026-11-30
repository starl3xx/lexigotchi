/**
 * The jackpot's past days (lib/jackpotDraws): each day's word paired with its own result, newest
 * first, and the one rule for whether today's word is out yet. The Jackpot page lists them; the
 * Telegram bot says the latest (tests/telegram-commands.test.ts holds its wording).
 */
import { describe, expect, it } from "vitest";
import { drawState, drawsOf, type DrawLog } from "@/lib/jackpotDraws";
import { tokenIdOf } from "@/lib/onchain/tokenId";

const WEI = 10n ** 18n;
const rolled = (block: bigint, tx: string, word: string, day: number, pot: bigint): DrawLog => ({ blockNumber: block, logIndex: 1, transactionHash: tx, day, tokenId: tokenIdOf(word), potBalance: pot * WEI });
const won = (block: bigint, tx: string, word: string, day: number, winner: string, amount: bigint): DrawLog => ({ blockNumber: block, logIndex: 1, transactionHash: tx, day, tokenId: tokenIdOf(word), winner, amount: amount * WEI });

describe("the past days", () => {
  const draws = [
    rolled(10n, "0xa", "FETUS", 20783, 100n),
    won(30n, "0xc", "SHINE", 20785, "0xWinner", 140n),
    rolled(20n, "0xb", "OUTER", 20784, 120n),
  ];
  const reveals = [
    { transactionHash: "0xA", word: "FETUS" },
    { transactionHash: "0xb", word: "OUTER" },
    { transactionHash: "0xc", word: "SHINE" },
  ];

  it("lists them newest first, by the chain's order, each with its own day", () => {
    expect(drawsOf(draws, reveals).map((d) => [d.day, d.word])).toEqual([
      [20785, "SHINE"],
      [20784, "OUTER"],
      [20783, "FETUS"],
    ]);
  });

  it("says who held the word and what they were paid, or what rolled over, never both", () => {
    const [shine, outer] = drawsOf(draws, reveals);
    expect(shine).toEqual({ day: 20785, word: "SHINE", winner: "0xWinner", amount: 140n * WEI, rolled: null });
    expect(outer).toEqual({ day: 20784, word: "OUTER", winner: null, amount: null, rolled: 120n * WEI });
  });

  it("names a word only from the reveal in the result's own transaction, and only if it hashes to the result", () => {
    // no reveal at all, a reveal in the same transaction of another word, the right word in another transaction
    expect(drawsOf([rolled(1n, "0xc", "CRANE", 1, 1n)], [])[0].word).toBeNull();
    expect(drawsOf([rolled(1n, "0xc", "CRANE", 1, 1n)], [{ transactionHash: "0xc", word: "ABOUT" }])[0].word).toBeNull();
    expect(drawsOf([rolled(1n, "0xc", "CRANE", 1, 1n)], [{ transactionHash: "0xd", word: "CRANE" }])[0].word).toBeNull();
    // the result is still listed: its day happened, and its word is unknown
    expect(drawsOf([rolled(1n, "0xc", "CRANE", 1, 1n)], [])).toHaveLength(1);
  });

  it("has no days when there has never been a result, whatever was revealed", () => {
    expect(drawsOf([], [{ transactionHash: "0xa", word: "CRANE" }])).toEqual([]);
  });

  it("leaves the day unknown when the read names none (the bot's read)", () => {
    const { day: _day, ...noDay } = rolled(1n, "0xa", "CRANE", 9, 1n);
    expect(drawsOf([noDay], [{ transactionHash: "0xa", word: "CRANE" }])[0].day).toBeNull();
  });
});

describe("today's reveal", () => {
  const DAY = 86_400;
  const today = 20787;
  const midnight = today * DAY;

  it("is done once the jackpot's last day is today", () => {
    expect(drawState(midnight + 400, today).state).toBe("done");
  });
  it("is due in the twenty minutes after midnight, and behind after them", () => {
    expect(drawState(midnight + 60, today - 1)).toEqual({ state: "due", behind: 1 });
    expect(drawState(midnight + 20 * 60 + 1, today - 1).state).toBe("behind");
  });
  it("has never happened when the jackpot has no day yet", () => {
    expect(drawState(midnight, 0).state).toBe("never");
  });
});
