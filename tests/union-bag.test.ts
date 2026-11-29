import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { wordsAbi } from "@/lib/onchain/abis";
import { bagWalletsOf, spelledBy, unionSpelled, unionWords, sumLetterCounts } from "@/lib/onchain/unionBag";
import type { ChainWord } from "@/lib/onchain/reads";

const CONNECTED = "0xAAAAaaaaAAAAaaaaAAAAaaaaAAAAaaaaAAAAaaaa";
const LINKED = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

const word = (w: string, tokenId: bigint): ChainWord => ({
  word: w,
  tokenId,
  upper: [false, false, false, false, false],
  staked: false,
  daysUnfed: 0,
  lastFedAt: 0,
  prestigeLevel: 0,
  prestigePity: 0,
});

describe("bagWalletsOf — one bag's wallet set", () => {
  it("puts the connected wallet first and dedupes case-insensitively", () => {
    const bag = bagWalletsOf(CONNECTED, [CONNECTED.toUpperCase().replace("0X", "0x"), LINKED]);
    expect(bag).toEqual([CONNECTED.toLowerCase(), LINKED]);
  });

  it("is just the connected wallet when nothing is linked", () => {
    expect(bagWalletsOf(CONNECTED, null)).toEqual([CONNECTED.toLowerCase()]);
    expect(bagWalletsOf(CONNECTED, [])).toEqual([CONNECTED.toLowerCase()]);
  });

  it("is empty with no connection — the bag needs a wallet to exist", () => {
    expect(bagWalletsOf(undefined, [LINKED])).toEqual([LINKED]);
    expect(bagWalletsOf(undefined, null)).toEqual([]);
  });
});

describe("unionWords — one collection per human", () => {
  it("merges wallets and tags mine/holder correctly", () => {
    const out = unionWords(
      [
        { wallet: CONNECTED.toLowerCase() as `0x${string}`, words: [word("ABOUT", 1n)] },
        { wallet: LINKED as `0x${string}`, words: [word("CRANE", 2n)] },
      ],
      CONNECTED,
    );
    expect(out).toHaveLength(2);
    const about = out.find((w) => w.word === "ABOUT")!;
    const crane = out.find((w) => w.word === "CRANE")!;
    expect(about.mine).toBe(true);
    expect(crane.mine).toBe(false);
    expect(crane.holder).toBe(LINKED);
  });

  it("dedupes by tokenId with the CONNECTED wallet's attribution winning", () => {
    // Mid-transfer, two reads can briefly both claim a word. `mine` must err toward what a
    // transaction would find — the connected wallet's view.
    const out = unionWords(
      [
        { wallet: LINKED as `0x${string}`, words: [word("ABOUT", 1n)] },
        { wallet: CONNECTED.toLowerCase() as `0x${string}`, words: [word("ABOUT", 1n)] },
      ],
      CONNECTED,
    );
    expect(out).toHaveLength(1);
    expect(out[0].mine).toBe(true);
  });

  it("everything is mine when the bag is a single wallet", () => {
    const out = unionWords(
      [{ wallet: CONNECTED.toLowerCase() as `0x${string}`, words: [word("ABOUT", 1n), word("CRANE", 2n)] }],
      CONNECTED,
    );
    expect(out.every((w) => w.mine)).toBe(true);
  });
});

describe("sumLetterCounts", () => {
  it("sums element-wise across 52 slots and tolerates short arrays", () => {
    const a = Array.from({ length: 52 }, (_, i) => i);
    const b = Array.from({ length: 52 }, () => 1);
    const sum = sumLetterCounts([a, b]);
    expect(sum[0]).toBe(1);
    expect(sum[51]).toBe(52);
    // A failed linked-wallet read degrades to [] — the union must not NaN.
    expect(sumLetterCounts([a, []])).toEqual(a);
    expect(sumLetterCounts([])).toEqual(Array.from({ length: 52 }, () => 0));
  });
});

