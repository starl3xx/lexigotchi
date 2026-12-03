import { describe, it, expect, vi, beforeAll } from "vitest";
import { decodeFunctionData, maxUint256 } from "viem";
import sepolia from "../config/deployments.base-sepolia.json";

// The action builders resolve real addresses, which only exist on the Sepolia registry — mainnet is
// still all-null and addressOf() throws by design. Stub before importing; vitest isolates the module
// registry per file, so this doesn't leak into the mainnet-safety assertions in addresses.test.ts.
vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");

let A: typeof import("@/lib/onchain/actions");
let abis: typeof import("@/lib/onchain/abis");
beforeAll(async () => {
  A = await import("@/lib/onchain/actions");
  abis = await import("@/lib/onchain/abis");
});

// From the registry itself, so a redeploy (a new rehearsal) never breaks these assertions.
const LETTERS = sepolia.contracts.letters.toLowerCase();
const WORDS = sepolia.contracts.words.toLowerCase();
const STAKING = sepolia.contracts.staking.toLowerCase();
const TOKEN = sepolia.wordToken.toLowerCase();
const PLAYER = "0x51E29Ba3Ff9ebdb5e6d32f6AB52F2FD3b21Ae1E3" as const;
// A merkle proof element is bytes32 — a short hex value is an encoding error, not a valid stub.
const PROOF = "0x42d44c493d4fd7d63fddcc7a777379f861156a1271a30341a31b628cd8bb692f" as const;
/** A leaf's salt, as the proof route would send it (decisions.md #108): any bytes32 will do here. */
const SALT = "0x5a17000000000000000000000000000000000000000000000000000000005a17" as const;

const wei = (n: bigint) => n * 10n ** 18n;

const params = () => ({
  wei: {
    pack: wei(4_242_861n),
    daily: 0n,
    roll: wei(1_060_715n),
    claim: wei(2_121_431n),
    snack: wei(84_857n),
    prestigeFee: wei(1_060_715n),
    prestigeSnackCost: wei(84_857n),
  },
  word: { pack: 0, daily: 0, roll: 0, claim: 0, snack: 0, prestigeFee: 0, prestigeSnackCost: 0 },
  maxPrestigeLevel: 4,
  peckishAfterSeconds: 86400,
  hungryAfterSeconds: 259200,
  freeDailySnack: true,
  freePackOpen: true,
  claimTierBps: null,
}) as unknown as import("@/lib/onchain/reads").GameParams;

/** A Words with the claim fee by rarity (decisions.md #60): the ladder's defaults. */
const tieredParams = () => ({ ...params(), claimTierBps: [10_000, 20_000, 30_000, 50_000, 80_000] }) as import("@/lib/onchain/reads").GameParams;

const barePlayer = () => ({
  balanceWei: 0n,
  balance: 0,
  allowance: { letters: 0n, words: 0n, staking: 0n, rolls: 0n, prestige: 0n },
  operator: { lettersToWords: false, wordsToStaking: false },
  letters: Array.from({ length: 52 }, () => 0),
}) as import("@/lib/onchain/reads").PlayerState;

const approvedPlayer = () => ({
  ...barePlayer(),
  allowance: { letters: maxUint256, words: maxUint256, staking: maxUint256, rolls: maxUint256, prestige: maxUint256 },
  operator: { lettersToWords: true, wordsToStaking: true },
});

describe("free paths need no approvals", () => {
  it("free pack is a single call", () => {
    const calls = A.commitFreePackCalls({ fid: 1n, nonce: 1n, deadline: 2n, signature: "0x00" });
    expect(calls).toHaveLength(1);
    expect(calls[0].to.toLowerCase()).toBe(LETTERS);
  });

  it("free daily is a single call", () => {
    expect(A.commitFreeDailyCalls({ fid: 1n, deadline: 2n, signature: "0x00" })).toHaveLength(1);
  });
});

