/**
 * What a relayed ascension reveal did, read from the reveal's own logs
 * (src/lib/onchain/relayOutcome.ts). The server tells the game what the CHAIN did, never the
 * outcome it signed, so this reader is the one thing between a mined reveal and "Gilded 2!".
 *
 * The logs below are real: two reveals on Base Sepolia (Prestige 0x20D4…0940), copied from their
 * receipts on 2026-11-26. The route tests mock the relayer, so this is where its reading is held to
 * what the contract really emits.
 */
import { describe, it, expect } from "vitest";
import { encodeAbiParameters, encodeEventTopics, getAbiItem } from "viem";
import { lettersRevealOutcome, prestigeRevealOutcome, rollRevealOutcomes, type RelayLog } from "@/lib/onchain/relayOutcome";
import { lettersAbi, rollsAbi } from "@/lib/onchain/abis";
import { LETTERS, PACK_BUYER, PACK_COMMIT, PACK_LETTERS, PACK_REVEAL_LOGS } from "./pack-reveal-logs";

const PRESTIGE = "0x20D4D992Ac077cA5d70a61f16575FA7f57190940";
const WORDS = "0xc1b4e6625e1b1588aeea70913526c4418f390f91";
const TOKEN = 12931324077590062671156152216586026929552115369715937512727007640336868681257n;
const TOKEN_TOPIC = "0x1c96debc0d219b95729d2f18b31465c0470ddc5eaf357fad6e0fe1c8ab01a629";

/** tx 0xbe11b018…79bd22, block 63,722,443: commit 79 hit, and the word reached stage 5. */
const HIT: RelayLog[] = [
  // Words' own events from bumpPrestige come first in the receipt: the reader must pass over them
  { address: WORDS, topics: ["0xb89114fa98ff450c83c778971647aab062d01a91a071126c0306f3383230f903", TOKEN_TOPIC], data: "0x0000000000000000000000000000000000000000000000000000000000000005" },
  { address: WORDS, topics: ["0xf8e1a15aba9398e019f0b49df1a4fde98ee17ae345cb5f6b5e2c27f5033e8ce7"], data: TOKEN_TOPIC },
  {
    address: "0x20d4d992ac077ca5d70a61f16575fa7f57190940",
    topics: ["0xe9dbd2346d4570ac7f984825dc399b022a59a77ceb8481985af6284cac58c704", "0x000000000000000000000000000000000000000000000000000000000000004f", TOKEN_TOPIC],
    data: "0x0000000000000000000000000000000000000000000000000000000000000005",
  },
];

/** tx 0x7b7f556a…73fc051, block 63,722,225: commit 77 missed; the word stayed at stage 3 with pity 1. */
const MISS: RelayLog[] = [
  {
    address: "0x20d4d992ac077ca5d70a61f16575fa7f57190940",
    topics: ["0x2a29521a6750f5310e18e0f5aed68bb2e0cef8a16ce291e32b8938f7ec8ec40b", "0x000000000000000000000000000000000000000000000000000000000000004d", TOKEN_TOPIC],
    data: "0x0000000000000000000000000000000000000000000000000000000000000001",
  },
];

describe("prestigeRevealOutcome, on real Base Sepolia reveals", () => {
  it("a hit: PrestigeSucceeded names the commit, the word, and the stage it reached", () => {
    expect(prestigeRevealOutcome(HIT, PRESTIGE)).toEqual({ success: true, commitId: 79n, tokenId: TOKEN, level: 5 });
  });

  it("a miss: PrestigeFailed names the commit, the word, and its pity (and no level: the relayer reads that)", () => {
    expect(prestigeRevealOutcome(MISS, PRESTIGE)).toEqual({ success: false, commitId: 77n, tokenId: TOKEN, pity: 1 });
  });

  it("matches the contract's address whatever its letter case (receipts lowercase it, the registry doesn't)", () => {
    expect(prestigeRevealOutcome(MISS, PRESTIGE.toLowerCase())).toMatchObject({ success: false, pity: 1 });
    expect(prestigeRevealOutcome(MISS, PRESTIGE.toUpperCase().replace("0X", "0x"))).toMatchObject({ success: false, pity: 1 });
  });

  it("reads nothing from another contract's logs, or from none: no outcome is ever made up", () => {
    expect(prestigeRevealOutcome(HIT.slice(0, 2), PRESTIGE)).toBeNull();
    expect(prestigeRevealOutcome([], PRESTIGE)).toBeNull();
    // the same events from an address that isn't Prestige are not Prestige's word
    expect(prestigeRevealOutcome(MISS, WORDS)).toBeNull();
  });
});

