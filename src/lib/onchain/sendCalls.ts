"use client";
/**
 * The on-chain WRITE chokepoint. Every contract write the app sends MUST route through here so it
 * carries our ERC-8021 Base builder-code attribution (see ./builderCode). It prefers ERC-5792
 * `wallet_sendCalls` (a batch, the suffix appended to each call's calldata AND asked for with the
 * `dataSuffix` capability, which some wallets drop) and falls back to per-call
 * `eth_sendTransaction` with the suffix appended to calldata for wallets without 5792.
 *
 * Provider-level by design, so it works with ANY EIP-1193 provider — the Farcaster / Base mini-app
 * wallet (`sdk.wallet.getEthereumProvider()`) and injected/connected web wallets alike (decision:
 * mini-app AND general web wallet). When the on-chain layer is built, every action helper (mint, roll,
 * claim, stake, …) builds its calldata and hands it here; this is the ONLY place that talks to the
 * wallet, so attribution can never be skipped. See docs/web3-runtime-plan.md.
 */
import { builderCapabilities, appendBuilderSuffix } from "./builderCode";
import { NETWORK, type NetworkDef } from "./network";

/**
 * ERC-7677 gas sponsorship, advertised via the ERC-5792 `paymasterService` capability.
 *
 * The URL is OUR /api/paymaster proxy (the CDP endpoint behind it embeds an API key and stays
 * server-side). `optional: true` is load-bearing: wallets that don't speak 7677 must ignore the
 * capability and fall through to user-paid gas, never reject the send. Toggled by
 * NEXT_PUBLIC_PAYMASTER_ENABLED so a missing CDP setup degrades to exactly today's behavior.
 * Read at call time (not module scope) so tests can flip it.
 */
export function paymasterCapability(): Record<string, unknown> {
  if (process.env.NEXT_PUBLIC_PAYMASTER_ENABLED !== "1") return {};
  if (typeof window === "undefined") return {};
  return { paymasterService: { url: `${window.location.origin}/api/paymaster`, optional: true } };
}

/** The active chain (see ./network — Base mainnet unless NEXT_PUBLIC_CHAIN_ID says otherwise). */
export const CHAIN_ID = NETWORK.id;
export const CHAIN_ID_HEX = NETWORK.idHex;

export interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

export interface Call {
  to: `0x${string}`;
  data?: `0x${string}`;
  value?: `0x${string}`;
}

export type SendResult =
  /** `id` is missing when the wallet's reply carried none: the batch may still land, untraceably. */
  | { via: "sendCalls"; id?: string }
  | { via: "sendTransaction"; hashes: string[] };

/** Thrown when the wallet is not on the game's chain and could not be moved there. */
export class WrongChainError extends Error {
  constructor(net: NetworkDef = NETWORK) {
    super(`Your wallet is on the wrong network. Switch it to ${net.name} and try again.`);
    this.name = "WrongChainError";
  }
}

/**
 * Make the wallet be on the game's chain, or refuse to proceed.
 *
 * This exists because of a real transaction: reads come from OUR RPC, so the UI looks right no
 * matter what chain the wallet sits on — and the `eth_sendTransaction` fallback carries no chain
 * id at all, so a wallet parked on Ethereum mainnet happily sent a Sepolia daily commit to chain 1
 * (real gas, calldata into an address with no code, nothing minted). The 5792 path names a chainId
 * but honoring it is the wallet's choice. So: check, ask to switch (adding the chain if the wallet
 * doesn't know it), then RE-CHECK — a wallet can silently no-op a switch request, and the re-check
 * is the only part the wallet can't fake by resolving the promise.
 *
 * WalletNetworkNotice's Switch button uses it too: wagmi's own `switchChain` waits for a change event
 * that a wallet which resolves the switch and stays put never sends, so the button would spin forever.
 */
export async function ensureChain(provider: Eip1193Provider, net: NetworkDef = NETWORK): Promise<void> {
  const idHex = `0x${net.id.toString(16)}`;
  const read = async () => parseInt(String(await provider.request({ method: "eth_chainId" })), 16);
  if ((await read()) === net.id) return;

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: idHex }],
    });
  } catch (err) {
    // 4902: the wallet has never heard of this chain — teach it, then switch again.
    if ((err as { code?: number })?.code !== 4902) throw err;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: idHex,
          chainName: net.name,
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: [net.publicRpc],
          blockExplorerUrls: [net.explorer],
        },
      ],
    });
    // Some wallets switch as part of adding; others need to be asked again. The re-check below is
    // the arbiter either way.
    await provider
      .request({ method: "wallet_switchEthereumChain", params: [{ chainId: idHex }] })
      .catch(() => {});
  }

  if ((await read()) !== net.id) throw new WrongChainError(net);
}

