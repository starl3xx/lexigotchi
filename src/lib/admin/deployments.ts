/**
 * Deployment registry — the bridge between the off-chain admin UI and the on-chain suite.
 *
 * The committed baseline lives in `config/deployments*.json`, one file a network. The operator can
 * also paste addresses into the admin Deployments tab: those are kept in this browser (localStorage)
 * as the fields that DIFFER from the committed file, stamped with that file's suite (`baseStamp`).
 * When the committed file names another suite (a redeploy's registry PR), the saved fields are
 * dropped, so an address pasted for an earlier suite can never mask the one the game runs on.
 * Every tab reads the merged registry; `overrides()` names the fields that differ (the status
 * strip says so on every tab). Once the addresses are known for good, export the WHOLE file from
 * the Deployments tab (`exportRegistry`: every flag and the Shop block kept) and commit it.
 */
import baseMainnet from "../../../config/deployments.json";
import baseSepolia from "../../../config/deployments.base-sepolia.json";
import { NETWORK } from "@/lib/onchain/network";
import { isAddress } from "./format";

/** The committed registry for the ACTIVE network (see lib/onchain/network). */
const baseline = NETWORK.key === "base-sepolia" ? baseSepolia : baseMainnet;

/** The committed registry file for the active network: where an operator pastes the addresses. */
export const REGISTRY_FILE = `config/deployments${NETWORK.key === "base-sepolia" ? ".base-sepolia" : ""}.json`;

export type ContractKey =
  | "feeRouter"
  | "letters"
  | "words"
  | "rolls"
  | "staking"
  | "prestige"
  | "answerChain"
  | "jackpot"
  | "yieldDistributor"
  | "bounty"
  | "saleFees"
  /** The Shop (decisions.md #22): beside the suite, in the registry's `shop` block. */
  | "shop"
  /** The ERC-1155 each Shop purchase mints (the registry's `shop.cosmetics`). */
  | "cosmetics"
  /** A Shop item's one-time $WORD fee, e.g. the Collector's case (decisions.md #90; `shop.itemFees`). */
  | "itemFees"
  /** The weekend Letterpress beside the suite (`letterpress.address`). */
  | "letterpress";

/** `priceKeeper` moves the onchain prices (repeg); a registry written before it existed has none. */
export type RoleKey = "treasury" | "signer" | "keeper" | "owner" | "priceKeeper";

export interface Deployments {
  network: string;
  chainId: number;
  deployedAt: string | null;
  wordToken: string;
  roles: Record<RoleKey, string | null>;
  contracts: Record<ContractKey, string | null>;
}

// Namespaced by chain id: a testnet session's pasted addresses must never surface in a mainnet
// build, where they would silently point operator transactions at the wrong contracts.
const STORAGE_KEY = `lexigotchi:deployments:${NETWORK.id}`;

/** The game's suite: what "deployed" means for the game (the Shop is not part of it). */
export const SUITE_KEYS: ContractKey[] = [
  "feeRouter",
  "letters",
  "words",
  "rolls",
  "staking",
  "prestige",
  "answerChain",
  "jackpot",
  "yieldDistributor",
  "bounty",
  "saleFees",
];

/** The contracts beside the suite, in the registry's `shop` block (their key there is the same). */
export const SHOP_KEYS: ContractKey[] = ["shop", "cosmetics", "itemFees"];

/** Every contract the console knows: the suite, the Shop's, and the weekend Letterpress. */
export const CONTRACT_KEYS: ContractKey[] = [...SUITE_KEYS, ...SHOP_KEYS, "letterpress"];

export const ROLE_KEYS: RoleKey[] = ["treasury", "signer", "keeper", "owner", "priceKeeper"];

