/**
 * The fee caps in the app (decisions.md #116): every paid builder names the price the player was
 * shown as the most the contract may charge, and on a suite from before the caps (Base Sepolia's of
 * 2026-12-02) it sends the older call byte for byte.
 */
import { describe, it, expect, vi, beforeAll } from "vitest";
import { decodeFunctionData, toFunctionSelector, type AbiFunction } from "viem";

// The builders resolve real addresses, which only the Sepolia registry has (actions.test.ts says why).
vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "84532");

let A: typeof import("@/lib/onchain/actions");
let abis: typeof import("@/lib/onchain/abis");
let addresses: typeof import("@/lib/onchain/addresses");
beforeAll(async () => {
  A = await import("@/lib/onchain/actions");
  abis = await import("@/lib/onchain/abis");
  addresses = await import("@/lib/onchain/addresses");
});

/**
 * The paid calls' selectors in main's generated ABI before the caps (src/lib/onchain/abis.ts at
 * 17ffc1cb), which Base Sepolia's suite has. Written out, so a typo in `UNCAPPED_ABI` can't pass for
 * the real thing: a selector is the hash of the function's name and argument types.
 */
const BEFORE_CAPS = {
  "letters.commitPack()": "0xbdac090a",
  "words.claim(string,uint8,bytes32,uint8,bytes32[])": "0x1128fa09",
  "words.claim(string,uint8,bytes32,uint8,bytes32[],uint256,bytes)": "0x4d4ac725",
  "rolls.commitLooseRoll(uint8)": "0x9d8e9b42",
  "rolls.commitLooseRolls(uint8[])": "0xebd4f3d2",
  "rolls.commitWordRoll(uint256,uint8)": "0xf24d0e46",
  "rolls.commitWordRolls(uint256,uint8[])": "0x35276903",
  "staking.feed(uint256)": "0xf59dfdfb",
  "staking.feedMany(uint256[])": "0x4638ba29",
  "staking.feedWithSnack(uint256[],address,address,uint256,bytes)": "0x83ada982",
  "prestige.commitPrestige(uint256)": "0xf5cc8d6c",
} as const;

const wei = (n: bigint) => n * 10n ** 18n;
const params = () =>
  ({
    wei: {
      pack: wei(4_242_861n),
      daily: 0n,
      roll: wei(1_060_715n),
      claim: wei(2_121_431n),
      snack: wei(84_857n),
      prestigeFee: wei(1_060_715n),
      prestigeSnackCost: wei(84_857n),
    },
    claimTierBps: [10_000, 20_000, 30_000, 50_000, 80_000],
  }) as unknown as import("@/lib/onchain/reads").GameParams;
/** Every allowance and approval in place, so each builder's last call is the paid call alone. */
const ready = () =>
  ({
    allowance: { letters: 2n ** 255n, words: 2n ** 255n, staking: 2n ** 255n, rolls: 2n ** 255n, prestige: 2n ** 255n },
    operator: { lettersToWords: true, wordsToStaking: true },
  }) as unknown as import("@/lib/onchain/reads").PlayerState;

const PROOF = "0x42d44c493d4fd7d63fddcc7a777379f861156a1271a30341a31b628cd8bb692f" as const;
const SALT = "0x5a17000000000000000000000000000000000000000000000000000000005a17" as const;
const VOUCHER = { deadline: 9n, sig: `0x${"ab".repeat(65)}` as `0x${string}` };
const SNACK = { staker: "0x1111111111111111111111111111111111111111", profile: "0x2222222222222222222222222222222222222222", deadline: "1786000000", sig: "0x1234" } as const;