// The count behind the card faces that open by words (lib/scenes). The owner, 2026-11-28, of a count
// that took every word ever held: "bought words shouldn't count". His plan says "words spelled".
describe("words spelled: the claims that name the player's wallets", () => {
  const ME = "0x00000000000000000000000000000000000000Aa";
  const MINE_TOO = "0x00000000000000000000000000000000000000bb"; // a wallet linked into the same profile
  const OTHER = "0x00000000000000000000000000000000000000cc";
  // The Words contract's `Claimed` events: who sent each claim (the event's `owner`), for which word.
  const claims = [
    { tokenId: "11", claimer: ME }, // spelled by me, and still mine
    { tokenId: "22", claimer: ME }, // spelled by me, then DISSOLVED
    { tokenId: "33", claimer: ME }, // spelled by me, then SOLD on the Market
    { tokenId: "44", claimer: OTHER }, // spelled by someone else: I BOUGHT it
    { tokenId: "55", claimer: OTHER }, // spelled by someone else: they SENT it to me
    { tokenId: "66", claimer: ME }, // spelled by me, then MOVED to my linked wallet
    { tokenId: "77", claimer: MINE_TOO }, // spelled by my linked wallet
    { tokenId: "22", claimer: ME }, // "22" again: spelled a second time after the dissolve
  ];
  /** One profile's count, as the chain store makes it: each wallet's claims, then the union. */
  const count = (...wallets: string[]) => unionSpelled(wallets.map((w) => ({ spelled: spelledBy(claims, w) })));

  it("counts a word the player spelled", () => {
    expect(spelledBy(claims, ME)).toContain("11");
  });

  it("does not count a word the player bought, nor one another player sent them", () => {
    // Both reach a wallet by a transfer, with no claim of its own: the old count (every word ever
    // held, read from the transfers in) took them.
    expect(spelledBy(claims, ME)).not.toContain("44");
    expect(spelledBy(claims, ME)).not.toContain("55");
    expect(count(ME)).toBe(4); // 11, 22, 33, 66
  });

  it("still counts a spelled word that was dissolved or sold (starl3xx: \"unlock should stay open ... even if one is dissolved\")", () => {
    expect(spelledBy(claims, ME)).toEqual(expect.arrayContaining(["22", "33"]));
  });

  it("counts a word spelled twice once: dissolved and spelled again is one word", () => {
    expect(spelledBy(claims, ME).filter((id) => id === "22")).toHaveLength(1);
    expect(spelledBy([{ tokenId: "22", claimer: ME }, { tokenId: "22", claimer: MINE_TOO }], ME)).toEqual(["22"]);
    // by another of the player's wallets the second time: still one word for the profile
    expect(unionSpelled([{ spelled: ["22"] }, { spelled: ["22"] }])).toBe(1);
  });

  it("counts a word spelled in one wallet and moved to a linked one once, for the profile", () => {
    // The move is a transfer to the linked wallet, which claimed nothing: "66" is the first wallet's alone.
    expect(spelledBy(claims, MINE_TOO)).toEqual(["77"]);
    expect(count(ME, MINE_TOO)).toBe(5); // 11, 22, 33, 66, and the linked wallet's 77
  });

  it("matches a wallet whatever its letters' case, and never another wallet", () => {
    expect(spelledBy(claims, ME.toLowerCase())).toEqual(spelledBy(claims, ME.toUpperCase().replace("0X", "0x")));
    expect(spelledBy(claims, OTHER).sort()).toEqual(["44", "55"]);
    expect(spelledBy(claims, "0x00000000000000000000000000000000000000dd")).toEqual([]);
  });

  it("is zero for an empty bag or failed reads", () => {
    expect(unionSpelled([])).toBe(0);
    expect(unionSpelled([{ spelled: [] }])).toBe(0);
    expect(spelledBy([], ME)).toEqual([]);
  });

  it("is read from the generated ABI's Claimed event, in the scan the bag already makes (never a hand copy, never a second scan)", () => {
    const src = readFileSync("src/lib/onchain/reads.ts", "utf8");
    expect(src).toContain('const CLAIMED_EVENT = getAbiItem({ abi: wordsAbi, name: "Claimed" });');
    expect(src).toContain("spelledBy(claimedAll.map((l) => ({ tokenId: String(l.args.tokenId), claimer: String(l.args.owner) })), player)");
    expect(src.match(/event: CLAIMED_EVENT/g)).toHaveLength(1); // one Claimed scan in the words read
    // the event names its claimer as `owner`: the wallet that sent the claim
    const claimed = wordsAbi.find((x) => x.type === "event" && x.name === "Claimed");
    expect(claimed && "inputs" in claimed ? claimed.inputs.map((i) => i.name) : []).toEqual(["tokenId", "owner", "word", "upperMask"]);
  });
});