/** The committed baseline (server + client). */
export const BASE_DEPLOYMENTS: Deployments = {
  network: baseline.network,
  chainId: baseline.chainId,
  deployedAt: baseline.deployedAt,
  wordToken: baseline.wordToken,
  // Every role present, null where the file has none (mainnet's predates priceKeeper).
  roles: { priceKeeper: null, ...(baseline.roles as Partial<Deployments["roles"]>) } as Deployments["roles"],
  contracts: {
    ...(baseline.contracts as Omit<Deployments["contracts"], "shop" | "cosmetics" | "itemFees" | "letterpress">),
    ...shopAddresses(baseline as { shop?: Record<string, unknown> }),
    letterpress: letterpressAddrOf(baseline as { letterpress?: Record<string, unknown> }),
  },
};

function letterpressAddrOf(file: { letterpress?: Record<string, unknown> }): string | null {
  const a = file.letterpress?.address;
  return typeof a === "string" ? a : null;
}

/** The Shop block's contract addresses (null where the network has none). */
function shopAddresses(file: { shop?: Record<string, unknown> }): Record<"shop" | "cosmetics" | "itemFees", string | null> {
  const block = file.shop ?? {};
  const addr = (k: string) => (typeof block[k] === "string" ? (block[k] as string) : null);
  return { shop: addr("shop"), cosmetics: addr("cosmetics"), itemFees: addr("itemFees") };
}

/**
 * The committed file's suite, which saved fields belong to: its first block and its FeeRouter.
 * A redeploy changes both, so a redeploy's registry PR drops every field saved before it.
 */
export const BASE_STAMP = `${NETWORK.id}:${(baseline as { deployBlock?: number | null }).deployBlock ?? "none"}:${(
  baseline.contracts.feeRouter ?? "none"
).toLowerCase()}`;

function plainObject(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** Overlay only known keys with string|null values onto the baseline (ignores corrupt/foreign data). */
function mergeAddrs<K extends string>(
  src: Record<string, unknown>,
  keys: readonly K[],
  base: Record<K, string | null>,
): Record<K, string | null> {
  const out = { ...base };
  for (const k of keys) {
    const val = src[k];
    if (typeof val === "string" || val === null) out[k] = val as string | null;
  }
  return out;
}

/** What a browser keeps: the fields that differ from the committed file, and that file's suite. */
interface SavedOverrides {
  baseStamp: string;
  deployedAt?: string | null;
  wordToken?: string;
  roles?: Partial<Record<RoleKey, string | null>>;
  contracts?: Partial<Record<ContractKey, string | null>>;
}

/** This browser's saved fields, when they were saved for the committed suite (else dropped). */
function readSaved(): SavedOverrides | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = plainObject(JSON.parse(raw));
    // Saved for another suite, or in the old whole-registry shape (no stamp): it would mask the
    // committed addresses, so it is dropped, never merged.
    if (saved.baseStamp !== BASE_STAMP) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return {
      baseStamp: BASE_STAMP,
      deployedAt: typeof saved.deployedAt === "string" ? saved.deployedAt : undefined,
      wordToken: typeof saved.wordToken === "string" ? saved.wordToken : undefined,
      roles: plainObject(saved.roles) as SavedOverrides["roles"],
      contracts: plainObject(saved.contracts) as SavedOverrides["contracts"],
    };
  } catch {
    return null;
  }
}

/** Read the effective registry: the committed file with this browser's saved fields over it. */
export function loadDeployments(): Deployments {
  const saved = readSaved();
  if (!saved) return BASE_DEPLOYMENTS;
  return {
    ...BASE_DEPLOYMENTS,
    deployedAt: saved.deployedAt ?? BASE_DEPLOYMENTS.deployedAt,
    wordToken: saved.wordToken ?? BASE_DEPLOYMENTS.wordToken,
    roles: mergeAddrs(saved.roles ?? {}, ROLE_KEYS, BASE_DEPLOYMENTS.roles),
    contracts: mergeAddrs(saved.contracts ?? {}, CONTRACT_KEYS, BASE_DEPLOYMENTS.contracts),
  };
}

const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();

