/**
 * Several letters inside one Word rolled at once, end to end, on a local fork of Base Sepolia
 * (decisions.md #94, "Word cards too"; docs/next-redeploy.md section 7).
 *
 * Base Sepolia's Rolls predates `commitWordRolls`, so mainnet would be the first chain to run it,
 * and Sepolia's Rolls can't be replaced in place: its Letters has locked its list of upgraders, so
 * a new Rolls could never raise a loose letter there (only a whole-suite redeploy gives Sepolia one
 * Rolls with both). This runs it first: on a fork, it puts the NEW Rolls code at the deployed Rolls
 * address (its storage and wiring kept: `fork-rolls-swap.ts` moves the values the new layout
 * shifted), as `round-relay-fork-check.ts` does, then
 *
 *   1. claims a test word whose five letters include one letter twice (under a one-word dictionary
 *      root the fork's Words owner is impersonated to set),
 *   2. rolls two of its letters the way a network without the native call does: the app's own
 *      `commitWordRollsCalls` with no native call (an approval, then one `commitWordRoll` per letter,
 *      sent one at a time as a plain wallet sends them), capped at the price shown (decisions.md
 *      #116: the new code has only the capped calls; the registry's own pick here is the older,
 *      uncapped shape Base Sepolia's real Rolls takes, and the check holds the builder to it),
 *   3. rolls two more the way mainnet will: the same builder with the native call, which must be ONE
 *      `commitWordRolls` transaction with ONE $WORD transfer, including the repeated letter's second
 *      slot,
 *   4. asks the real `/api/roll/reveal` handler to finish each round, and checks the chain: one
 *      Multicall3 transaction from the relayer per round, one outcome event per letter, each the
 *      outcome the route decided, the word's letters raised or not to match, and each letter's pity,
 *   5. and checks the guards: an empty list, a stranger, a repeated position, both slots of one
 *      letter, the other slot while one is open, and a raised slot.
 *
 *   anvil --fork-url https://sepolia.base.org --port 8612
 *   NEXT_PUBLIC_CHAIN_ID=84532 NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8612 npx tsx scripts/word-round-relay-fork-check.ts
 *
 * Run `npm run contracts:build` first (it reads contracts/out/Rolls.sol/Rolls.json). Nothing reaches
 * the real chain, and no real key is used: the buyer, the signer, and the relayer are Anvil's public
 * test accounts, and the fork's owners are impersonated. The test word is NOT a dictionary word (the
 * script refuses to run if it is), so this public file can never name a word held back for a set.
 * It refuses an RPC that isn't on this machine, and any DATABASE_URL.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { StandardMerkleTree } from "@openzeppelin/merkle-tree";
import {
  createPublicClient,
  createTestClient,
  createWalletClient,
  decodeEventLog,
  decodeFunctionData,
  encodeFunctionData,
  erc20Abi,
  http,
  keccak256,
  maxUint256,
  parseAbi,
  stringToBytes,
  toFunctionSelector,
  type Hex,
  type TransactionReceipt,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

const local = (url: string | undefined) => !!url && /^[a-z]+:\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(url);
if (!local(process.env.NEXT_PUBLIC_RPC_URL)) throw new Error("NEXT_PUBLIC_RPC_URL must be a fork on this machine: this check replaces a contract's code.");
if (process.env.DATABASE_URL || process.env.DATABASE_URL_UNPOOLED) throw new Error("Run this with no DATABASE_URL.");
if (process.env.NEXT_PUBLIC_CHAIN_ID !== "84532") throw new Error("Set NEXT_PUBLIC_CHAIN_ID=84532 (the fork is Base Sepolia).");

// Anvil's well-known test keys: public, worthless, and only ever used against a local fork.
const buyer = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
const SIGNER_KEY = "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a";
const RELAYER_KEY = "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6";
const STRANGER = privateKeyToAccount("0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a").address;
const signer = privateKeyToAccount(SIGNER_KEY);
const relayer = privateKeyToAccount(RELAYER_KEY);
process.env.SIGNER_PRIVATE_KEY = SIGNER_KEY;
process.env.SIGNER_DRAW_SECRET = "fork-check-not-a-real-secret";
process.env.RELAYER_PRIVATE_KEY = RELAYER_KEY;

const FORK = process.env.NEXT_PUBLIC_RPC_URL!;
const transport = http(FORK);
const pub = createPublicClient({ chain: baseSepolia, transport });
const anvil = createTestClient({ chain: baseSepolia, transport, mode: "anvil" });
const wallet = createWalletClient({ account: buyer, chain: baseSepolia, transport });
const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";

/**
 * The test word: NOT a dictionary word, on purpose (checked below). Its E is there twice, at slots
 * 2 and 3, so the round can show that the second slot of a repeated letter rolls, and that the
 * other slot waits while one is open (one open roll per owner and letter).
 */
