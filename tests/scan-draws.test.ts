/**
 * The world's read of the jackpot's days (lib/world `scanDraws`): each part fails on its own. The
 * Market's `drawn` needs only the reveals, as it did before `draws`, and the days need both of the
 * jackpot's results, since one missing would read as a day that never happened.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { tokenIdOf } from "@/lib/onchain/tokenId";

const WEI = 10n ** 18n;
const fail = { revealed: false, won: false, rolled: false };
vi.mock("@/lib/onchain/addresses", () => ({ addressOf: (name: string) => name, allAddresses: () => ({}), deployBlock: () => 1n }));
vi.mock("@/lib/onchain/reads", async (orig) => {
  const real = await orig<typeof import("@/lib/onchain/reads")>();
  return {
    ...real,
    getPublicClient: () => ({
      getLogs: async ({ address, event }: { address: string; event: { name: string } }) => {
        if (address === "answerChain") {
          if (fail.revealed) throw new Error("rpc");
          return [{ transactionHash: "0xa", blockNumber: 10n, logIndex: 0, args: { day: 1, word: "NOMAD" } }];
        }
        if (event.name === "JackpotWon") {
          if (fail.won) throw new Error("rpc");
          return [];
        }
        if (fail.rolled) throw new Error("rpc");
        return [{ transactionHash: "0xa", blockNumber: 10n, logIndex: 1, args: { day: 20787, tokenId: tokenIdOf("NOMAD"), potBalance: 403n * WEI } }];
      },
    }),
  };
});

const { scanDraws } = await import("@/lib/world");

beforeEach(() => Object.assign(fail, { revealed: false, won: false, rolled: false }));

describe("scanDraws", () => {
  it("reads the days and the revealed words together", async () => {
    expect(await scanDraws()).toEqual({ drawn: { NOMAD: 1 }, draws: [{ day: 20787, word: "NOMAD", rolled: 403 }] });
  });

  it("keeps the Market's revealed words when a read of the jackpot's results fails", async () => {
    fail.rolled = true;
    expect(await scanDraws()).toEqual({ drawn: { NOMAD: 1 } });
    fail.rolled = false;
    fail.won = true;
    expect(await scanDraws()).toEqual({ drawn: { NOMAD: 1 } });
  });

  it("has neither when the reveals can't be read", async () => {
    fail.revealed = true;
    expect(await scanDraws()).toEqual({});
  });
});