/**
 * Send one or more calls from `from` on Base, always carrying the builder-code attribution. Returns
 * the ERC-5792 batch id (preferred path; missing when the wallet's reply carried none) or the
 * individual tx hashes (fallback). Either way it returns when the WALLET accepts, before anything is
 * mined: `settleSend` (./traceSend) is how a caller learns what happened. Non-"unsupported"
 * provider errors (e.g. a user rejection, code 4001) propagate unchanged.
 *
 * The chain guard runs FIRST, for both paths — no call leaves this function unless the wallet is
 * verifiably on the game's chain.
 */
export async function sendCallsAttributed(
  provider: Eip1193Provider,
  from: `0x${string}`,
  calls: Call[],
  /**
   * `network`: the chain the calls must go to (default: the game's). The $WORD swap names Base
   * mainnet explicitly, because the real token lives there even on a testnet build.
   * `sponsored`: offer the paymaster (default FALSE). Only calls the CDP sponsorship policy is known
   * to allow ask for it: when the policy refuses, Coinbase Wallet fails the whole send instead of
   * paying its own gas (web3-runtime-plan.md). Move here asks (starl3xx: "moves should be free");
   * the rest join as the policy grows to cover them. The swap never does (a third-party router).
   * `waitBetween`: in the one-transaction-a-call fallback only, awaited after each transaction is
   * sent and before the next (the operator console waits for an approve's receipt, so the wallet
   * estimates the seed after it). Answering false stops the rest, and the hashes sent so far are
   * returned (fewer than the calls), so the caller can trace them. Unset, the calls go out back to back.
   */
  opts: { network?: NetworkDef; sponsored?: boolean; waitBetween?: (hash: string) => Promise<boolean> } = {},
): Promise<SendResult> {
  const net = opts.network ?? NETWORK;
  await ensureChain(provider, net);
  const paymaster = opts.sponsored === true ? paymasterCapability() : {};
  const offeredPaymaster = "paymasterService" in paymaster;
  const attributedCalls = calls.map((c) => ({
    to: c.to,
    data: c.data && c.data !== "0x" ? appendBuilderSuffix(c.data) : "0x",
    value: c.value,
  }));
  const sendWith = (extraCaps: Record<string, unknown>) =>
    provider.request({
      method: "wallet_sendCalls",
      params: [
        {
          version: "2.0.0",
          from,
          chainId: `0x${net.id.toString(16)}`,
          atomicRequired: false,
          // Each call carries the suffix in its own calldata as well as in the capability, because
          // the capability is optional and a wallet may drop it. The Farcaster wallet does: on Base
          // Sepolia, 149 game transactions from 7 wallets seen inside a Farcaster host carried no
          // builder code, while the web wallets' did (2026-12-07). For a plain wallet each call is
          // its own transaction, so the suffix is where Base reads it: the end of the calldata.
          // Contracts ignore the extra bytes (Seaport's fills and cancels ended with it on Base
          // Sepolia and succeeded). A plain wallet that also honours the capability appends a
          // second copy; the last one is read, and it is ours. The capability stays for smart
          // accounts, whose code is read from the end of the UserOperation's callData, which only
          // the wallet writes. The fallback below appends to the ORIGINAL calls, never twice. A bare
          // value transfer (no calldata) keeps "0x", as before: with data, a contract that has only
          // a receive() function would refuse it. Every call the app builds today has calldata.
          calls: attributedCalls,
          capabilities: builderCapabilities(extraCaps),
        },
      ],
    });
  const replyToResult = (reply: unknown): SendResult => {
    // ERC-5792 v2 answers `{ id, capabilities }`; the older draft answered the bare id (viem's
    // sendCalls takes both). String() of the object was "[object Object]", which no
    // wallet_getCallsStatus can look up (traceSend needs the real id). A reply with no id is NOT a
    // failure: the wallet accepted the batch, so it is still reported as sent, just without an id.
    const id = typeof reply === "string" ? reply : (reply as { id?: unknown } | null)?.id;
    return typeof id === "string" && id ? { via: "sendCalls", id } : { via: "sendCalls" };
  };
  try {
    try {
      return replyToResult(await sendWith(paymaster));
    } catch (err) {
      // When the CDP paymaster refuses (monthly cap reached, policy mismatch, or proxy unavailable),
      // smart wallets fail the whole `wallet_sendCalls` instead of letting the player pay their own
      // gas. Retry once WITHOUT `paymasterService` — never on a user rejection (4001) or method error.
      if (offeredPaymaster && isPaymasterFailure(err)) {
        return replyToResult(await sendWith({}));
      }
      throw err;
    }
  } catch (err) {
    if (!isMethodUnsupported(err)) throw err;
    // Wallet lacks ERC-5792 — fall back to plain transactions, the builder suffix appended to each
    // call's calldata so attribution still rides along.
    const hashes: string[] = [];
    for (const [i, c] of calls.entries()) {
      const hash = await provider.request({
        method: "eth_sendTransaction",
        params: [{ from, to: c.to, data: appendBuilderSuffix(c.data), value: c.value }],
      });
      hashes.push(String(hash));
      if (opts.waitBetween && i < calls.length - 1 && !(await opts.waitBetween(String(hash)))) break;
    }
    return { via: "sendTransaction", hashes };
  }
}