describe("claim composes operator + allowance + claim, in that order", () => {
  it("emits all three for a fresh player", () => {
    const calls = A.claimCalls("CRANE", [PROOF], null, null, 0, params(), barePlayer());
    expect(calls).toHaveLength(3);
    expect(calls[0].to.toLowerCase()).toBe(LETTERS); // setApprovalForAll on the 1155
    expect(calls[1].to.toLowerCase()).toBe(TOKEN); // $WORD allowance
    expect(calls[2].to.toLowerCase()).toBe(WORDS); // the claim itself
  });

  it("drops both approvals once they exist", () => {
    const calls = A.claimCalls("CRANE", [PROOF], null, null, 0, params(), approvedPlayer());
    expect(calls).toHaveLength(1);
    expect(calls[0].to.toLowerCase()).toBe(WORDS);
  });

  // A claim names each letter's case (decisions.md #17): CRANE with its C and A raised is bits 0 and 2.
  it("sends the case mask as Words.claim's upperMask", () => {
    const calls = A.claimCalls("CRANE", [PROOF], null, null, 0b00101, params(), approvedPlayer());
    const decoded = decodeFunctionData({ abi: A.LEGACY_CLAIM_ABI, data: calls[0].data! });
    expect(decoded.functionName).toBe("claim");
    expect(decoded.args?.[1]).toBe(5);
  });

  // The contract requires 'A'..'Z'; the merkle leaf and tokenId are over the same uppercase string.
  it("uppercases the word regardless of input casing", () => {
    const calls = A.claimCalls("crane", [PROOF], null, null, 0, params(), approvedPlayer());
    const decoded = decodeFunctionData({ abi: A.LEGACY_CLAIM_ABI, data: calls[0].data! });
    expect(decoded.args?.[0]).toBe("CRANE");
  });

  it("approves $WORD to WORDS, not to the fee router", () => {
    const calls = A.claimCalls("CRANE", [PROOF], null, null, 0, params(), barePlayer());
    const decoded = decodeFunctionData({ abi: abis.erc20Abi, data: calls[1].data! });
    expect((decoded.args?.[0] as string).toLowerCase()).toBe(WORDS);
  });

  // A Words from before the claim fee by rarity (decisions.md #60; Base Sepolia until its reset of
  // 2026-12-02): the call is the one that contract knows, byte for byte, at the flat price.
  it("on a Words without the ladder, sends the three-argument claim that Words knows", () => {
    const calls = A.claimCalls("CRANE", [PROOF], null, null, 0, params(), approvedPlayer());
    expect(calls[0].data!.slice(0, 10)).toBe("0x527c5082"); // claim(string,uint8,bytes32[])
    expect(decodeFunctionData({ abi: A.LEGACY_CLAIM_ABI, data: calls[0].data! }).args).toHaveLength(3);
  });

  it("on a Words without the ladder, a voucher sends the older five-argument claim", () => {
    const sig = ("0x" + "ab".repeat(65)) as `0x${string}`;
    const calls = A.claimCalls("crane", [PROOF], null, null, 0b00101, params(), approvedPlayer(), { deadline: 1_800_000_600n, sig });
    expect(calls).toHaveLength(1);
    expect(calls[0].data!.slice(0, 10)).toBe("0x67a6f93d"); // claim(string,uint8,bytes32[],uint256,bytes)
    const decoded = decodeFunctionData({ abi: A.LEGACY_CLAIM_ABI, data: calls[0].data! });
    expect(decoded.args).toEqual(["CRANE", 5, [PROOF], 1_800_000_600n, sig]);
  });

  it("a voucher changes nothing about the approvals", () => {
    const sig = ("0x" + "ab".repeat(65)) as `0x${string}`;
    const calls = A.claimCalls("CRANE", [PROOF], null, null, 0, params(), barePlayer(), { deadline: 1n, sig });
    expect(calls.map((c) => c.to.toLowerCase())).toEqual([LETTERS, TOKEN, WORDS]);
  });

  // The claim fee by rarity (decisions.md #60): the claim names the leaf's tier, and the allowance
  // covers that tier's fee. And its salt (decisions.md #108): the leaf is (word, tier, salt).
  it("on a Words with the ladder, sends the tier with the claim", () => {
    const calls = A.claimCalls("CRANE", [PROOF], "Rare", SALT, 0b00101, tieredParams(), approvedPlayer());
    expect(calls[0].data!.slice(0, 10)).toBe("0x1128fa09"); // claim(string,uint8,bytes32,uint8,bytes32[])
    // Base Sepolia's Words predates the fee caps (decisions.md #118): the older call, byte for byte.
    const decoded = decodeFunctionData({ abi: A.UNCAPPED_ABI.words, data: calls[0].data! });
    expect(decoded.args).toEqual(["CRANE", 2, SALT, 5, [PROOF]]);
  });

  it("on a Words with the ladder, a voucher sends the tier too", () => {
    const sig = ("0x" + "ab".repeat(65)) as `0x${string}`;
    const calls = A.claimCalls("CRANE", [PROOF], "Mythic", SALT, 0, tieredParams(), approvedPlayer(), { deadline: 9n, sig });
    expect(calls[0].data!.slice(0, 10)).toBe("0x4d4ac725"); // claim(string,uint8,bytes32,uint8,bytes32[],uint256,bytes)
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.words, data: calls[0].data! }).args).toEqual(["CRANE", 4, SALT, 0, [PROOF], 9n, sig]);
  });

  it("the allowance covers the tier's fee, not the base", () => {
    // An allowance of exactly the base: enough for a Common word, short of a Mythic one (8x).
    const base = params().wei.claim;
    const holdsBase = { ...approvedPlayer(), allowance: { ...approvedPlayer().allowance, words: base } };
    expect(A.claimCalls("CRANE", [PROOF], "Common", SALT, 0, tieredParams(), holdsBase)).toHaveLength(1);
    const mythic = A.claimCalls("CRANE", [PROOF], "Mythic", SALT, 0, tieredParams(), holdsBase);
    expect(mythic.map((c) => c.to.toLowerCase())).toEqual([TOKEN, WORDS]);
  });

  it("refuses a claim with no tier on a Words with the ladder (the proof would fail)", () => {
    expect(() => A.claimCalls("CRANE", [PROOF], null, null, 0, tieredParams(), approvedPlayer())).toThrow(/rarity/);
  });

  it("refuses a claim with a tier and no salt (the salted leaf's proof would fail)", () => {
    expect(() => A.claimCalls("CRANE", [PROOF], "Rare", null, 0, tieredParams(), approvedPlayer())).toThrow(/salt/);
  });
});