/** Each paid builder, with or without the caps: its last call is the paid call. */
const BUILDERS = (capped: boolean) => {
  const p = params();
  const o = { capped };
  return {
    pack: A.commitPackCalls(p, ready(), o),
    claim: A.claimCalls("CRANE", [PROOF], "Rare", SALT, 0b00101, p, ready(), undefined, o),
    claimWithVoucher: A.claimCalls("CRANE", [PROOF], "Mythic", SALT, 0, p, ready(), VOUCHER, o),
    looseRoll: A.commitLooseRollCalls(3, p, ready(), o),
    looseRolls: A.commitLooseRollsCalls([0, 1, 2], p, ready(), o),
    wordRoll: A.commitWordRollCalls(42n, 2, p, ready(), o),
    wordRollsNative: A.commitWordRollsCalls(42n, [0, 2, 4], p, ready(), { native: true, capped }),
    wordRollsSeparate: A.commitWordRollsCalls(42n, [0, 2], p, ready(), { native: false, capped }),
    feed: A.feedCalls(7n, p, ready(), o),
    feedMany: A.feedManyCalls([7n, 8n], p, ready(), o),
    feedWithSnack: A.feedWithSnackCalls([7n, 8n], SNACK, p, ready(), o),
    prestige: A.commitPrestigeCalls(7n, 2, p, ready(), o),
  };
};
const last = (calls: { data?: `0x${string}` }[]) => calls[calls.length - 1].data!;
const sel = (data: `0x${string}`) => data.slice(0, 10);

describe("before the caps: the older calls, byte for byte", () => {
  it("UNCAPPED_ABI's selectors are main's, one for one", () => {
    const ours = Object.entries(A.UNCAPPED_ABI).flatMap(([contract, abi]) =>
      (abi as readonly AbiFunction[]).map((f) => [`${contract}.${f.name}(${f.inputs.map((i) => i.type).join(",")})`, toFunctionSelector(f)]),
    );
    expect(Object.fromEntries(ours)).toEqual(BEFORE_CAPS);
  });

  it("Base Sepolia's registry has no caps, so every builder sends the older call by default", () => {
    expect(addresses.feeCapsOn()).toBe(false);
    const p = params();
    const byDefault = [
      A.commitPackCalls(p, ready()),
      A.claimCalls("CRANE", [PROOF], "Rare", SALT, 0, p, ready()),
      A.commitLooseRollCalls(3, p, ready()),
      A.commitLooseRollsCalls([0, 1], p, ready()),
      A.commitWordRollCalls(42n, 2, p, ready()),
      A.feedCalls(7n, p, ready()),
      A.feedManyCalls([7n], p, ready()),
      A.feedWithSnackCalls([7n], SNACK, p, ready()),
      A.commitPrestigeCalls(7n, 2, p, ready()),
    ];
    const known = new Set<string>(Object.values(BEFORE_CAPS));
    expect(byDefault.map((c) => sel(last(c))).filter((s) => !known.has(s))).toEqual([]);
  });

  it("the older calls carry the same arguments as before, and no most-price", () => {
    const b = BUILDERS(false);
    expect(last(b.pack)).toBe(BEFORE_CAPS["letters.commitPack()"]);
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.words, data: last(b.claim) }).args).toEqual(["CRANE", 2, SALT, 5, [PROOF]]);
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.words, data: last(b.claimWithVoucher) }).args).toEqual(["CRANE", 4, SALT, 0, [PROOF], 9n, VOUCHER.sig]);
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.rolls, data: last(b.looseRolls) }).args).toEqual([[0, 1, 2]]);
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.rolls, data: last(b.wordRollsNative) }).args).toEqual([42n, [0, 2, 4]]);
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.staking, data: last(b.feedWithSnack) }).args).toEqual([[7n, 8n], SNACK.staker, SNACK.profile, 1786000000n, SNACK.sig]);
    expect(decodeFunctionData({ abi: A.UNCAPPED_ABI.prestige, data: last(b.prestige) }).args).toEqual([7n]);
  });
});

