import { createPublicClient } from "viem";
import { base } from "viem/chains";
import { rpcTransport } from "./transport";

/**
 * A Base MAINNET client, whatever NETWORK says. For reads about things that exist only on mainnet:
 * the real $WORD token (its supply and burns, a holder's balance) and Coinbase's attestations. The
 * game's own reads follow NETWORK (Sepolia on a testnet build); these must not.
 *
 * Server-side only: rpcTransport stamps our Origin, which an allowlisted Alchemy key requires.
 */
function makeMainnetClient() {
  return createPublicClient({
    chain: base,
    transport: rpcTransport(process.env.BASE_MAINNET_RPC_URL || "https://mainnet.base.org"),
  });
}
let mainnet: ReturnType<typeof makeMainnetClient> | undefined;
export function getMainnetClient() {
  return (mainnet ??= makeMainnetClient());
}

/**
 * Whether `address` has used Base mainnet: it sent a transaction there, holds ETH there, or is a
 * smart wallet deployed there. The test-ETH drip asks it of a wallet signed in on its own
 * (decisions.md #135): wallets cost nothing to make, but each of these costs real ETH. Throws when
 * the chain can't be read: unknown is not "no".
 */
export async function hasUsedBase(address: `0x${string}`): Promise<boolean> {
  const c = getMainnetClient();
  const [sent, balance, code] = await Promise.all([
    c.getTransactionCount({ address }),
    c.getBalance({ address }),
    c.getCode({ address }),
  ]);
  return sent > 0 || balance > 0n || (code !== undefined && code !== "0x");
}