/** True when the player explicitly declined the wallet prompt or upgrade — never retry on this. */
function isUserRejection(err: unknown): boolean {
  const e = err as { code?: number; message?: string; shortMessage?: string } | null;
  // EIP-1193 user rejected (4001) or EIP-5792 rejected smart-account / atomic upgrade (5750).
  if (e?.code === 4001 || e?.code === 5750) return true;
  const msg = `${e?.message ?? ""} ${e?.shortMessage ?? ""}`;
  return /user rejected|user denied|rejected the request|user cancel|upgrade rejected/i.test(msg);
}

/**
 * True when a sponsored `wallet_sendCalls` failed because the paymaster refused or was unreachable
 * (per-user cap, global cap, policy mismatch, EIP-5792 unsupported capability 5700, or proxy
 * 429/502/503) rather than because the player declined (4001 / 5750) or the wallet lacks ERC-5792.
 *
 * Checked BEFORE `isMethodUnsupported` because wallets often include `wallet_sendCalls` or
 * `not supported` in paymaster capability errors ("wallet_sendCalls: paymaster not supported");
 * only explicit method-unsupported RPC codes (4200, 4100, -32601) disqualify it.
 */
function isPaymasterFailure(err: unknown): boolean {
  if (isUserRejection(err)) return false;
  const e = err as { code?: number; message?: string; shortMessage?: string; details?: string } | null;
  if (e?.code === 4200 || e?.code === 4100 || e?.code === -32601) return false;
  // EIP-5792 unsupported capability (5700) on a sponsored send: try once without paymasterService
  // before letting the outer catch decide whether to fall back to eth_sendTransaction.
  if (e?.code === 5700) return true;
  const msg = `${e?.message ?? ""} ${e?.shortMessage ?? ""} ${e?.details ?? ""}`;
  return /paymaster|sponsor|sponsorship|policy|pm_getpaymaster|paymaster_unavailable|paymaster_unconfigured/i.test(msg);
}

/** EIP-1193 "unsupported method" (4200) / "unauthorized" (4100) / JSON-RPC "method not found"
 *  (-32601), or a message match — the signals a wallet gives when it can't do `wallet_sendCalls`. */
function isMethodUnsupported(err: unknown): boolean {
  // A rejection is the player's answer, never a capability signal — and it must be checked BEFORE
  // the message match below. Wallets behind WalletConnect relay errors with free-form messages, and
  // one that names the method ("User rejected wallet_sendCalls") would otherwise match the regex
  // and fall through to eth_sendTransaction: a second prompt for the thing the player just refused.
  if (isUserRejection(err)) return false;
  const code = (err as { code?: number })?.code;
  if (code === 4200 || code === 4100 || code === -32601) return true;
  const msg = String((err as { message?: string })?.message ?? "");
  return /unsupported method|not support|method not found|wallet_sendcalls/i.test(msg);
}