describe("with the caps: each paid call names the price shown as its most", () => {
  /** The most each call names, decoded with the generated (capped) ABI: always its last argument. */
  const mostOf = (abi: readonly unknown[], data: `0x${string}`) => {
    const { args } = decodeFunctionData({ abi: abi as never, data }) as { args: readonly unknown[] };
    return args[args.length - 1];
  };

  it("names the price the button showed, per item", () => {
    const b = BUILDERS(true);
    const w = params().wei;
    expect(mostOf(abis.lettersAbi, last(b.pack))).toBe(w.pack);
    // The claim's most is THIS word's fee: the base times its tier's multiplier (Rare 3x, Mythic 8x).
    expect(mostOf(abis.wordsAbi, last(b.claim))).toBe(w.claim * 3n);
    expect(mostOf(abis.wordsAbi, last(b.claimWithVoucher))).toBe(w.claim * 8n);
    expect(mostOf(abis.rollsAbi, last(b.looseRoll))).toBe(w.roll);
    // A round names ONE letter's fee: the contract checks the price once a letter.
    expect(mostOf(abis.rollsAbi, last(b.looseRolls))).toBe(w.roll);
    expect(mostOf(abis.rollsAbi, last(b.wordRoll))).toBe(w.roll);
    expect(mostOf(abis.rollsAbi, last(b.wordRollsNative))).toBe(w.roll);
    expect(b.wordRollsSeparate.map((c) => mostOf(abis.rollsAbi, c.data!))).toEqual([w.roll, w.roll]);
    expect(mostOf(abis.stakingAbi, last(b.feed))).toBe(w.snack);
    expect(mostOf(abis.stakingAbi, last(b.feedMany))).toBe(w.snack);
    expect(mostOf(abis.stakingAbi, last(b.feedWithSnack))).toBe(w.snack);
    // Ascension takes the stage's fee AND the snack in one call: the most is their sum. A word at
    // stage 2 tries for stage 3, at 3x the base (lib/ascension stageFeeMultiple).
    expect(mostOf(abis.prestigeAbi, last(b.prestige))).toBe(w.prestigeFee * 3n + w.prestigeSnackCost);
  });

  it("keeps every other argument where it was", () => {
    const b = BUILDERS(true);
    expect(decodeFunctionData({ abi: abis.wordsAbi, data: last(b.claimWithVoucher) }).args).toEqual(["CRANE", 4, SALT, 0, [PROOF], 9n, VOUCHER.sig, wei(2_121_431n) * 8n]);
    expect(decodeFunctionData({ abi: abis.stakingAbi, data: last(b.feedWithSnack) }).args).toEqual([[7n, 8n], SNACK.staker, SNACK.profile, 1786000000n, SNACK.sig, wei(84_857n)]);
    expect(decodeFunctionData({ abi: abis.rollsAbi, data: last(b.wordRollsNative) }).args).toEqual([42n, [0, 2, 4], wei(1_060_715n)]);
  });

  it("uses no selector from before the caps", () => {
    const old = new Set<string>(Object.values(BEFORE_CAPS));
    const b = BUILDERS(true);
    const used = Object.values(b).flatMap((calls) => calls.map((c) => sel(c.data!)));
    expect(used.filter((s) => old.has(s))).toEqual([]);
  });
});

describe("a price that moved (PriceAboveMax)", () => {
  it("is recognised by its name or its four bytes, and nothing else", async () => {
    const { priceMoved, PRICE_ABOVE_MAX_SELECTOR, PRICE_MOVED_LINE } = await import("@/lib/onchain/priceMoved");
    expect(PRICE_ABOVE_MAX_SELECTOR).toBe("0x8b8675a5");
    expect(priceMoved('The contract function "commitPack" reverted. Error: PriceAboveMax(uint256 price, uint256 maxPrice)')).toBe(true);
    expect(priceMoved("execution reverted: 0x8B8675A5000000000000000000000000000000000000000000000000000000000000002a")).toBe(true);
    expect(priceMoved("execution reverted: SoldOut()")).toBe(false);
    expect(priceMoved("User rejected the request.")).toBe(false);
    // Says nothing was charged, and asks for no second look at a $WORD figure.
    expect(PRICE_MOVED_LINE).toMatch(/nothing was charged/);
  });
});
