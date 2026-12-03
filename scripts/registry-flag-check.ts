/**
 * Checks that a network's registry flags match the contracts it names (src/lib/onchain/registryFlags.ts).
 *
 *   npm run registry:check -- --network base-sepolia
 *   npm run registry:check -- --network base --rpc <a Base mainnet RPC URL>
 *   npm run registry:check -- --network base --registry <a draft registry file>
 *
 * It reads each contract's deployed code and looks for the functions each flag promises: a flag that
 * is true on a contract without them, or false on a contract with them, fails. Run it before the
 * registry PR of a redeploy merges (docs/next-redeploy.md): the app trusts the flags and never asks
 * the chain. Read-only: it sends nothing and uses no key. Exits 1 on any failure.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createPublicClient, http, type Hex } from "viem";
import { FLAG_CONTRACTS, checkRegistryFlags, type FlagContract, type RegistryFlags } from "../src/lib/onchain/registryFlags";

const NETWORKS = {
  base: { chainId: 8453, file: "config/deployments.json", rpc: "https://mainnet.base.org" },
  "base-sepolia": { chainId: 84532, file: "config/deployments.base-sepolia.json", rpc: "https://sepolia.base.org" },
} as const;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const network = arg("network") as keyof typeof NETWORKS | undefined;
  if (!network || !(network in NETWORKS)) throw new Error(`Pass --network ${Object.keys(NETWORKS).join(" or ")}.`);
  const net = NETWORKS[network];
  const file = resolve(process.cwd(), arg("registry") ?? net.file);
  const registry = JSON.parse(readFileSync(file, "utf8")) as RegistryFlags & { chainId?: number };
  if (registry.chainId !== net.chainId) throw new Error(`${file} says chainId ${registry.chainId}, not ${network}'s ${net.chainId}.`);

  const client = createPublicClient({ transport: http(arg("rpc") ?? net.rpc) });
  const onChain = await client.getChainId();
  if (onChain !== net.chainId) throw new Error(`The RPC is chain ${onChain}, not ${network}'s ${net.chainId}.`);

  const codeOf: Partial<Record<FlagContract, Hex | null>> = {};
  for (const c of FLAG_CONTRACTS) {
    const address = registry.contracts?.[c];
    codeOf[c] = address ? ((await client.getCode({ address: address as Hex })) ?? "0x") : null;
  }

  console.log(`${network} (chain ${net.chainId}), ${file.replace(`${process.cwd()}/`, "")}`);
  const verdicts = checkRegistryFlags(registry, codeOf);
  for (const v of verdicts) console.log(v.ok ? `PASS  ${v.note}` : `FAIL  ${v.problem}`);
  console.log("NOTE  answerPool names data, not code: the keeper's onchain check covers it.");
  const failed = verdicts.filter((v) => !v.ok).length;
  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
