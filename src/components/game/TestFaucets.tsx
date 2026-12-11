"use client";
/**
 * The test network's two faucets, side by side wherever test $WORD is offered (decisions.md #22):
 * Get test $WORD (MockERC20's open mint) and Get test USDC (MockUSDC, 25 a profile a day, vouched by
 * the server). Both wait for the mint itself and say plainly what went wrong (ChainGameProvider
 * `runFaucet`). Nothing here exists on mainnet: the caller renders it only on a test network, and
 * the USDC button only while the Shop is on (SHOP_ENABLED) with MockUSDC in the registry. Test USDC
 * never shows as dollars.
 *
 * A player whose wallet reads as out of gas can also get a little test ETH from the game
 * (`/api/faucet/gas`): signed in with Farcaster, once a week per account (decisions.md #134), or
 * otherwise after one free wallet sign-in, once a week per wallet that has used Base mainnet (#135).
 * The Farcaster app's wallet pays its own gas, and the public faucets kept failing testers.
 */
import { useRef, useState } from "react";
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
import { useProfile } from "./useProfile";

/** The profile session's header (lib/profile/session.ts), the wallet sign-in. */
const SESSION_HEADER = "x-lexigotchi-session";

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
  const profile = useProfile();
  const ethBal = useTestEthBalance();
  const [dripping, setDripping] = useState<false | "signing" | "sending">(false);
  // The state shows it; this guards it at once, before a re-render (two quick taps, one prompt).
  const busy = useRef(false);
  // Offered only on a balance READ as low: unknown is not "out of gas". A Farcaster sign-in asks as
  // it is; anyone else signs in with the wallet first (free, no transaction) where profiles are on.
  const dripOffered = (viewer.isAuthed || profile.enabled) && ethBal.data !== undefined && ethBal.data < GAS_DRIP_LOW_WEI;
  const needsSignIn = !viewer.isAuthed && !profile.sessionToken;
  const drip = async () => {
    if (!address || busy.current) return;
    // Busy before the sign-in, so a second tap can't open a second wallet prompt.
    busy.current = true;
    setDripping(needsSignIn ? "signing" : "sending");
    try {
      type Answer = { ok: true; status?: string } | { ok: false; error?: string };
      let answer: Answer;
      if (viewer.isAuthed) {
        // A Farcaster sign-in sends its own token and nothing else, and never falls back to a plain
        // request: without it the route would judge the ask by the wallet rules (Bugbot on #608).
        answer = await authedPostJson<{ status?: string }>("/api/faucet/gas", { wallet: address });
      } else {
        let token = profile.sessionToken;
        if (!token) {
          token = await profile.ensureToken();
          if (!token) return; // the sign-in was declined or failed: nothing more to say here
          setDripping("sending");
        }
        const res = await fetch("/api/faucet/gas", {
          method: "POST",
          headers: { "content-type": "application/json", [SESSION_HEADER]: token },
          body: JSON.stringify({ wallet: address }),
        });
        answer = (await res.json().catch(() => ({ ok: false, error: "request_failed" }))) as Answer;
        // A sign-in the server no longer takes (expired, or a new secret): forget it, so the next
        // tap asks for a fresh one instead of sending it again (Bugbot on #608).
        if (!answer.ok && answer.error === "sign_in_required") profile.signOut();
      }
      const { text, tone } = gasDripLine(answer, NETWORK.name);
      g.toast(text, tone);
      // A drip still pending lands in a block or two: read once now and once after it should be in.
      if (answer.ok) {
        void ethBal.refetch();
        setTimeout(() => void ethBal.refetch(), 6_000);
      }
    } catch {
      const { text, tone } = gasDripLine({ ok: false }, NETWORK.name);
      g.toast(text, tone);
    } finally {
      busy.current = false;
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
            <button onClick={() => void drip()} disabled={dripping !== false} className="font-medium underline">
              {dripping === "signing" ? "Signing in…" : dripping === "sending" ? "Sending…" : "Get some from the game"}
            </button>
            {needsSignIn && " (one free sign-in with your wallet, no transaction)"}, or{" "}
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