describe("staking", () => {
  it("stake includes the 721 operator approval when missing", () => {
    const calls = A.stakeCalls(1n, barePlayer());
    expect(calls).toHaveLength(2);
    expect(calls[0].to.toLowerCase()).toBe(WORDS);
    expect(calls[1].to.toLowerCase()).toBe(STAKING);
  });

  it("unstake needs nothing", () => {
    expect(A.unstakeCalls(1n)).toHaveLength(1);
  });

  // A plain feed always pays (Staking.feed): the free snack comes only with a voucher.
  it("a plain feed approves a snack", () => {
    expect(A.feedCalls(1n, params(), barePlayer())).toHaveLength(2);
    expect(A.feedManyCalls([1n], params(), barePlayer())).toHaveLength(2);
    expect(A.feedCalls(1n, params(), approvedPlayer())).toHaveLength(1);
  });

  it("feedWithSnack sends the voucher, and approves as if nothing were free", () => {
    const v = {
      staker: "0x1111111111111111111111111111111111111111",
      profile: "0x2222222222222222222222222222222222222222",
      deadline: "1786000000",
      sig: "0x1234",
    } as const;
    // One word: the snack may be spent by another of the profile's wallets first, then the
    // contract charges it, so the approval is still there.
    const one = A.feedWithSnackCalls([1n], v, params(), barePlayer());
    expect(one).toHaveLength(2);
    expect(decodeFunctionData({ abi: abis.erc20Abi, data: one[0].data! }).functionName).toBe("approve");
    const decoded = decodeFunctionData({ abi: A.UNCAPPED_ABI.staking, data: one[1].data! });
    expect(one[1].to.toLowerCase()).toBe(STAKING);
    expect(decoded.functionName).toBe("feedWithSnack");
    expect(decoded.args).toEqual([[1n], v.staker, v.profile, 1786000000n, v.sig]);
    expect(A.feedWithSnackCalls([1n, 2n], v, params(), approvedPlayer())).toHaveLength(1);
  });
});

describe("prestige approves the SUM of both collects", () => {
  // commitPrestige pulls fee then snack in one tx; a fee-sized allowance reverts on the second.
  it("approves at least fee + snackCost", () => {
    const p = params();
    const calls = A.commitPrestigeCalls(1n, 0, p, { ...barePlayer(), allowance: { ...barePlayer().allowance, prestige: p.wei.prestigeFee } });
    // The fee alone is NOT enough, so an approval must still be emitted.
    expect(calls).toHaveLength(2);
  });

  it("skips the approval only when it covers fee + snackCost together", () => {
    const p = params();
    const enough = p.wei.prestigeFee + p.wei.prestigeSnackCost;
    const calls = A.commitPrestigeCalls(1n, 0, p, { ...barePlayer(), allowance: { ...barePlayer().allowance, prestige: enough } });
    expect(calls).toHaveLength(1);
  });

  it("scales with the stage: the word ladder charges N × the base fee for a stage-N attempt", () => {
    const p = params();
    // Enough for Gilded 1 (level 0) is not enough for Holographic (level 4: 5 × the base).
    const g1 = p.wei.prestigeFee + p.wei.prestigeSnackCost;
    const holo = 5n * p.wei.prestigeFee + p.wei.prestigeSnackCost;
    const withAllowance = (a: bigint) => ({ ...barePlayer(), allowance: { ...barePlayer().allowance, prestige: a } });
    expect(A.commitPrestigeCalls(1n, 0, p, withAllowance(g1))).toHaveLength(1);
    expect(A.commitPrestigeCalls(1n, 4, p, withAllowance(g1))).toHaveLength(2);
    expect(A.commitPrestigeCalls(1n, 4, p, withAllowance(holo))).toHaveLength(1);
  });
});

