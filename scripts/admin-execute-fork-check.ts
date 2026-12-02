/**
 * The console's "Execute in wallet", end to end, against the DEPLOYED contracts on a local fork.
 *
 * The button's tests fake the chain, so they can't say whether the calldata the console encodes is
 * what the real contracts accept. This does: on a fork of Base Sepolia it runs the console's own
 * checks (the owner read and the dry run) from the impersonated owner, sends the price keeper batch
 * through the app's write chokepoint (Anvil has no wallet_sendCalls, so this takes the
 * eth_sendTransaction path with the builder suffix), traces it as the button does, and reads
 * `priceKeeper` on all five contracts. It also proves a wrong wallet is refused before any send, and
 * sends the Treasury tab's approve + seed, the seed only after the approve's receipt. Run the fork
 * with block times (`--block-time 2`): with every transaction mined at once, the order can't fail.
 *
 *   anvil --fork-url https://sepolia.base.org --port 8612 --block-time 2
 *   NEXT_PUBLIC_CHAIN_ID=84532 NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8612 npx tsx scripts/admin-execute-fork-check.ts
 *
 * Nothing reaches the real chain, and no real key is used. It refuses an RPC that isn't on this machine.
 */
import { createPublicClient, createTestClient, http, type Hex } from "viem";
import { baseSepolia } from "viem/chains";

const local = (url: string | undefined) => !!url && /^[a-z]+:\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(url);
if (!local(process.env.NEXT_PUBLIC_RPC_URL)) throw new Error("NEXT_PUBLIC_RPC_URL must be a fork on this machine: this check changes the contracts' price keeper.");
if (process.env.NEXT_PUBLIC_CHAIN_ID !== "84532") throw new Error("Set NEXT_PUBLIC_CHAIN_ID=84532 (the fork is Base Sepolia).");

const FORK = process.env.NEXT_PUBLIC_RPC_URL!;
const transport = http(FORK);
const pub = createPublicClient({ chain: baseSepolia, transport });
const anvil = createTestClient({ chain: baseSepolia, transport, mode: "anvil" });
/** A new address for the price keeper: Anvil's second public test account. */
const NEW_KEEPER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const STRANGER = "0x90F79bf6EB2c4f870365E785982E1f101E93b906";

let failed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  ${JSON.stringify(detail, (_k, v) => (typeof v === "bigint" ? String(v) : v))}`}`);
};