/**
 * A pack's reveal (decisions.md #49): `Revealed(commitId, buyer, letterIds)` after one ERC-1155
 * `TransferSingle` per letter. The five-letter receipt is real (tests/pack-reveal-logs.ts says which).
 */
describe("lettersRevealOutcome, on a real Base Sepolia pack reveal", () => {
  it("reads the commit, its buyer, and the five letters in the order they were minted, past the transfers", () => {
    const got = lettersRevealOutcome(PACK_REVEAL_LOGS, LETTERS);
    expect(got).toEqual({ commitId: PACK_COMMIT, buyer: PACK_BUYER, letterIndexes: PACK_LETTERS });
    // five transfers come first in the receipt: none of them is taken for the answer
    expect(PACK_REVEAL_LOGS).toHaveLength(6);
  });

  it("matches the contract's address whatever its letter case", () => {
    expect(lettersRevealOutcome(PACK_REVEAL_LOGS, LETTERS.toLowerCase())?.letterIndexes).toEqual(PACK_LETTERS);
  });

  it("a daily letter: one letter (this log is built with the ABI, not copied from a receipt)", () => {
    const revealed = getAbiItem({ abi: lettersAbi, name: "Revealed" });
    const log = {
      address: LETTERS.toLowerCase(),
      topics: encodeEventTopics({ abi: [revealed], eventName: "Revealed", args: { commitId: 212n, buyer: PACK_BUYER } }) as `0x${string}`[],
      data: encodeAbiParameters([{ type: "uint256[]" }], [[16n]]),
    };
    expect(lettersRevealOutcome([log], LETTERS)).toEqual({ commitId: 212n, buyer: PACK_BUYER, letterIndexes: [16] });
  });

  it("the transfers alone are not a reveal, and another contract's logs are not Letters' word", () => {
    expect(lettersRevealOutcome(PACK_REVEAL_LOGS.slice(0, 5), LETTERS)).toBeNull();
    expect(lettersRevealOutcome([], LETTERS)).toBeNull();
    expect(lettersRevealOutcome(PACK_REVEAL_LOGS, PRESTIGE)).toBeNull();
  });

  it("an id that is not a lowercase letter is never shown as one", () => {
    const revealed = getAbiItem({ abi: lettersAbi, name: "Revealed" });
    const log = {
      address: LETTERS.toLowerCase(),
      topics: encodeEventTopics({ abi: [revealed], eventName: "Revealed", args: { commitId: 5n, buyer: PACK_BUYER } }) as `0x${string}`[],
      data: encodeAbiParameters([{ type: "uint256[]" }], [[26n]]),
    };
    expect(lettersRevealOutcome([log], LETTERS)).toBeNull();
  });
});

/**
 * A round's reveals in one Multicall3 transaction (decisions.md #94). These logs are built with the
 * generated ABI, so they are exactly what Rolls emits; the batch adds no events of its own.
 */
describe("rollRevealOutcomes, a round's reveals in one transaction", () => {
  const ROLLS = "0x5BA540B19F3572A852f640bEB30C1b0E93728440";
  const OWNER = "0x51E29Ba3Ff9ebdb5e6d32f6AB52F2FD3b21Ae1E3";
  const hit = (commitId: bigint, letterIndex: number): RelayLog => ({
    address: ROLLS.toLowerCase(),
    topics: encodeEventTopics({ abi: rollsAbi, eventName: "RollSucceeded", args: { commitId, owner: OWNER } }) as RelayLog["topics"],
    data: encodeAbiParameters([{ type: "uint8" }], [letterIndex]),
  });
  const miss = (commitId: bigint, letterIndex: number, pity: number): RelayLog => ({
    address: ROLLS.toLowerCase(),
    topics: encodeEventTopics({ abi: rollsAbi, eventName: "RollFailed", args: { commitId, owner: OWNER } }) as RelayLog["topics"],
    data: encodeAbiParameters([{ type: "uint8" }, { type: "uint32" }], [letterIndex, pity]),
  });

  it("reads each commit's own outcome by its id, past the letters' transfers", () => {
    const transfer: RelayLog = { address: LETTERS, topics: [`0x${"11".repeat(32)}`], data: "0x" };
    const out = rollRevealOutcomes([hit(20n, 4), transfer, miss(21n, 16, 3), hit(22n, 25)], ROLLS);
    expect(Object.fromEntries(out)).toEqual({
      "20": { success: true, pity: 0 },
      "21": { success: false, pity: 3 },
      "22": { success: true, pity: 0 },
    });
  });

  it("a commit whose call failed in the batch has no event, so no outcome is made up for it", () => {
    const out = rollRevealOutcomes([hit(20n, 4)], ROLLS);
    expect(out.has("21")).toBe(false);
    expect(rollRevealOutcomes([hit(20n, 4)], LETTERS).size).toBe(0);
  });
});
