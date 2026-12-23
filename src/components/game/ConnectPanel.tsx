"use client";
/**
 * The front door for a web player: connect a wallet, and you're playing.
 *
 * Lexigotchi is a standalone onchain game — the WALLET is the account. Letters, words, stakes and
 * snacks all live on it, and every contract call acts on it. Farcaster is an optional LINK on top:
 * it (or a Coinbase-verified wallet) proves you're one person, which is the one thing a wallet can't
 * do, and that proof is what unlocks the free daily. Nothing else in the game needs it.
 *
 * **It opens with the free letters** (the owner, 2026-12-23): the homepage's button says "Get your free
 * letters", and on launch night most wallets connected and stopped there, with that offer in small
 * print under "Link Farcaster, Optional". A browser that has played before reads "Welcome back".
 *
 * So the panel has one required action and one optional one, and says which is which. An earlier
 * version showed three peer buttons, which read as "pick one" — the first live tester signed in with
 * Farcaster, the gate stayed shut, and nothing explained that the wallet was the required half.
 *
 * Two ways in, separated by "or": the RainbowKit modal for any wallet, and "Sign in with Coinbase
 * Wallet" (SignInWithCoinbaseWallet), which connects a Coinbase Wallet (formerly Base Account)
 * directly. Both end in the same place, a connected wallet; the second is the one-tap door for
 * players who already have that wallet.
 *
 * The wallet button opens the RainbowKit modal (lib/onchain/wagmi lists the wallets). The modal
 * carries its own "confirm in your wallet" state and a retry, which covers the live failure the old
 * hand-rolled hint answered: Rabby queues a connection request inside the extension, and every
 * further click queued silently behind it.
 *
 * Inside a Farcaster host the host's own wallet is the way in. wagmi's silent reconnect only picks it
 * up when the host already reports an account, which not every host does (the panel showed up inside
 * Farcaster on 2026-11-24 with no wallet), so the panel asks for it explicitly, once, and says why
 * when it can't: on a test network the host wallet may not support the chain at all (Base's list of
 * mini-app chains leaves out Base Sepolia), and then another wallet is the only way. After the wallet
 * connects, DailyUnlock (Home + Mint) keeps offering the optional link where the daily lives.
 */
import { useEffect, useRef, useState } from "react";
import { useConnect } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { DICTIONARY_SIZE } from "@/lib/dictionaryStats";
import { countStep } from "@/lib/analytics";
import { FREE_DAILIES, FREE_PACK } from "@/lib/howItWorks";
import { browserHasPlayed } from "@/lib/sightings";
import { NETWORK } from "@/lib/onchain/network";
import { PRIVACY_URL, TERMS_URL } from "@/lib/site";
import { useAppTheme } from "@/lib/theme";
import { GameIcon } from "./GameIcon";
import { GATED_VIEW_HOOK } from "./signedOut";
import { fmtWord, useGame, wordUnit } from "./state";
import { useSets } from "./useSets";
import { useViewer } from "./useViewer";
import { usePublicProfile } from "./useProfile";
import { OrDivider, SignInWithCoinbaseWallet } from "./SignInWithCoinbaseWallet";
import { Check, Wallet } from "./ui/icons";
import { useOpenUrl } from "./useShare";

/**
 * Did the wallet refuse the chain as unknown (EIP-1193 4902)? viem/wagmi wrap the wallet's error and
 * put a generic short message on top, so look at `code` all the way down the cause chain, as
 * sendCalls does (Bugbot on #156).
 */
function isUnrecognizedChain(err: unknown): boolean {
  let e = err as { code?: number; cause?: unknown; message?: string } | undefined;
  for (let depth = 0; e && depth < 8; depth++) {
    if (e.code === 4902 || /unrecognized chain/i.test(e.message ?? "")) return true;
    e = e.cause as typeof e;
  }
  return false;
}

