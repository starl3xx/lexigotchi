import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve, relative } from "node:path";

/**
 * Builder-code attribution is mandatory (CLAUDE.md): every on-chain write the app originates must
 * carry our ERC-8021 suffix, which means routing through `sendCallsAttributed`.
 *
 * The failure mode this guards is SILENT. wagmi's `useWriteContract` / `useSendTransaction` are the
 * ergonomic, obvious way to send a transaction — and they omit the suffix. The tx still succeeds;
 * it's just uncredited, so we forfeit Base builder rewards with nothing visibly broken to notice.
 * A comment can't catch that. This test can.
 *
 * If you're adding a legitimate exception, add the file to ALLOWED and say why.
 */

const ROOT = resolve(__dirname, "..");
const SRC = resolve(ROOT, "src");

/** Only the chokepoint itself may talk to the wallet's write methods. */
const ALLOWED = new Set([
  "src/lib/onchain/sendCalls.ts",
  // The keeper signs with its own server key (viem writeContract), not a player's wallet, so it
  // can't route through the wallet chokepoint. Each of its writes passes `dataSuffix:
  // BUILDER_DATA_SUFFIX` instead; the test below holds it to that.
  "src/lib/keeper/jobs.ts",
  // The price keeper's run (decisions.md #78), from its own server key, for the same reason.
  "src/lib/keeper/repegRun.ts",
  // The roll relayer (decisions.md #14) sends Rolls.reveal from its own server key, for the same
  // reason, and on the test network a little test ETH for gas (decisions.md #134); the test below
  // holds its writes and its sends to the builder suffix too.
  "src/lib/onchain/relayer.ts",
]);

/** APIs that send a transaction without our attribution suffix. */
const FORBIDDEN = [
  "useWriteContract",
  "useSendTransaction",
  "useSendCalls",
  "wallet_sendCalls",
  "eth_sendTransaction",
  "writeContract",
  "sendTransaction",
];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

/** Strip comments and string literals so prose about the rule doesn't trip the rule. */
function stripNonCode(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\]|\\.)*'/g, "''")
    .replace(/`(?:[^`\\]|\\.)*`/g, "``");
}

describe("no on-chain write bypasses the attributed chokepoint", () => {
  const files = walk(SRC);

  it("scans a non-trivial number of source files (guards against a broken walk)", () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it("finds no write API outside src/lib/onchain/sendCalls.ts", () => {
    const violations: string[] = [];
    for (const file of files) {
      const rel = relative(ROOT, file);
      if (ALLOWED.has(rel)) continue;
      const code = stripNonCode(readFileSync(file, "utf8"));
      for (const api of FORBIDDEN) {
        // Word-boundary match so `sendTransaction` doesn't fire on `sendTransactionPlan`.
        if (new RegExp(`\\b${api}\\b`).test(code)) violations.push(`${rel} → ${api}`);
      }
    }
    expect(violations, `Route these through sendCallsAttributed():\n  ${violations.join("\n  ")}`).toEqual([]);
  });

  it("the chokepoint itself still carries the builder suffix", () => {
    const chokepoint = readFileSync(resolve(ROOT, "src/lib/onchain/sendCalls.ts"), "utf8");
    expect(chokepoint).toMatch(/builderCapabilities/);
    expect(chokepoint).toMatch(/appendBuilderSuffix/);
  });

  it.each(["lib/keeper/jobs.ts", "lib/keeper/repegRun.ts", "lib/onchain/relayer.ts"])("server-key writes in %s still carry the builder code", (file) => {
    const src = readFileSync(resolve(SRC, file), "utf8");
    const writes = src.match(/writeContract\(\{/g)?.length ?? 0;
    const suffixed = src.match(/writeContract\(\{\s*dataSuffix: BUILDER_DATA_SUFFIX/g)?.length ?? 0;
    expect(writes).toBeGreaterThan(0);
    expect(suffixed).toBe(writes);
    // A plain send (the relayer's test-ETH drip) carries the code as its whole calldata.
    const sends = src.match(/sendTransaction\(\{/g)?.length ?? 0;
    const sendsSuffixed = src.match(/sendTransaction\(\{\s*data: BUILDER_DATA_SUFFIX/g)?.length ?? 0;
    expect(sendsSuffixed).toBe(sends);
  });
});