async function main() {
  const { BASE_DEPLOYMENTS } = await import("../src/lib/admin/deployments");
  const { CONTRACT_BY_KEY, PRICED_CONTRACTS: PRICED } = await import("../src/lib/admin/contracts");
  const { buildIntent } = await import("../src/lib/admin/tx");
  const { encodeIntent } = await import("../src/lib/admin/encode");
  const { checkSteps, verdictOf } = await import("../src/lib/admin/execute");
  const { ABI_BY_KEY } = await import("../src/lib/admin/abiByKey");
  const { sendCallsAttributed } = await import("../src/lib/onchain/sendCalls");
  const { settleSend } = await import("../src/lib/onchain/traceSend");
  const { BUILDER_DATA_SUFFIX } = await import("../src/lib/onchain/builderCode");

  const keeperAbi = [{ type: "function", name: "priceKeeper", inputs: [], outputs: [{ type: "address" }], stateMutability: "view" }] as const;
  const ownerAbi = [{ type: "function", name: "owner", inputs: [], outputs: [{ type: "address" }], stateMutability: "view" }] as const;
  const at = (k: (typeof PRICED)[number]) => BASE_DEPLOYMENTS.contracts[k] as Hex;
  const owner = (await pub.readContract({ address: at("letters"), abi: ownerAbi, functionName: "owner" })) as Hex;
  console.log(`owner ${owner}`);

  const intents = PRICED.map((k) => {
    const def = CONTRACT_BY_KEY[k];
    return buildIntent(def, def.fns.find((f) => f.fn === "setPriceKeeper")!, at(k), { keeper: NEW_KEEPER });
  });
  const calls = intents.map(encodeIntent);
  const steps = intents.map((intent, i) => ({ intent, call: calls[i], abi: ABI_BY_KEY[intent.contractKey] }));
  const reader = {
    role: async (to: Hex, view: string) =>
      String(await pub.readContract({ address: to, abi: [{ type: "function", name: view, inputs: [], outputs: [{ type: "address" }], stateMutability: "view" }], functionName: view })),
    dryRun: async (from: Hex, call: { to: Hex; data: Hex }) => {
      await pub.call({ account: from, to: call.to, data: call.data });
    },
  };

  // A stranger is refused before anything is sent, by name.
  const strangerChecks = await checkSteps(STRANGER, steps, reader);
  check("a wallet that isn't the owner is refused on all five", strangerChecks.every((c) => c.status === "problem" && c.note?.toLowerCase().includes(owner.toLowerCase())), strangerChecks);

  // The owner passes the owner read and the dry run on all five.
  const ownerChecks = await checkSteps(owner, steps, reader);
  check("the owner passes the checks on all five", ownerChecks.every((c) => c.status === "ok"), ownerChecks);

  // Send through the chokepoint as the impersonated owner.
  await anvil.impersonateAccount({ address: owner });
  await anvil.setBalance({ address: owner, value: 10n ** 18n });
  const provider = { request: (args: { method: string; params?: unknown[] }) => pub.request(args as never) as Promise<unknown> };
  // The console's own rule: the next call goes only after this one landed.
  const waitBetween = async (hash: string) =>
    (await pub.waitForTransactionReceipt({ hash: hash as Hex, timeout: 60_000 })).status === "success";
  const sent = await sendCallsAttributed(provider, owner, calls, { sponsored: false, waitBetween });
  check("Anvil has no wallet_sendCalls, so it went one transaction a call", sent.via === "sendTransaction" && sent.hashes.length === 5, sent);
  if (sent.via === "sendTransaction") {
    const tx = await pub.getTransaction({ hash: sent.hashes[0] as Hex });
    check("each carries the builder suffix", tx.input.endsWith(BUILDER_DATA_SUFFIX.slice(2)), tx.input.slice(-40));
  }

  const trace = await settleSend(
    sent,
    {
      chainId: baseSepolia.id,
      receipt: async (hash) => pub.getTransactionReceipt({ hash }).then((r) => ({ status: r.status }), () => null),
      known: async (hash) => pub.getTransaction({ hash }).then(() => true, () => false),
      callsStatus: async () => Promise.reject(new Error("no batch")),
    },
    { offsetsMs: [0, 1_000, 2_000, 4_000, 8_000] },
  );
  check("the button would say done", verdictOf(trace) === "done", trace);

  for (const k of PRICED) {
    const now = String(await pub.readContract({ address: at(k), abi: keeperAbi, functionName: "priceKeeper" }));
    check(`${k}.priceKeeper is the new keeper`, now.toLowerCase() === NEW_KEEPER.toLowerCase(), now);
  }

  // The Treasury tab's approve + seed, as one batch through the chokepoint. Without batches the
  // seed must wait for the approve's receipt, or a real wallet estimates it against no allowance.
  const word = BASE_DEPLOYMENTS.wordToken as Hex;
  const feeRouter = BASE_DEPLOYMENTS.contracts.feeRouter as Hex;
  const { feeRouterAbi, erc20Abi } = await import("../src/lib/onchain/abis");
  const amount = 1_000n * 10n ** 18n;
  const held = (await pub.readContract({ address: word, abi: erc20Abi, functionName: "balanceOf", args: [owner] })) as bigint;
  check("the owner holds the test $WORD to seed with", held >= amount, String(held));
  const before = (await pub.readContract({ address: feeRouter, abi: feeRouterAbi, functionName: "bountyBalance" })) as bigint;
  const seedIntents = [
    {
      contractKey: "word", contractName: "$WORD", address: word, signature: "approve(address,uint256)", fn: "approve",
      args: [{ name: "spender", type: "address", value: feeRouter }, { name: "amount", type: "uint256", value: String(amount) }],
    },
    {
      contractKey: "feeRouter", contractName: "FeeRouter", address: feeRouter, signature: "seed(uint8,uint256)", fn: "seed",
      args: [{ name: "bucket", type: "uint8", value: "2" }, { name: "amount", type: "uint256", value: String(amount) }],
    },
  ];
  const seedCalls = seedIntents.map(encodeIntent);
  const seedChecks = await checkSteps(owner, seedIntents.map((intent, i) => ({ intent, call: seedCalls[i], abi: ABI_BY_KEY[intent.contractKey] })), reader);
  check("approve is dry-run, seed is not (it needs the approve first)", seedChecks.map((c) => c.status).join() === "ok,skipped", seedChecks);
  const seedSent = await sendCallsAttributed(provider, owner, seedCalls, { sponsored: false, waitBetween });
  const seedLast = seedSent.via === "sendTransaction" ? seedSent.hashes[1] : undefined;
  const seedReceipt = seedLast ? await pub.waitForTransactionReceipt({ hash: seedLast as Hex, timeout: 60_000 }) : null;
  check("the seed landed after its approve", seedReceipt?.status === "success", seedReceipt?.status);
  const after = (await pub.readContract({ address: feeRouter, abi: feeRouterAbi, functionName: "bountyBalance" })) as bigint;
  check("the bounty pool grew by the seed", after - before === amount, { before: String(before), after: String(after) });

  await anvil.stopImpersonatingAccount({ address: owner });

  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
