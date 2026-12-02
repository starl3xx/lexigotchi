/**
 * How the console's `cast send` commands sign, chosen once in the Deployments tab and kept in this
 * browser. The owner is a hardware wallet (a Ledger since 2026-12-01), so the default
 * is `--ledger`; a Foundry keystore account (`cast wallet import <name> --interactive`) is the other
 * choice. Never a private key: a command with a key in it would sit in a shell's history.
 *
 * The RPC is the network's public endpoint on a test network, and `$BASE_RPC` (a dedicated
 * endpoint the operator exports) on mainnet, where a round-robin public RPC races nonces.
 */

export type CastSigner = { mode: "ledger"; path?: string } | { mode: "account"; name: string };

export const DEFAULT_CAST_SIGNER: CastSigner = { mode: "ledger" };

const KEY = "lexigotchi:castSigner";

/** A Ledger Live account path, or an account name a shell can take bare. */
const PATH_RE = /^m(\/\d+'?)+$/;
const NAME_RE = /^[A-Za-z0-9_.-]{1,64}$/;

export function parseCastSigner(raw: unknown): CastSigner {
  if (raw && typeof raw === "object") {
    const r = raw as Record<string, unknown>;
    if (r.mode === "account" && typeof r.name === "string" && NAME_RE.test(r.name)) return { mode: "account", name: r.name };
    if (r.mode === "ledger") return typeof r.path === "string" && PATH_RE.test(r.path) ? { mode: "ledger", path: r.path } : { mode: "ledger" };
  }
  return DEFAULT_CAST_SIGNER;
}

export function loadCastSigner(): CastSigner {
  if (typeof window === "undefined") return DEFAULT_CAST_SIGNER;
  try {
    return parseCastSigner(JSON.parse(window.localStorage.getItem(KEY) ?? "null"));
  } catch {
    return DEFAULT_CAST_SIGNER;
  }
}

export function saveCastSigner(s: CastSigner): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(parseCastSigner(s)));
    window.dispatchEvent(new Event("lexi:castSigner"));
  } catch {
    /* storage unavailable: the default stays */
  }
}

/** The signing flags for `s`. */
export function signerFlags(s: CastSigner): string {
  if (s.mode === "account") return `--account ${s.name}`;
  return s.path ? `--ledger --mnemonic-derivation-path "${s.path}"` : "--ledger";
}

/**
 * The RPC flag: always `$BASE_RPC`, this network's own dedicated RPC (a Base Sepolia one on the test
 * network). Never a public RPC: public ones disagree about nonces under load, and a deploy that
 * raced one misrouted every fee for good (the Launch tab's note; Bugbot on #537).
 */
export function rpcFlag(): string {
  return `--rpc-url "$BASE_RPC"`;
}