/** One field that differs from the committed registry. */
export interface Override {
  field: string;
  label: string;
  committed: string | null;
  here: string | null;
}

/** Every field of `d` that differs from the committed registry, for the strip's warning. */
export function overrides(d: Deployments): Override[] {
  const out: Override[] = [];
  if (!same(d.deployedAt, BASE_DEPLOYMENTS.deployedAt))
    out.push({ field: "deployedAt", label: "deploy date", committed: BASE_DEPLOYMENTS.deployedAt, here: d.deployedAt });
  if (!same(d.wordToken, BASE_DEPLOYMENTS.wordToken))
    out.push({ field: "wordToken", label: "$WORD token", committed: BASE_DEPLOYMENTS.wordToken, here: d.wordToken });
  for (const k of ROLE_KEYS)
    if (!same(d.roles[k], BASE_DEPLOYMENTS.roles[k]))
      out.push({ field: `roles.${k}`, label: `role ${k}`, committed: BASE_DEPLOYMENTS.roles[k], here: d.roles[k] });
  for (const k of CONTRACT_KEYS)
    if (!same(d.contracts[k], BASE_DEPLOYMENTS.contracts[k]))
      out.push({ field: `contracts.${k}`, label: k, committed: BASE_DEPLOYMENTS.contracts[k], here: d.contracts[k] });
  return out;
}

/** Keep `d` in this browser: only the fields that differ from the committed file, stamped with its suite. */
export function saveDeployments(d: Deployments): void {
  if (typeof window === "undefined") return;
  const diff = overrides(d);
  try {
    if (diff.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    const saved: SavedOverrides = { baseStamp: BASE_STAMP, roles: {}, contracts: {} };
    for (const o of diff) {
      if (o.field === "deployedAt") saved.deployedAt = o.here;
      else if (o.field === "wordToken") saved.wordToken = o.here ?? "";
      else if (o.field.startsWith("roles.")) saved.roles![o.field.slice(6) as RoleKey] = o.here;
      else saved.contracts![o.field.slice(10) as ContractKey] = o.here;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    /* storage unavailable — non-fatal */
  }
}

export function clearDeployments(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * The registry file to commit: the committed file itself (its comments, flags, deploy block, and
 * Shop block kept as they are) with the addresses of `d` in it. The Shop's contracts go in the
 * `shop` block, never in `contracts`: `isSuiteDeployed` needs every key of `contracts` set.
 */
export function exportRegistry(d: Deployments): Record<string, unknown> {
  const file = JSON.parse(JSON.stringify(baseline)) as Record<string, unknown> & {
    roles: Record<string, string | null>;
    contracts: Record<string, string | null>;
    shop?: Record<string, unknown>;
    letterpress?: Record<string, unknown>;
  };
  file.deployedAt = d.deployedAt;
  file.wordToken = d.wordToken;
  for (const k of ROLE_KEYS) {
    // A role the file never had stays out until it has a value (mainnet's has no priceKeeper yet).
    if (k in file.roles || d.roles[k] !== null) file.roles[k] = d.roles[k];
  }
  for (const k of SUITE_KEYS) file.contracts[k] = d.contracts[k];
  for (const k of SHOP_KEYS) {
    if (!file.shop && d.contracts[k] === null) continue;
    file.shop = file.shop ?? {};
    if (k in file.shop || d.contracts[k] !== null) file.shop[k] = d.contracts[k];
  }
  if (file.letterpress || d.contracts.letterpress !== null) {
    file.letterpress = file.letterpress ?? {};
    file.letterpress.address = d.contracts.letterpress;
  }
  return file;
}

/** Any valid contract address set at all? */
export function anyDeployed(d: Deployments): boolean {
  return SUITE_KEYS.some((k) => isAddress(d.contracts[k] ?? ""));
}

/** Whole suite present with valid addresses? */
export function fullyDeployed(d: Deployments): boolean {
  return SUITE_KEYS.every((k) => isAddress(d.contracts[k] ?? ""));
}