describe("faucet is testnet-only", () => {
  it("builds a mint call on Sepolia", () => {
    const calls = A.faucetCalls(PLAYER, 1_000_000);
    expect(calls).toHaveLength(1);
    expect(calls[0].to.toLowerCase()).toBe(TOKEN);
    const decoded = decodeFunctionData({ abi: abis.erc20Abi, data: calls[0].data! });
    expect(decoded.functionName).toBe("mint");
    expect(decoded.args?.[1]).toBe(1_000_000n * 10n ** 18n);
  });
});

describe("a Shop item's one-time fee (ItemFees, decisions.md #90)", () => {
  const FEES = "0x00000000000000000000000000000000000f3e05" as const;
  const QUOTE = wei(4_220_000n);
  const TARGET = 1234n; // a word's token id

  it("approves exactly the fee to ItemFees when the allowance is short, then pays it capped at the quote", () => {
    const calls = A.payItemFeeCalls({ itemFees: FEES, itemId: 4, target: TARGET, quote: QUOTE, allowance: 0n });
    expect(calls).toHaveLength(2);
    expect(calls[0].to.toLowerCase()).toBe(TOKEN);
    const approve = decodeFunctionData({ abi: abis.erc20Abi, data: calls[0].data! });
    expect(approve.functionName).toBe("approve");
    // exactly the fee: never a standing allowance
    const [spender, amount] = approve.args as readonly [string, bigint];
    expect([spender.toLowerCase(), amount]).toEqual([FEES, QUOTE]);
    expect(calls[1].to).toBe(FEES);
    const pay = decodeFunctionData({ abi: abis.itemFeesAbi, data: calls[1].data! });
    expect(pay.functionName).toBe("pay");
    expect(pay.args).toEqual([4n, TARGET, QUOTE]);
  });

  it("sends the payment alone when the allowance covers it", () => {
    const calls = A.payItemFeeCalls({ itemFees: FEES, itemId: 4, target: TARGET, quote: QUOTE, allowance: QUOTE });
    expect(calls).toHaveLength(1);
    expect(calls[0].to).toBe(FEES);
  });
});

describe("word multi-roll (commitWordRollsCalls)", () => {
  it("batches commitWordRoll calls when native is false, and emits commitWordRolls when native is true", () => {
    const p = params();
    const pl = { allowance: { rolls: 0n } } as unknown as Parameters<typeof A.commitWordRollsCalls>[3];

    // Batched path (Sepolia before commitWordRolls ships): approve + 3 commitWordRoll calls, in
    // Sepolia's older, uncapped shape (tests/fee-caps.test.ts has the capped one)
    const batched = A.commitWordRollsCalls(42n, [0, 2, 4], p as never, pl, { native: false });
    expect(batched).toHaveLength(4);
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.rolls, data: batched[1].data! })).toEqual({
      functionName: "commitWordRoll",
      args: [42n, 0],
    });
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.rolls, data: batched[3].data! })).toEqual({
      functionName: "commitWordRoll",
      args: [42n, 4],
    });

    // Native path (mainnet Rolls with commitWordRolls): approve + 1 commitWordRolls call
    const native = A.commitWordRollsCalls(42n, [0, 2, 4], p as never, pl, { native: true });
    expect(native).toHaveLength(2);
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.rolls, data: native[1].data! })).toEqual({
      functionName: "commitWordRolls",
      args: [42n, [0, 2, 4]],
    });

    // Single position always uses commitWordRoll
    const single = A.commitWordRollsCalls(42n, [3], p as never, pl, { native: true });
    expect(single).toHaveLength(2);
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.rolls, data: single[1].data! })).toEqual({
      functionName: "commitWordRoll",
      args: [42n, 3],
    });
  });
});
