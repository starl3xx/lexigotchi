/**
 * The test-ETH drip's shared rules (decisions.md #134, #135), for the route and the game alike: no server
 * code here, so the game's bundle can import it. The send is `relayGasDrip` (lib/onchain/relayer),
 * the hold is lib/onchain/gasDripHold, and the route is `/api/faucet/gas`.
 */

/** Below this a wallet counts as out of gas: about ten transactions' worth on Base Sepolia. */
export const GAS_DRIP_LOW_WEI = 20_000_000_000_000n; // 0.00002 ETH

/**
 * `relayGasDrip`'s refusals made before anything could have gone out: the route gives the hold
 * back. Any other (`maybe_sent`) keeps it, since that ETH may have been sent (Bugbot on #605).
 */
export const GAS_DRIP_NOTHING_SENT: ReadonlySet<string> = new Set([
  "mainnet",
  "no_relayer",
  "send_failed",
  "drip_empty",
  "wallet_refuses",
  "gas_ceiling",
  "not_accepted",
]);

/** What the game says for each answer of `/api/faucet/gas`. `network` is the chain's name. */
export function gasDripLine(answer: { ok: true; status?: string } | { ok: false; error?: string }, network: string): { text: string; tone: "good" | "info" | "bad" } {
  if (answer.ok) {
    return answer.status === "pending"
      ? { text: `Sending a little ${network} ETH for gas. It lands in a few seconds.`, tone: "good" }
      : { text: `Sent a little ${network} ETH for gas. Now get your test $WORD.`, tone: "good" };
  }
  switch (answer.error) {
    case "has_gas":
      return { text: `This wallet already has ${network} ETH for gas.`, tone: "info" };
    case "used":
      return { text: "Your Farcaster account got test ETH this week. For more, try a free faucet.", tone: "info" };
    case "wallet_used":
      return { text: "This wallet got test ETH this week. For more, try a free faucet.", tone: "info" };
    case "no_base_history":
      return {
        text: "The game sends test ETH to wallets that have used Base. Try a free faucet, or sign in with Farcaster.",
        tone: "info",
      };
    case "wrong_wallet":
      return { text: "Sign in with this wallet to get test ETH from the game.", tone: "info" };
    case "drip_cap":
      return { text: "Today’s test ETH is all given out. Try again tomorrow, or a free faucet.", tone: "info" };
    case "drip_empty":
      return { text: "The game’s test ETH has run out for now. Try a free faucet.", tone: "info" };
    case "unconfirmed":
      return { text: "The game may have sent your test ETH. Check your wallet in a minute.", tone: "info" };
    case "wallet_refuses":
      return { text: "This wallet can’t take test ETH from the game. Try a free faucet.", tone: "info" };
    case "sign_in_required":
    case "farcaster_required":
    case "not_signed_in":
      return { text: "Sign in to get test ETH from the game.", tone: "info" };
    case "rate_limited":
      return { text: "Too many tries. Wait a moment and try again.", tone: "info" };
    default:
      return { text: "Couldn’t send test ETH. Try again in a moment.", tone: "bad" };
  }
}