const WORD = "TAEES";
const LETTERS = [...WORD].map((c) => c.charCodeAt(0) - 65); // T A E E S
const PLAIN_ROUND = [0, 1]; // T, A: the way Base Sepolia rolls today
const NATIVE_ROUND = [3, 4]; // E (its SECOND slot), S: the way mainnet will
const OTHER_E = 2;
const TIER = 0;
const SALT = keccak256(stringToBytes("word-round-fork-check"));

let failed = 0;
let passed = 0;
const json = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? String(x) : x));
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  ${json(detail)}`}`);
};

async function main() {
  // imported after the env above is set: the route's modules read it
  const { isWord } = await import("../src/lib/dictionary");
  if (isWord(WORD)) throw new Error(`${WORD} is a dictionary word: pick a string that isn't, so this public file never names a held word.`);
  const A = await import("../src/lib/onchain/addresses");
  const { lettersAbi, rollsAbi, wordsAbi } = await import("../src/lib/onchain/abis");
  const { lettersRevealDigest } = await import("../src/lib/onchain/digests");
  const { signDigest } = await import("../src/lib/onchain/signer");
  const { LEAF_TYPES } = await import("../src/lib/onchain/dictionaryTree");
  const { UNCAPPED_ABI, commitWordRollsCalls } = await import("../src/lib/onchain/actions");
  const { swapInNewRolls } = await import("./fork-rolls-swap");
  const route = await import("../src/app/api/roll/reveal/route");

  const rolls = A.addressOf("rolls");
  const letters = A.addressOf("letters");
  const words = A.addressOf("words");
  const word = A.wordTokenAddress();
  check("this network's registry says its Rolls has no commitWordRolls (Base Sepolia today)", A.rollsHaveWordRounds() === false);

  type Answer = { ok: boolean; error?: string; reveals?: Record<string, unknown>[] };
  const post = async (body: unknown) => {
    const res = await route.POST(new Request("http://local/api/roll/reveal", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "127.0.0.1" }, body: JSON.stringify(body) }));
    return { status: res.status, ...((await res.json()) as Answer) };
  };
  const send = async (to: Hex, data: Hex) => {
    const hash = await wallet.sendTransaction({ to, data });
    const receipt = await pub.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error(`reverted: ${hash}`);
    return receipt;
  };
  const readRolls = <T,>(functionName: string, args: readonly unknown[] = []) =>
    pub.readContract({ address: rolls, abi: rollsAbi, functionName: functionName as never, args: args as never }) as Promise<T>;
  const readWords = <T,>(functionName: string, args: readonly unknown[] = []) =>
    pub.readContract({ address: words, abi: wordsAbi, functionName: functionName as never, args: args as never }) as Promise<T>;
  const asOwnerOf = async (contract: Hex, abi: readonly unknown[], fn: string, args: readonly unknown[]) => {
    const owner = (await pub.readContract({ address: contract, abi: abi as never, functionName: "owner" as never })) as Hex;
    await anvil.setBalance({ address: owner, value: 10n ** 18n });
    await anvil.impersonateAccount({ address: owner });
    const w = createWalletClient({ account: owner, chain: baseSepolia, transport });
    await pub.waitForTransactionReceipt({ hash: await w.writeContract({ address: contract, abi: abi as never, functionName: fn as never, args: args as never }) });
    await anvil.stopImpersonatingAccount({ address: owner });
  };
  const wordBalance = async () => (await pub.readContract({ address: word, abi: erc20Abi, functionName: "balanceOf", args: [buyer.address] })) as bigint;
  const commitsIn = (receipts: TransactionReceipt[]) => {
    const out: { id: bigint; letterIndex: number; kind: number; pity: number }[] = [];
    for (const r of receipts)
      for (const log of r.logs) {
        if (log.address.toLowerCase() !== rolls.toLowerCase()) continue;
        try {
          const ev = decodeEventLog({ abi: rollsAbi, data: log.data, topics: log.topics });
          if (ev.eventName === "RollCommitted") {
            const a = ev.args as unknown as { commitId: bigint; letterIndex: number; kind: number; pity: number };
            out.push({ id: a.commitId, letterIndex: Number(a.letterIndex), kind: Number(a.kind), pity: Number(a.pity) });
          }
        } catch {
          /* another event */
        }
      }
    return out;
  };
  // Every call names the most it may charge (the fee caps): the price shown, unless a check says otherwise.
  const refusal = async (fn: "commitWordRolls" | "commitWordRoll", args: readonly unknown[], from: Hex = buyer.address, maxPrice: bigint = fee) => {
    try {
      await pub.simulateContract({ account: from, address: rolls, abi: rollsAbi, functionName: fn as never, args: [...args, maxPrice] as never });
      return "went through";
    } catch (err) {
      const m = String((err as Error)?.message ?? err);
      return ["NoRolls", "NotBeneficialOwner", "RollOpen", "AlreadyRaised", "PriceAboveMax"].find((e) => m.includes(e)) ?? m.slice(0, 120);
    }
  };
  const params = (roll: bigint) => ({ wei: { roll } }) as never;
  const player = (allowance: bigint) => ({ allowance: { rolls: allowance } }) as never;

  // 1. The new Rolls code at the deployed address, its storage kept (round-relay-fork-check.ts, step 1).
  const kept = async () => ({
    owner: await readRolls<Hex>("owner"),
    signer: await readRolls<Hex>("signer"),
    rollPrice: await readRolls<bigint>("rollPrice"),
    commitCount: await readRolls<bigint>("commitCount"),
    staking: await readRolls<Hex>("staking"),
  });
  const before = await kept();
  const artifact = JSON.parse(readFileSync(resolve(process.cwd(), "contracts/out/Rolls.sol/Rolls.json"), "utf8")) as { bytecode: { object: Hex } };
  const deployHash = await wallet.deployContract({
    abi: rollsAbi,
    bytecode: artifact.bytecode.object,
    args: [await readRolls<Hex>("word"), await readRolls<Hex>("feeRouter"), await readRolls<Hex>("letters"), await readRolls<Hex>("words"), before.rollPrice, before.signer],
  });
  const fresh = (await pub.waitForTransactionReceipt({ hash: deployHash })).contractAddress!;
  const nativeSelector = toFunctionSelector("commitWordRolls(uint256,uint8[])").slice(2);
  check("the deployed Rolls had no commitWordRolls before the swap", !((await pub.getCode({ address: rolls })) ?? "").includes(nativeSelector));
  await swapInNewRolls(pub, anvil, rolls, (await pub.getCode({ address: fresh }))!);
  check("the deployed Rolls keeps its storage under the new code (owner, signer, price, commits, staking)", json(await kept()) === json(before), { before, after: await kept() });
  const fee = before.rollPrice;

  // 2. Letters and Rolls trust the test signer; Words admits the test word; the relayer has gas; the buyer has test $WORD.
  await asOwnerOf(letters, lettersAbi, "setSigner", [signer.address]);
  await asOwnerOf(rolls, rollsAbi, "setSigner", [signer.address]);
  const tree = StandardMerkleTree.of([[WORD, TIER, SALT]], [...LEAF_TYPES.salted]);
  await asOwnerOf(words, wordsAbi, "setDictionaryRoot", [tree.root]);
  await anvil.setBalance({ address: relayer.address, value: 10n ** 18n });
  const packPrice = (await pub.readContract({ address: letters, abi: lettersAbi, functionName: "packPrice" })) as bigint;
  const claimFee = await readWords<bigint>("claimFee", [TIER]);
  const mint = parseAbi(["function mint(address,uint256)"]);
  await send(word, encodeFunctionData({ abi: mint, functionName: "mint", args: [buyer.address, packPrice + claimFee + fee * 20n] }));
  await send(word, encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [letters, packPrice] }));
  await send(word, encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [words, claimFee] }));

  // 3. The word's five letters (a pack revealed with that draw by the test signer), then the claim.
  // The deployed Letters and Words are Base Sepolia's, from before the fee caps: their older calls.
  const commitReceipt = await send(letters, encodeFunctionData({ abi: UNCAPPED_ABI.letters, functionName: "commitPack" }));
  let packId: bigint | null = null;
  for (const log of commitReceipt.logs) {
    if (log.address.toLowerCase() !== letters.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: lettersAbi, data: log.data, topics: log.topics });
      if (ev.eventName === "Committed") packId = (ev.args as unknown as { commitId: bigint }).commitId;
    } catch {
      /* another event */
    }
  }
  if (packId === null) throw new Error("no Committed event");
  const sig = await signDigest(lettersRevealDigest({ letters, commitId: packId, buyer: buyer.address, letterIndexes: LETTERS }));
  await send(letters, encodeFunctionData({ abi: lettersAbi, functionName: "reveal", args: [packId, LETTERS, sig] }));
  await send(letters, encodeFunctionData({ abi: lettersAbi, functionName: "setApprovalForAll", args: [words, true] }));
  await send(words, encodeFunctionData({ abi: UNCAPPED_ABI.words, functionName: "claim", args: [WORD, TIER, SALT, 0, tree.getProof(0) as Hex[]] }));
  const tokenId = BigInt(keccak256(stringToBytes(WORD)));
  const slot = async (pos: number) => readWords<readonly [number, boolean]>("escrowLetter", [tokenId, pos]);
  const slotsBefore = await Promise.all(LETTERS.map((_, pos) => slot(pos)));
  check(
    "the buyer holds the test word, every letter in it lowercase",
    (await readWords<Hex>("ownerOf", [tokenId])).toLowerCase() === buyer.address.toLowerCase() && slotsBefore.every(([li, up], pos) => Number(li) === LETTERS[pos] && up === false),
    slotsBefore,
  );

  // 4. The way a network without the native call rolls: an approval, then one commitWordRoll per
  //    letter, one transaction each. Capped, because the code at the address is the new Rolls.
  const defaultCalls = commitWordRollsCalls(tokenId, PLAIN_ROUND, params(fee), player(0n));
  const sepoliaCalls = commitWordRollsCalls(tokenId, PLAIN_ROUND, params(fee), player(0n), { native: false, capped: false });
  check("with no override the builder follows the registry: separate, uncapped calls on this network", json(defaultCalls) === json(sepoliaCalls));
  check("and those name Base Sepolia's own commitWordRoll(uint256,uint8)", sepoliaCalls.slice(1).every((c) => c.data!.startsWith(toFunctionSelector("commitWordRoll(uint256,uint8)"))));
  const plainCalls = commitWordRollsCalls(tokenId, PLAIN_ROUND, params(fee), player(0n), { native: false, capped: true });
  check("a word roll capped one wei under the price is refused (PriceAboveMax)", (await refusal("commitWordRoll", [tokenId, PLAIN_ROUND[0]], buyer.address, fee - 1n)) === "PriceAboveMax");
  const approval = decodeFunctionData({ abi: erc20Abi, data: plainCalls[0].data! });
  const commitSel = toFunctionSelector("commitWordRoll(uint256,uint8,uint256)");
  check(
    "the separate calls are one approval (to the most, once) and then one commitWordRoll per letter",
    plainCalls.length === 3 &&
      plainCalls[0].to.toLowerCase() === word.toLowerCase() &&
      approval.functionName === "approve" &&
      approval.args[0].toLowerCase() === rolls.toLowerCase() &&
      approval.args[1] === maxUint256 &&
      plainCalls.slice(1).every((c) => c.to.toLowerCase() === rolls.toLowerCase() && c.data!.startsWith(commitSel)),
    plainCalls,
  );
  const plainBefore = await wordBalance();
  const plainReceipts: TransactionReceipt[] = [];
  for (const c of plainCalls) plainReceipts.push(await send(c.to as Hex, c.data!));
  const plainCommits = commitsIn(plainReceipts);
  check("a plain wallet sent three transactions: the approval and one per letter", plainReceipts.length === 3);
  check(
    "they made two word commits, in the order given, with consecutive ids",
    plainCommits.length === 2 && plainCommits.every((c, k) => c.kind === 1 && c.letterIndex === LETTERS[PLAIN_ROUND[k]] && c.id === plainCommits[0].id + BigInt(k)),
    plainCommits,
  );
  check("and took two full roll fees", plainBefore - (await wordBalance()) === fee * 2n, { paid: plainBefore - (await wordBalance()), fee });

  // 5. The guards (the approval above lets a simulation get past the fee).
  check("an empty list is refused (NoRolls)", (await refusal("commitWordRolls", [tokenId, []])) === "NoRolls");
  check("a stranger can't roll the word's letters (NotBeneficialOwner)", (await refusal("commitWordRolls", [tokenId, [4]], STRANGER)) === "NotBeneficialOwner");
  check("a repeated position is refused (RollOpen)", (await refusal("commitWordRolls", [tokenId, [4, 4]])) === "RollOpen");
  check("both slots of one letter in one round are refused (RollOpen)", (await refusal("commitWordRolls", [tokenId, [OTHER_E, NATIVE_ROUND[0]]])) === "RollOpen");

  // 6. The route finishes a round: ONE relayer transaction, and the chain applies each outcome decided.
  const finish = async (label: string, commits: { id: bigint; letterIndex: number; pity: number }[], positions: number[]) => {
    const ids = commits.map((c) => String(c.id));
    const plain = await post({ commitIds: ids });
    const decided = (plain.reveals ?? []).map((r) => r.success as boolean);
    check(`${label}: without relay, a signature and an outcome for each roll, in order`, plain.ok && plain.reveals?.length === ids.length && plain.reveals.every((r, k) => r.commitId === ids[k] && typeof r.signature === "string" && typeof r.success === "boolean"), plain);
    const nonce = await pub.getTransactionCount({ address: relayer.address });
    const relayed = await post({ commitIds: ids, relay: true });
    const reveals = relayed.reveals ?? [];
    check(`${label}: relayed, each answer “mined”, with no signatures`, relayed.ok && reveals.length === ids.length && reveals.every((r) => r.relayed === "mined" && r.signature === undefined), relayed);
    check(`${label}: each outcome is the one the route decided`, reveals.every((r, k) => r.success === decided[k]), { decided, got: reveals.map((r) => r.success) });
    check(`${label}: in one transaction from the relayer`, (await pub.getTransactionCount({ address: relayer.address })) === nonce + 1);
    const txHash = reveals[0]?.txHash as Hex;
    const tx = await pub.getTransaction({ hash: txHash });
    const receipt = await pub.getTransactionReceipt({ hash: txHash });
    let outcomes = 0;
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== rolls.toLowerCase()) continue;
      try {
        const ev = decodeEventLog({ abi: rollsAbi, data: log.data, topics: log.topics });
        if (ev.eventName === "RollSucceeded" || ev.eventName === "RollFailed") outcomes++;
      } catch {
        /* another event */
      }
    }
    check(`${label}: sent to Multicall3, with one outcome event per letter`, tx.to?.toLowerCase() === MULTICALL3.toLowerCase() && outcomes === ids.length, { to: tx.to, outcomes });
    console.log(`NOTE  ${label}: the relayed reveals used ${receipt.gasUsed} gas (${decided.filter(Boolean).length} of ${ids.length} raised)`);
    const slots = await Promise.all(positions.map((pos) => slot(pos)));
    const pity = await Promise.all(commits.map((c) => readRolls<number>("pityOf", [buyer.address, c.letterIndex])));
    check(
      `${label}: each raised slot is UPPERCASE now, each miss is lowercase, and each letter's pity follows its own result`,
      positions.every((_, k) => slots[k][1] === decided[k] && Number(pity[k]) === (decided[k] ? 0 : commits[k].pity + 1)),
      { decided, slots, pity },
    );
    return { ids, decided };
  };
  const plainRound = await finish("the separate calls", plainCommits, PLAIN_ROUND);

  // 7. The way mainnet will roll: the same builder with the native call. ONE transaction, ONE transfer.
  const allowance = (await pub.readContract({ address: word, abi: erc20Abi, functionName: "allowance", args: [buyer.address, rolls] })) as bigint;
  const nativeCalls = commitWordRollsCalls(tokenId, NATIVE_ROUND, params(fee), player(allowance), { native: true, capped: true });
  check(
    "with the approval in place, the native builder makes ONE call: commitWordRolls on Rolls",
    nativeCalls.length === 1 && nativeCalls[0].to.toLowerCase() === rolls.toLowerCase() && nativeCalls[0].data!.startsWith(toFunctionSelector("commitWordRolls(uint256,uint8[],uint256)")),
    nativeCalls,
  );
  const nativeBefore = await wordBalance();
  const nativeReceipt = await send(nativeCalls[0].to as Hex, nativeCalls[0].data!);
  const nativeCommits = commitsIn([nativeReceipt]);
  check(
    "one transaction made two word commits, in the order given, with consecutive ids (the repeated letter's second slot among them)",
    nativeCommits.length === 2 && nativeCommits.every((c, k) => c.kind === 1 && c.letterIndex === LETTERS[NATIVE_ROUND[k]] && c.id === nativeCommits[0].id + BigInt(k)),
    nativeCommits,
  );
  const stored = await Promise.all(nativeCommits.map((c) => readRolls<readonly [Hex, number, number, number, boolean, number, bigint]>("commits", [c.id])));
  check("each commit names the word and its own slot", stored.every((s, k) => s[6] === tokenId && Number(s[3]) === NATIVE_ROUND[k] && s[0].toLowerCase() === buyer.address.toLowerCase()), stored);
  let transfers = 0;
  for (const log of nativeReceipt.logs) {
    if (log.address.toLowerCase() !== word.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: erc20Abi, data: log.data, topics: log.topics });
      if (ev.eventName === "Transfer" && (ev.args as { from: Hex }).from.toLowerCase() === buyer.address.toLowerCase()) transfers++;
    } catch {
      /* another event */
    }
  }
  check("and took both fees in ONE $WORD transfer from the buyer", transfers === 1 && nativeBefore - (await wordBalance()) === fee * 2n, { transfers, paid: nativeBefore - (await wordBalance()), fee });
  console.log(`NOTE  the native commit used ${nativeReceipt.gasUsed} gas for two letters (the separate calls: ${plainReceipts.slice(1).map((r) => r.gasUsed).join(" + ")})`);
  check("while one slot of a letter has an open roll, its other slot waits (RollOpen), in a round or alone", (await refusal("commitWordRolls", [tokenId, [OTHER_E]])) === "RollOpen" && (await refusal("commitWordRoll", [tokenId, OTHER_E])) === "RollOpen");
  const nativeRound = await finish("the native call", nativeCommits, NATIVE_ROUND);

  // 8. A raised slot can't be rolled again, and asking again sends nothing.
  const rolled = [...PLAIN_ROUND, ...NATIVE_ROUND];
  const raisedPos = rolled.find((_, k) => [...plainRound.decided, ...nativeRound.decided][k]);
  if (raisedPos === undefined) console.log("NOTE  no letter was raised this run, so the AlreadyRaised check was skipped (each run draws anew)");
  else check("a raised slot is refused (AlreadyRaised)", (await refusal("commitWordRolls", [tokenId, [raisedPos]])) === "AlreadyRaised");
  const nonce = await pub.getTransactionCount({ address: relayer.address });
  const again = await post({ commitIds: [...plainRound.ids, ...nativeRound.ids], relay: true });
  check("a second ask answers “already” for each, and nothing is sent", again.ok && (again.reveals ?? []).every((r) => r.relayed === "already") && (await pub.getTransactionCount({ address: relayer.address })) === nonce, again);

  // A run where no letter is raised skips the AlreadyRaised check, so the tally can be one short.
  console.log(failed ? `\n${failed} of ${passed + failed} FAILED` : `\nall ${passed} passed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
