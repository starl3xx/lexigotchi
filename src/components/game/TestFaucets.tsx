"use client";
/**
 * The test network's two faucets, side by side wherever test $WORD is offered (decisions.md #22):
 * Get test $WORD (MockERC20's open mint) and Get test USDC (MockUSDC, 25 a profile a day, vouched by
 * the server). Both wait for the mint itself and say plainly what went wrong (ChainGameProvider
 * `runFaucet`). Nothing here exists on mainnet: the caller renders it only on a test network, and
 * the USDC button only while the Shop is on (SHOP_ENABLED) with MockUSDC in the registry. Test USDC
 * never shows as dollars.
 *
 * A player signed in with Farcaster whose wallet reads as out of gas can also get a little test
 * ETH from the game (decisions.md #134; `/api/faucet/gas`, once a week per Farcaster account): the
 * Farcaster app's wallet pays its own gas, and the public faucets kept failing testers.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { Button } from "./primitives";
import { useGame } from "./state";
import { useOpenUrl } from "./useShare";
import { erc20Abi } from "@/lib/onchain/abis";
import { getPublicClient } from "@/lib/onchain/reads";
import { usdcAddress } from "@/lib/onchain/addresses";
import { NETWORK } from "@/lib/onchain/network";
import { BASE_SEPOLIA_FAUCETS_URL } from "@/lib/site";
import { shopEnabled, testUsdcFaucetOn } from "@/lib/shop/config";
import { usdcLabel } from "@/lib/shop/rules";
import { GAS_DRIP_LOW_WEI, gasDripLine } from "@/lib/onchain/gasDrip";
import { authedPostJson } from "./campaignClient";
import { useViewer } from "./useViewer";

/** The connected wallet's test USDC, or undefined while unknown (null where there is none to read). */
export function useTestUsdcBalance() {
  const { address } = useAccount();
  const usdc = usdcAddress();
  return useQuery({
    queryKey: ["shop", "usdc", address],
    enabled: !!address && !!usdc && NETWORK.isTestnet,
    staleTime: 10_000,
    queryFn: async () =>
      (await getPublicClient().readContract({ address: usdc!, abi: erc20Abi, functionName: "balanceOf", args: [address!] })) as bigint,
  });
}

/** The connected wallet's test ETH, or undefined while unknown. */
function useTestEthBalance() {
  const { address } = useAccount();
  return useQuery({
    queryKey: ["gas", "eth", address],
    enabled: !!address && NETWORK.isTestnet,
    staleTime: 10_000,
    queryFn: () => getPublicClient().getBalance({ address: address! }),
  });
}

export function TestFaucets({ size = "lg" }: { size?: "md" | "lg" }) {
  const g = useGame();
  const openUrl = useOpenUrl();
  const { address } = useAccount();
  const viewer = useViewer();
  const ethBal = useTestEthBalance();
  const [dripping, setDripping] = useState(false);
  // Offered only on a balance READ as low: unknown is not "out of gas".
  const dripOffered = viewer.isAuthed && ethBal.data !== undefined && ethBal.data < GAS_DRIP_LOW_WEI;
  const drip = async () => {
    if (!address || dripping) return;
    setDripping(true);
    try {
      const answer = await authedPostJson<{ status?: string }>("/api/faucet/gas", { wallet: address });
      const { text, tone } = gasDripLine(answer, NETWORK.name);
      g.toast(text, tone);
      // A drip still pending lands in a block or two: read once now and once after it should be in.
      if (answer.ok) {
        void ethBal.refetch();
        setTimeout(() => void ethBal.refetch(), 6_000);
      }
    } finally {
      setDripping(false);
    }
  };
  // Test USDC is for the Shop: offered only while the Shop is switched on.
  const usdcOn = testUsdcFaucetOn() && shopEnabled();
  const usdcBal = useTestUsdcBalance();
  if (!NETWORK.isTestnet || !g.state.chainBacked) return null;
  return (
    <div>
      {/* The test game's way to get $WORD, so it is the main action. A faucet is a transaction like
          any other: a plain wallet pays its gas, a sponsored one doesn't. */}
      <div className={usdcOn ? "grid grid-cols-2 gap-2" : ""}>
        <Button full size={size} variant="teal" onClick={g.addDemoBalance}>
          Get test $WORD
        </Button>
        {usdcOn && (
          <Button
            full
            size={size}
            variant="teal"
            onClick={() => void g.getTestUsdc().then((ok) => ok && void usdcBal.refetch())}
          >
            Get test USDC
          </Button>
        )}
      </div>
      {usdcOn && usdcBal.data !== undefined && (
        <p className="mt-1.5 text-center text-xs text-ink/70">You have {usdcLabel(usdcBal.data, true)}, for the Shop.</p>
      )}
      <p className="mt-1.5 text-center text-xs text-ink/70">
        Free from the testnet {usdcOn ? "faucets (test USDC: 25 a day)" : "faucet"}. If your wallet pays its own gas, it needs a
        little {NETWORK.name} ETH.{" "}
        {dripOffered ? (
          <>
            <button onClick={() => void drip()} disabled={dripping} className="font-medium underline">
              {dripping ? "Sending…" : "Get some from the game"}
            </button>
            , or{" "}
            <button onClick={() => void openUrl(BASE_SEPOLIA_FAUCETS_URL)} className="font-medium underline">
              try a faucet
            </button>
            .
          </>
        ) : (
          <button onClick={() => void openUrl(BASE_SEPOLIA_FAUCETS_URL)} className="font-medium underline">
            Get some free
          </button>
        )}
      </p>
    </div>
  );
}