export function ConnectPanel() {
  // Read after the first paint, so the server's page and the browser's agree.
  const [returning, setReturning] = useState(false);
  useEffect(() => setReturning(browserHasPlayed()), []);
  const { openConnectModal, connectModalOpen } = useConnectModal();
  const { state, nav, wordBoard } = useGame();
  const { isNight } = useAppTheme();
  const { released } = useSets();
  const viewer = useViewer();
  const { xEnabled } = usePublicProfile();
  const openUrl = useOpenUrl();
  const hook = GATED_VIEW_HOOK[state.view];
  const iconSurface = isNight ? "dark" : "light";

  // ── Inside a Farcaster host: the host's wallet ───────────────────────────────────────────────
  const inHost = viewer.environment === "farcaster";
  const { connect, connectors, isPending, variables } = useConnect();
  const farcasterWallet = connectors.find((c) => c.id === "farcaster");
  // Pending for THIS connector only: "Sign in with Coinbase Wallet" connecting must not grey out the
  // Farcaster button (Bugbot on #156; SignInWithCoinbaseWallet scopes it the same way).
  const hostPending = isPending && (variables?.connector as { id?: string } | undefined)?.id === "farcaster";
  const [hostError, setHostError] = useState<string | null>(null);
  // The wallet answered EIP-1193 4902 ("unrecognized chain") somewhere down the error's cause chain.
  const [hostChainUnknown, setHostChainUnknown] = useState(false);
  // The CAIP-2 chains the host's wallet supports: undefined while asking, null if the host couldn't say.
  const [hostChains, setHostChains] = useState<string[] | null | undefined>(undefined);
  useEffect(() => {
    if (!inHost) return;
    let alive = true;
    void import("@farcaster/miniapp-sdk")
      .then(({ default: sdk }) => sdk.getChains())
      .then((chains) => alive && setHostChains(chains))
      .catch(() => alive && setHostChains(null));
    return () => {
      alive = false;
    };
  }, [inHost]);
  // The host's own list decides. Only when it couldn't give one does the wallet's error speak, and
  // then only the specific "unrecognized chain" (EIP-1193 4902), never a generic switch failure
  // (Bugbot on #156).
  const chainRefused = Array.isArray(hostChains)
    ? !hostChains.includes(`eip155:${NETWORK.id}`)
    : hostChains === null && hostChainUnknown;
  const connectHostWallet = () => {
    if (!farcasterWallet) return;
    setHostError(null);
    setHostChainUnknown(false);
    connect(
      { connector: farcasterWallet },
      {
        onError: (e) => {
          setHostError((e as { shortMessage?: string }).shortMessage ?? e.message);
          setHostChainUnknown(isUnrecognizedChain(e));
        },
      },
    );
  };
  const asked = useRef(false);
  useEffect(() => {
    // Wait for the host's chain list first, so a wallet without the chain gets the explanation, not
    // a refused switch (Bugbot on #156).
    if (!inHost || !farcasterWallet || asked.current || hostChains === undefined || chainRefused) return;
    asked.current = true;
    connectHostWallet();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mount, when the host is known
  }, [inHost, farcasterWallet, hostChains, chainRefused]);

  return (
    <div className="mx-auto mt-6 w-full max-w-2xl">
      {hook && (
        <p className="mx-auto mb-3 max-w-sm rounded-2xl border-2 border-teal/40 bg-wash-teal px-4 py-2.5 text-center text-xs font-medium text-teal-ink">
          {hook}
        </p>
      )}
      <div id="connect-wallet-door" className="cel mx-auto max-w-sm rounded-2xl bg-card p-5">
      {/* Farcaster linked but no wallet yet: a tester read the green "@name" as being done and
          asked whether they still needed a wallet (2026-11-24). Say it's the one step left. */}
      <div className="text-center font-display text-lg font-extrabold">
        {returning ? "Welcome back" : viewer.isAuthed ? "One more step" : "Get your free letters"}
      </div>
      <p className="mt-1 text-center text-sm text-ink/70">
        {returning
          ? "Connect your wallet to see your letters and words."
          : viewer.isAuthed
            ? `${viewer.username ? `@${viewer.username}` : "Your Farcaster account"} is linked, which unlocks a free pack of ${FREE_PACK}, then ${FREE_DAILIES} free daily letters. Now connect a wallet: your letters and words live in it.`
            : `A free pack of ${FREE_PACK}, then ${FREE_DAILIES} free daily letters. First connect a wallet: your letters and words live in it.`}
      </p>

      {inHost && (
        <div className="mt-4">
          {chainRefused ? (
            <p className="rounded-xl border-2 border-ink/20 bg-paper-dark/40 p-3 text-sm text-ink/70">
              {NETWORK.isTestnet
                ? `Your Farcaster wallet doesn’t support ${NETWORK.name}, the test network this beta runs on. Connect another wallet below. When the game launches on Base, your Farcaster wallet connects on its own.`
                : `Your Farcaster wallet didn’t connect to ${NETWORK.name}. Connect another wallet below.`}
            </p>
          ) : (
            <>
              <button
                onClick={() => {
                  connectHostWallet();
                  countStep("connectOpened", { via: "farcaster" });
                }}
                data-connect-primary="true"
                disabled={!farcasterWallet || hostPending || hostChains === undefined}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-[3px] border-ink bg-[#855DCD] px-4 py-3 font-display text-base font-extrabold text-white press [--sh:3px] [box-shadow:3px_3px_0_#1b1714] disabled:cursor-not-allowed disabled:border-ink/25 disabled:bg-paper-dark disabled:text-ink/40 disabled:shadow-none"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/fc-arch-icon.png" alt="" width={16} height={14} decoding="async" className="h-3.5 w-auto" />
                {hostPending ? "Check your Farcaster wallet…" : hostError ? "Try my Farcaster wallet again" : "Use my Farcaster wallet"}
              </button>
              {hostError && (
                <p role="status" className="mt-2 text-xs text-ink/70">
                  Your Farcaster wallet didn’t connect ({hostError.slice(0, 90)}). Try again, or connect another wallet below.
                </p>
              )}
            </>
          )}
          <OrDivider />
        </div>
      )}

      <button
        onClick={openConnectModal}
        data-connect-primary={inHost && !chainRefused ? undefined : "true"}
        // Undefined until RainbowKit has mounted — never a dead button that looks alive.
        disabled={!openConnectModal}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border-[3px] border-ink bg-candy-deep px-4 py-3 font-display text-base font-extrabold text-paper press [--sh:3px] [box-shadow:3px_3px_0_#1b1714] disabled:cursor-not-allowed disabled:border-ink/25 disabled:bg-paper-dark disabled:text-ink/40 disabled:shadow-none"
      >
        <Wallet weight="bold" size={18} />
        {connectModalOpen ? "Pick a wallet…" : "Connect wallet"}
      </button>

      <OrDivider />
      <SignInWithCoinbaseWallet />

      {/* The Terms bind whoever connects (decisions.md #96), so the door says so, once, under the
          buttons. It records nothing: the Terms say acceptance is by playing. The pages open with
          openUrl, so a Farcaster host keeps the game. */}
      <p className="mt-3 text-center text-xs text-ink/70">
        By connecting a wallet, you agree to the{" "}
        <button type="button" onClick={() => void openUrl(TERMS_URL)} className="font-medium underline">
          Terms of Service
        </button>{" "}
        and have read the{" "}
        <button type="button" onClick={() => void openUrl(PRIVACY_URL)} className="font-medium underline">
          Privacy Policy
        </button>
        .
      </p>

      {/* ── THE FREE LETTERS · LINK ──────────────────────────────────────────────────────────────── */}
      <div className="mt-5 border-t-2 border-dashed border-ink/15 pt-4">
        <div className="font-display text-sm font-extrabold">{viewer.isAuthed ? "Farcaster is linked" : "To unlock the free letters"}</div>
        {viewer.isAuthed ? (
          <div className="mt-2 flex items-center justify-center gap-1.5 rounded-xl border-2 border-teal/40 bg-teal/10 px-4 py-2 text-xs font-medium text-teal-ink">
            <Check weight="bold" size={13} /> {viewer.username ? `@${viewer.username}` : `fid ${viewer.fid}`}
          </div>
        ) : (
          <>
            <p className="mt-1 text-xs text-ink/70">
              They’re one set a person. After you connect, link {xEnabled ? "Farcaster or X" : "Farcaster"}, or use a
              Coinbase-verified wallet. On Farcaster? You can sign in now. You can play without them, too.
            </p>
            <button
              onClick={viewer.signIn}
              className="cel press mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#855DCD] px-4 py-2.5 text-sm font-extrabold text-white"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/fc-arch-icon.png" alt="" width={16} height={14} decoding="async" className="h-3.5 w-auto" />
              Sign in with Farcaster
            </button>
          </>
        )}
      </div>
      </div>

      {state.view === "home" && (
        <div className="mt-6">
          <p className="mb-2 text-center text-xs font-medium text-ink/70">Just looking? Look around first</p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => nav("jackpot")}
              className="cel-sm press flex flex-col gap-1 rounded-2xl bg-card px-3.5 py-3 text-left"
            >
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink/70">
                <GameIcon name="pot" size={16} surface={iconSurface} />
                Today’s jackpot
              </span>
              {state.potsKnown ? (
                <span className="text-sm text-ink">
                  <span className="fig text-gold-deep">{fmtWord(state.jackpotPot)}</span>{" "}
                  <span className="text-xs text-ink/70">{wordUnit(state)}</span>
                </span>
              ) : (
                <span className="text-sm font-medium text-ink">Daily pot &amp; bounty</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => nav("swap")}
              className="cel-sm press flex flex-col gap-1 rounded-2xl bg-card px-3.5 py-3 text-left"
            >
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink/70">
                <GameIcon name="market" size={16} surface={iconSurface} />
                The Market
              </span>
              {wordBoard.length > 0 ? (
                <span className="text-sm text-ink">
                  <span className="fig">{wordBoard.length}</span>{" "}
                  <span className="text-xs text-ink/70">{wordBoard.length === 1 ? "word for sale" : "words for sale"}</span>
                </span>
              ) : (
                <span className="text-sm font-medium text-ink">Words &amp; letters for sale</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => nav("dictionary")}
              className="cel-sm press flex flex-col gap-1 rounded-2xl bg-card px-3.5 py-3 text-left"
            >
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink/70">
                <GameIcon name="dictionary" size={16} surface={iconSurface} />
                Dictionary
              </span>
              <span className="text-sm text-ink">
                <span className="fig">{(released ?? DICTIONARY_SIZE).toLocaleString("en-US")}</span>{" "}
                <span className="text-xs text-ink/70">words open</span>
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
