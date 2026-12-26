"use client";
/**
 * Lexigotchi — the game shell around every screen, on whichever store backs it (practice or chain).
 *
 * Responsive by WIDTH only, never by environment (useViewer reads "loading" first, which would flash
 * the wrong layout and can mismatch at hydration):
 *   - below md (768px): the portrait app — top bar, one column, bottom tab bar. Phones, and every
 *     mini-app host (Farcaster's web client renders mini apps at ~424px), always land here.
 *   - md and up: a desktop page — a side rail with every destination, a header with the page title,
 *     and screens that widen into grids (lg: two columns). No phone frame.
 * Overlays (sheets, onboarding, toasts) hang off the OUTER container so on desktop they cover the
 * whole window, not just the content column.
 */
import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PRELAUNCH, DOCS_URL, TELEGRAM_GROUP_URL, X_HANDLE, X_URL } from "@/lib/site";
import { GameProvider, useGame, isTestWord, usdApprox, usdOf, wordUnit, type Sheet, type View } from "./state";
import { countStep } from "@/lib/analytics";
import { fmtUsdShort, fmtWordTenth } from "@/lib/wordAmount";
import { useViewer } from "./useViewer";
import { useOpenUrl } from "./useShare";
import { Tooltip } from "./Tooltip";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const QuickJumpContext = createContext<() => void>(() => {});
import { sawHome } from "@/lib/sawHome";
import { OnboardingContext } from "./onboardingContext";
import { markOnboardedServer, postFarcasterWalletsSync } from "./campaignClient";
import { forgetVerifiedWallets } from "./useVerifiedWallet";
import { Button, SHEET_EXIT_MS, SheetClosing, Toaster, TweenNumber } from "./primitives";
import { Lockup } from "../brand/Lockup";
import { LhawMark } from "../brand/LhawMark";
import { ScreenErrorBoundary, ChainGate } from "./ChainGate";
import { WebSignInHost } from "./WebSignInHost";
import { ChainGameProvider } from "./ChainGameProvider";
import { GoHost } from "./GoHost";
import { isChainBacked } from "@/lib/onchain/gameMode";
import { NETWORK } from "@/lib/onchain/network";
import { HomeScreen } from "./screens/HomeScreen";
import { useHoldWhileBusy, useSoundGestures, useWakeCues } from "./useSound";
import { bustPublicProfile, readPendingLink, resolveIdentity, useProfile, writePendingLink } from "./useProfile";
import { useLetterpressStatus } from "./useLetterpress";
import { shopEnabled } from "@/lib/shop/config";
import { InboxButton } from "./inbox/InboxButton";
import { InboxPanel, useMdUp } from "./inbox/InboxPanel";
import { useInbox } from "./inbox/useInbox";
import { useEarningsNote } from "./useEarningsNote";
import { useSceneSync } from "../scenes/useWordScene";
import { useWishlistSync } from "./useWishlist";
import { AddAppHost } from "./AddAppHost";
import { WebRemindersHost } from "./WebRemindersHost";
import { WordmarkUnlockToast } from "./WordmarkUnlockToast";
import { UpdateNotice } from "./UpdateNotice";
import { WalletNetworkNotice } from "./WalletNetworkNotice";
import { CaretDoubleLeft, CaretDoubleRight, DotsThree, IconContext, Lock, MagnifyingGlass, SkipForward, TelegramLogo, XLogo } from "./ui/icons";
import { focusConnectDoor, isSignedOut, isWalletOnlyView } from "./signedOut";
import { GameIcon } from "./GameIcon";
import { MomentIcon } from "./MomentIcon";
import { useRise } from "@/lib/useIconMoment";
import { ParlorLampButton } from "./ParlorLampButton";
import type { GameIconName } from "@/lib/gameIcons";
import { useAppTheme } from "@/lib/theme";
import { useWordPrice } from "@/lib/oracle/useWordPrice";
import { useWalletSighting } from "./useWalletSighting";
import { useReferralCapture } from "./useReferralCapture";
import { useVisitCounts } from "./useVisitCounts";
import { WordStripLive } from "@/components/WordStrip";
import { CollabLooksProvider } from "./collabLooks";

// Code-split secondary screens, modal sheets, QuickJump, and Onboarding so `/play` first paint
// only parses Today + shell chrome.
const PreLaunchScreen = dynamic(() => import("./screens/PreLaunchScreen").then((m) => m.PreLaunchScreen));
function OnboardingScrim() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label="Loading introduction"
      onKeyDown={(e) => {
        if (e.key === "Tab") e.preventDefault();
      }}
      className="fixed inset-0 z-[70] bg-paper outline-none md:bg-ink/60"
    />
  );
}

const Onboarding = dynamic(() => import("./Onboarding").then((m) => m.Onboarding), {
  ssr: false,
  // Lock pointer + keyboard immediately while the first-run Onboarding chunk downloads so the
  // underlying game is never interactive before the modal takes focus.
  loading: () => <OnboardingScrim />,
});
const QuickJump = dynamic(() => import("./QuickJump").then((m) => m.QuickJump), { ssr: false });

const MoreScreen = dynamic(() => import("./screens/MoreScreen").then((m) => m.MoreScreen));
const BagScreen = dynamic(() => import("./screens/BagScreen").then((m) => m.BagScreen));
const MintScreen = dynamic(() => import("./screens/MintScreen").then((m) => m.MintScreen));
const ClaimScreen = dynamic(() => import("./screens/ClaimScreen").then((m) => m.ClaimScreen));
const JackpotScreen = dynamic(() => import("./screens/JackpotScreen").then((m) => m.JackpotScreen));
const DictionaryScreen = dynamic(() => import("./screens/DictionaryScreen").then((m) => m.DictionaryScreen));
const LeaderboardScreen = dynamic(() => import("./screens/LeaderboardScreen").then((m) => m.LeaderboardScreen));
const LhawScreen = dynamic(() => import("./screens/LhawScreen").then((m) => m.LhawScreen));
const WordScreen = dynamic(() => import("./screens/WordScreen").then((m) => m.WordScreen));
const MarketScreen = dynamic(() => import("./screens/MarketScreen").then((m) => m.MarketScreen));
const ShopScreen = dynamic(() => import("./screens/ShopScreen").then((m) => m.ShopScreen));
const LetterpressScreen = dynamic(() => import("./screens/LetterpressScreen").then((m) => m.LetterpressScreen));

const WordSheet = dynamic(() => import("./sheets/WordSheet").then((m) => m.WordSheet), { ssr: false });
const MailSheet = dynamic(() => import("./sheets/MailSheet").then((m) => m.MailSheet), { ssr: false });
const RollSheet = dynamic(() => import("./sheets/RollSheet").then((m) => m.RollSheet), { ssr: false });
const RollRoundSheet = dynamic(() => import("./sheets/RollRoundSheet").then((m) => m.RollRoundSheet), { ssr: false });
const WordRollRoundSheet = dynamic(() => import("./sheets/WordRollRoundSheet").then((m) => m.WordRollRoundSheet), { ssr: false });
const AscendSheet = dynamic(() => import("./sheets/AscendSheet").then((m) => m.AscendSheet), { ssr: false });
const BalanceSheet = dynamic(() => import("./sheets/BalanceSheet").then((m) => m.BalanceSheet), { ssr: false });
const ProfileSheet = dynamic(() => import("./sheets/ProfileSheet").then((m) => m.ProfileSheet), { ssr: false });
const ShareCardSheet = dynamic(() => import("./sheets/ShareCardSheet").then((m) => m.ShareCardSheet), { ssr: false });
const PlayerSheet = dynamic(() => import("./sheets/PlayerSheet").then((m) => m.PlayerSheet), { ssr: false });
const CheatSheet = dynamic(() => import("./sheets/CheatSheet").then((m) => m.CheatSheet), { ssr: false });
const AddAppSheet = dynamic(() => import("./sheets/AddAppSheet").then((m) => m.AddAppSheet), { ssr: false });
const RemindersNudgeSheet = dynamic(() => import("./sheets/RemindersNudgeSheet").then((m) => m.RemindersNudgeSheet), { ssr: false });
const BetaCampaignSheet = dynamic(() => import("./sheets/BetaCampaignSheet").then((m) => m.BetaCampaignSheet), { ssr: false });
const SceneSheet = dynamic(() => import("./sheets/SceneSheet").then((m) => m.SceneSheet), { ssr: false });
const EarningsSheet = dynamic(() => import("./sheets/EarningsSheet").then((m) => m.EarningsSheet), { ssr: false });
const InboxSheet = dynamic(() => import("./sheets/InboxSheet").then((m) => m.InboxSheet), { ssr: false });
const LookupSheet = dynamic(() => import("./sheets/LookupSheet").then((m) => m.LookupSheet), { ssr: false });
const ShopItemSheet = dynamic(() => import("./sheets/ShopItemSheet").then((m) => m.ShopItemSheet), { ssr: false });
const ShopBoughtSheet = dynamic(() => import("./sheets/ShopBoughtSheet").then((m) => m.ShopBoughtSheet), { ssr: false });
const FaceMilestoneSheet = dynamic(() => import("./sheets/FaceMilestoneSheet").then((m) => m.FaceMilestoneSheet), { ssr: false });
const SellLetterSheet = dynamic(() => import("./sheets/SellAppraisalSheet").then((m) => m.SellLetterSheet), { ssr: false });
const SellWordSheet = dynamic(() => import("./sheets/SellAppraisalSheet").then((m) => m.SellWordSheet), { ssr: false });
const CelebrateSheet = dynamic(() => import("./sheets/CelebrateSheet").then((m) => m.CelebrateSheet), { ssr: false });
const BoughtLettersSheet = dynamic(() => import("./sheets/BoughtLettersSheet").then((m) => m.BoughtLettersSheet), { ssr: false });

// Bump the version suffix whenever the onboarding flow materially changes, so players who already
// dismissed an older version see the new one once (v2 added the "Roll to upgrade" step).
const ONBOARDED_KEY = "lexigotchi:onboarded:v2";

const ICON_CTX_VALUE = { weight: "bold", size: 18 } as const;

export function GameApp() {
  // Live $WORD peg — mounted HERE, above every screen, so the re-render on oracle arrival repaints
  // all USD numbers at once (a lower mount could show two peg readings side by side).
  useWordPrice();
  // Before useWalletSighting, which marks this browser as having seen the wallet.
  useVisitCounts();
  // Counts this wallet in the operator console's Players tab, once a day (useWalletSighting).
  useWalletSighting();
  // Attributes a captured ?ref= invite link once the player has a wallet or Farcaster session.
  useReferralCapture();
  useSoundGestures(); // while sound is on, a tap wakes the browser's sound (lib/sound)
  // Pre-launch campaign: short-circuit the whole game and run the "add the app + share a cast →
  // free pack at launch" splash. Lives here (under <Providers> from play/page.tsx) so the Farcaster
  // SDK hooks still work, but above <GameProvider> so none of the game store/screens mount.
  if (PRELAUNCH) return <PreLaunchScreen />;
  const Provider = isChainBacked() ? ChainGameProvider : GameProvider;
  return (
    <CollabLooksProvider>
      <Provider>
        <SceneSync />
        <WishlistSync />
        <EarningsNote />
        <SoundSync />
        <OnboardingHost />
      </Provider>
    </CollabLooksProvider>
  );
}

/** Plays daily wake cues across every Wake surface and holds AudioContext awake while a chain action is busy. */
function SoundSync() {
  const { busy } = useGame();
  useWakeCues();
  useHoldWhileBusy(Boolean(busy));
  return null;
}

/** Owns the once-only onboarding flag (persisted in localStorage) and exposes a replay action. */
function OnboardingHost() {
  const { closeSheet, openSheet } = useGame();
  // Default true so SSR/first paint matches (no overlay → no hydration mismatch); the effect flips
  // it to false for first-run players right after mount.
  const [onboarded, setOnboarded] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(ONBOARDED_KEY) === "1") return;
      // The homepage just told the same four steps: straight to the door (lib/sawHome).
      if (sawHome()) localStorage.setItem(ONBOARDED_KEY, "1");
      else setOnboarded(false);
    } catch {
      /* storage unavailable — just skip onboarding */
    }
  }, []);
  const finish = useCallback(() => {
    try {
      localStorage.setItem(ONBOARDED_KEY, "1");
    } catch {
      /* ignore */
    }
    closeSheet(); // never reveal a sheet that was left open under the overlay
    setOnboarded(true);
    void markOnboardedServer(); // persist "onboarded" server-side (no-op outside a Farcaster client)
    // …except the one a `?link=` URL came for: a first visit from "Link another wallet" lands on
    // the profile, where its Wallets part asks this wallet to sign.
    const link = readPendingLink();
    if (link && !link.madeBy) openSheet({ kind: "profile" });
  }, [closeSheet, openSheet]);
  const replay = useCallback(() => {
    try {
      localStorage.removeItem(ONBOARDED_KEY);
    } catch {
      /* ignore */
    }
    closeSheet(); // start the intro from a clean slate, with no sheet underneath
    setOnboarded(false);
  }, [closeSheet]);

  const onboardingValue = useMemo(() => ({ replay }), [replay]);

  return (
    <OnboardingContext.Provider value={onboardingValue}>
      <Frame onboarded={onboarded} onFinishOnboarding={finish} />
    </OnboardingContext.Provider>
  );
}

function Frame({ onboarded, onFinishOnboarding }: { onboarded: boolean; onFinishOnboarding: () => void }) {
  const { state, closeSheet } = useGame();
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [pendingQuickJump, setPendingQuickJump] = useState(false);
  const [sheetActive, setSheetActive] = useState(state.sheet !== null);
  const prevSheetRef = useRef<Sheet>(state.sheet);

  const closeQuickJump = useCallback(() => {
    setPendingQuickJump(false);
    setQuickJumpOpen(false);
  }, []);

  const openQuickJump = useCallback(() => {
    if (state.sheet !== null || sheetActive) {
      if (state.sheet !== null) closeSheet();
      // Wait for SheetHost to finish unmounting the exiting `<dialog>` before mounting QuickJump
      // so two top-layer modals never overlap and the exiting dialog's close() never steals focus.
      setPendingQuickJump(true);
    } else {
      setQuickJumpOpen(true);
    }
  }, [state.sheet, sheetActive, closeSheet]);

  useEffect(() => {
    const prevSheet = prevSheetRef.current;
    prevSheetRef.current = state.sheet;
    if (!pendingQuickJump) return;
    if (prevSheet === null && state.sheet !== null) {
      // Another sheet opened while waiting for teardown; cancel the queued palette.
      setPendingQuickJump(false);
      return;
    }
    if (state.sheet === null && !sheetActive) {
      setPendingQuickJump(false);
      setQuickJumpOpen(true);
    }
  }, [pendingQuickJump, sheetActive, state.sheet]);

  // Global ⌘K / Ctrl+K shortcut for the desktop Quick Jump palette (Delight & Motion System #7b).
  useEffect(() => {
    if (!onboarded) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        // Ignore OS key-repeat so holding the shortcut cannot flicker the palette open and closed.
        if (e.repeat) return;
        if (quickJumpOpen || pendingQuickJump) {
          closeQuickJump();
        } else {
          openQuickJump();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onboarded, quickJumpOpen, pendingQuickJump, openQuickJump, closeQuickJump]);
  // The Neynar MiniAppProvider calls sdk.actions.ready() once the SDK loads, dismissing the
  // Farcaster splash screen — no manual call needed here.
  // Decided once per screen, as it mounts: animate every screen but the first one shown.
  const lastView = useRef<View | null>(null);
  const viewAnim = useRef<{ view: View; animate: boolean } | null>(null);
  if (viewAnim.current?.view !== state.view) {
    viewAnim.current = { view: state.view, animate: lastView.current !== null };
  }
  lastView.current = state.view;
  const viewIn = viewAnim.current.animate;
  // A new screen starts at its top, not at the old screen's scroll position, unless the link named
  // a part of it (`nav(view, section)`: Today's bounty card, whose section a phone shows under the
  // jackpot). This runs after the screen's own effects, so nothing on mount can undo it. A section
  // already near the top (a wide screen's second column) leaves the page at its top, and one that
  // isn't rendered (the connect panel covers the screen) falls back to the top.
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const scrollToSection = (): boolean => {
      if (!state.section) {
        main.scrollTo({ top: 0 });
        return true;
      }
      const target = Array.from(main.querySelectorAll<HTMLElement>("[data-section]")).find(
        (el) => el.dataset.section === state.section,
      );
      if (!target) return false;
      const offset = target.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
      const pad = parseFloat(getComputedStyle(main).paddingTop) || 0;
      main.scrollTo({ top: offset > main.clientHeight / 3 ? offset - pad : 0 });
      return true;
    };
    if (scrollToSection()) return;
    // Code-split screen may still be mounting: reset to top now and scroll once the section arrives.
    main.scrollTo({ top: 0 });
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => {
      if (scrollToSection()) observer.disconnect();
    });
    observer.observe(main, { childList: true, subtree: true });
    const stop = window.setTimeout(() => observer.disconnect(), 5000);
    return () => {
      window.clearTimeout(stop);
      observer.disconnect();
    };
  }, [state.view, state.section]);

  // Keep the browser tab title in sync with the active SPA screen (WCAG 2.4.2).
  useEffect(() => {
    document.title = `${VIEW_TITLE[state.view]} | Lexigotchi`;
  }, [state.view]);

  return (
    <IconContext.Provider value={ICON_CTX_VALUE}>
      {/* The outer box is the overlay host: fixed to the viewport, so the sheets, onboarding and
          toasts below (absolute inset-0) cover the whole window on desktop, rail included. */}
      <QuickJumpContext.Provider value={openQuickJump}>
        <div className="tabletop-surface fixed inset-0 z-50 flex pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
          <SideRail still={!onboarded} />
        <div className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden">
          <TopBar still={!onboarded} />
          <main ref={mainRef} className="stage-scroll-fade relative mt-1 flex-1 overflow-y-auto px-4 pb-28 pt-3.5 scroll-pt-4 scroll-pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:px-8 md:pb-12 md:pt-4 md:scroll-pb-6">
            {/* Phones: the full width (as before). Desktop: a readable column the screens fill
                with their own grids. Tablets in portrait get a centered phone-width column. */}
            {/* A column at least as tall as the page, so the $WORD line sits at the bottom of a short
                screen and under the content of a long one (starl3xx, 2026-11-25). */}
            <div className="mx-auto flex min-h-full w-full max-w-[560px] flex-col md:max-w-5xl">
              {/* A wallet on a network this screen can't use: say so, with Switch and Disconnect
                  (the game's network, or Base on the $WORD page, whose swap is on Base mainnet). */}
              <WalletNetworkNotice />
              {/* Keyed by view so navigating away from a crashed screen clears the error — otherwise
                  one bad screen holds its error state across every later navigation. */}
              <ScreenErrorBoundary key={state.view}>
                {/* A screen you navigate to arrives in a short cascade (globals.css, .view-in);
                    the first screen on page load just appears. */}
                <div className={viewIn ? "view-in" : undefined}>
                  {PUBLIC_VIEWS.has(state.view) && state.status === "no-wallet" ? (
                    <Screen view={state.view} />
                  ) : (
                    <ChainGate>
                      <Screen view={state.view} />
                    </ChainGate>
                  )}
                </div>
              </ScreenErrorBoundary>
              {/* The $WORD line at the foot of every screen: contract, link, market cap. `mt-auto` takes
                  the spare height above it; the padding keeps it off the content when there is none. */}
              <WordStripLive className="mt-auto pt-10" />
            </div>
          </main>
          <BottomNav />
        </div>
        {quickJumpOpen && <QuickJump open={quickJumpOpen} onClose={closeQuickJump} />}
        <SheetHost onActiveChange={setSheetActive} />
        <AddAppHost />
        <WebRemindersHost />
        <WordmarkUnlockToast />
        <UpdateNotice hidden={!onboarded || sheetActive} />
        {/* Sign In With Farcaster for web players. Listens for the event useViewer().signIn()
            fires — no hidden button to synthetically click, which mobile popup blockers defeated. */}
        <WebSignInHost />
        <XReturnHost />
        <LinkCodeHost />
        <GoHost />
        <FarcasterWalletsHost />
        {!onboarded && <Onboarding onDone={onFinishOnboarding} />}
        {/* Last in the tree so Toaster's popover="manual" effect runs after any modal <dialog>
            showModal() call and stays stacked above sheets in the top layer. */}
        <Toaster />
        </div>
      </QuickJumpContext.Provider>
    </IconContext.Provider>
  );
}

/**
 * Back from X's consent page (/api/x/callback sends the web player to /play?x=linked|canceled|failed):
 * say how it went, reopen the profile, and drop the parameter so a reload doesn't say it again.
 */
/**
 * `?link=<code>`: a "Link another wallet" link opened here (another device, or a Farcaster host). Keep
 * the code for the profile's Wallets part, which asks the connected wallet to sign it.
 */
function LinkCodeHost() {
  const { openSheet } = useGame();
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("link");
    if (!code) return;
    url.searchParams.delete("link");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    if (!/^[0-9a-f]{24}$/.test(code)) return;
    writePendingLink({ code });
    openSheet({ kind: "profile" });
  }, [openSheet]);
  return null;
}

/**
 * Farcaster wallets join the profile (lib/profile/farcasterWallets.ts): once per page load for each
 * wallet and sign-in, ask the server to bring them in (or drop ones Farcaster no longer verifies),
 * and refresh every view of the account when it changed.
 */
function FarcasterWalletsHost() {
  const viewer = useViewer();
  const p = useProfile();
  const qc = useQueryClient();
  const asked = useRef(new Set<string>());
  const key = `${p.address ?? ""}|${viewer.fid ?? ""}|${p.sessionToken ? "s" : ""}`;
  useEffect(() => {
    if (!p.enabled || (!viewer.fid && !p.sessionToken) || asked.current.has(key)) return;
    asked.current.add(key);
    void postFarcasterWalletsSync(p.sessionToken).then((d) => {
      if (!d?.changed) return;
      bustPublicProfile();
      forgetVerifiedWallets();
      for (const k of ["profilePublic", "profileMe", "world", "dailyStatus", "ownedWords", "linkedLetters", "walletHoldings"]) {
        void qc.invalidateQueries({ queryKey: [k] });
      }
    });
  }, [key, p.enabled, p.sessionToken, viewer.fid, qc]);
  return null;
}

function XReturnHost() {
  const { toast, openSheet } = useGame();
  const qc = useQueryClient();
  useEffect(() => {
    const url = new URL(window.location.href);
    const x = url.searchParams.get("x");
    if (!x) return;
    url.searchParams.delete("x");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    if (x === "linked") {
      bustPublicProfile(); // the cached public view would show no X for a while
      for (const k of ["profileMe", "profilePublic", "world", "dailyStatus", "walletHoldings"]) {
        void qc.invalidateQueries({ queryKey: [k] });
      }
      countStep("accountProved", { account: "x" });
      toast("X linked", "good");
      // Stay on the game screen so the newly unlocked free pack and daily buttons (or 90-day age notice) are right in front of them.
      return;
    } else if (x === "held") {
      toast("Your current X account took today’s letter. You can change it tomorrow.", "info");
    } else if (x === "busy") {
      toast("That X account took today’s letter on another wallet. Link it here tomorrow.", "info");
    } else if (x === "canceled") {
      toast("X not linked: you canceled", "info");
    } else {
      toast("Couldn’t link X. Try again.", "bad");
    }
    openSheet({ kind: "profile" });
  }, [openSheet, qc, toast]);
  return null;
}

function Screen({ view }: { view: View }) {
  switch (view) {
    case "home": return <HomeScreen />;
    case "more": return <MoreScreen />;
    case "bag": return <BagScreen />;
    case "mint": return <MintScreen />;
    case "claim": return <ClaimScreen />;
    case "jackpot": return <JackpotScreen />;
    case "dictionary": return <DictionaryScreen />;
    case "leaderboard": return <LeaderboardScreen />;
    case "word": return <WordScreen />;
    case "lhaw": return <LhawScreen />;
    case "swap": return <MarketScreen />;
    case "shop": return <ShopScreen />;
    case "letterpress": return <LetterpressScreen />;
    default: return <HomeScreen />;
  }
}

/**
 * The open sheet, and for SHEET_EXIT_MS after it closes, the sheet that just closed (marked
 * closing) so it can animate out instead of vanishing. Opening another sheet shows it at once.
 */
function SheetHost({ onActiveChange }: { onActiveChange?: (active: boolean) => void }) {
  const { state } = useGame();
  const [last, setLast] = useState<Sheet>(state.sheet);
  const closing = !state.sheet && !!last;
  const active = (state.sheet ?? last) !== null;
  useEffect(() => {
    if (state.sheet) {
      setLast(state.sheet);
      return;
    }
    const id = window.setTimeout(() => setLast(null), SHEET_EXIT_MS);
    return () => window.clearTimeout(id);
  }, [state.sheet]);
  useIsoLayoutEffect(() => {
    onActiveChange?.(active);
  }, [active, onActiveChange]);
  return (
    <SheetClosing.Provider value={closing}>
      <SheetFor sheet={state.sheet ?? last} />
    </SheetClosing.Provider>
  );
}

/** Uploads scene picks made before sign-in once a profile session exists (scenes/useWordScene). */
function EarningsNote() {
  useEarningsNote();
  return null;
}

function SceneSync() {
  useSceneSync();
  return null;
}

/** Keeps the wishlist in this browser and on the profile in step (./useWishlist). */
function WishlistSync() {
  useWishlistSync();
  return null;
}

function SheetFor({ sheet }: { sheet: Sheet }) {
  const state = { sheet };
  if (state.sheet?.kind === "word") return <WordSheet word={state.sheet.word} openCase={state.sheet.openCase} />;
  if (state.sheet?.kind === "mail") return <MailSheet />;
  if (state.sheet?.kind === "roll") return <RollSheet target={state.sheet.target} />;
  if (state.sheet?.kind === "rollRound") return <RollRoundSheet picked={state.sheet.picked} />;
  if (state.sheet?.kind === "wordRollRound") {
    return <WordRollRoundSheet word={state.sheet.word} positions={state.sheet.positions} launchId={state.sheet.launchId} />;
  }
  if (state.sheet?.kind === "ascend") return <AscendSheet word={state.sheet.word} />;
  if (state.sheet?.kind === "balance") return <BalanceSheet />;
  if (state.sheet?.kind === "profile") return <ProfileSheet />;
  if (state.sheet?.kind === "shareCard") return <ShareCardSheet />;
  if (state.sheet?.kind === "player") return <PlayerSheet address={state.sheet.address} />;
  if (state.sheet?.kind === "cheatsheet") return <CheatSheet tab={state.sheet.tab} focus={state.sheet.focus} />;
  if (state.sheet?.kind === "addapp") return <AddAppSheet />;
  if (state.sheet?.kind === "remindersNudge") return <RemindersNudgeSheet />;
  if (state.sheet?.kind === "betaCampaign") return <BetaCampaignSheet />;
  if (state.sheet?.kind === "celebrate") return <CelebrateSheet word={state.sheet.word} bought={state.sheet.bought} />;
  if (state.sheet?.kind === "boughtLetters") return <BoughtLettersSheet letterId={state.sheet.letterId} count={state.sheet.count} unitPrice={state.sheet.unitPrice} had={state.sheet.had} />;
  if (state.sheet?.kind === "scene") return <SceneSheet word={state.sheet.word} fromWord={state.sheet.fromWord} />;
  if (state.sheet?.kind === "sellWord") return <SellWordSheet word={state.sheet.word} fromWord={state.sheet.fromWord} />;
  if (state.sheet?.kind === "sellLetter") return <SellLetterSheet letterId={state.sheet.letterId} />;
  if (state.sheet?.kind === "earnings") return <EarningsSheet />;
  if (state.sheet?.kind === "inbox") return <InboxSheet />;
  if (state.sheet?.kind === "lookup") return <LookupSheet word={state.sheet.word} cases={state.sheet.cases} />;
  if (state.sheet?.kind === "shopItem") return <ShopItemSheet id={state.sheet.id} word={state.sheet.word} />;
  if (state.sheet?.kind === "faceMilestone") {
    return <FaceMilestoneSheet words={state.sheet.words} word={state.sheet.word} face={state.sheet.face} />;
  }
  if (state.sheet?.kind === "shopBought") {
    return (
      <ShopBoughtSheet
        name={state.sheet.name}
        scene={state.sheet.scene}
        isCase={state.sheet.isCase}
        word={state.sheet.word}
        note={state.sheet.note}
      />
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
// Top bar: the page (or the lockup), then the player's corner: the purse and their picture
// ---------------------------------------------------------------------------

/**
 * The top bar (decisions.md #77; starl3xx, 2026-11-28, choosing H2, T-B, and L-A on the "Top Bar and
 * Mailbox" page). At the right is the player's own corner: their picture stands on the end of the
 * balance's plate, one object, like a name badge. The figure opens Your $WORD and the picture opens
 * the profile.
 *
 * - **The balance is a plate, never a chip.** Small corners (6 px) in a bar of circles, the figure in
 *   the card's serif to the tenth (`fmtWordTenth`, "85.4M"), and one line from md: "85.4M test $WORD",
 *   or "85.4M $WORD", and from lg, on a network with a value, "85.4M $WORD (~$15 USD)". A phone puts
 *   "$WORD" (or "test $WORD") under the figure. No dollar figure under lg: the row has no room, and
 *   Your $WORD is one tap away.
 * - **The picture is the largest round thing in the bar** (44 px, 48 from md, the main card's 3 px
 *   ring), so it reads as the player, never as one more button.
 * - **The Testnet chip shows from md only.** On a phone "test $WORD" beside the figure says it.
 * - **Under 360 px the lockup gives way to its tile alone** (logo A): at 91 px the row was wider than
 *   a 320 px screen, and the picture went off its edge. The practice game's row also has Skip a day,
 *   so there it gives way under 390 px, and its streak chip shows from md only.
 *
 * `still`: the intro is up, and its own lockup is the living one (one living mark at a time).
 */
function TopBar({ still }: { still: boolean }) {
  const { state, skipDay, openSheet, nav } = useGame();
  const { isNight } = useAppTheme();
  const room = ROOM_ATMOSPHERE[state.view];
  const signedOut = isSignedOut(state);
  const onGated = isWalletOnlyView(state.view);
  // The mailbox: on a computer a panel drops from the bar; on a phone it is a sheet (decisions.md #77).
  const inbox = useInbox();
  const mdUp = useMdUp();
  const [inboxOpen, setInboxOpen] = useState(false);
  const inboxBtn = useRef<HTMLButtonElement>(null);
  const skipNextInboxClick = useRef(false);
  const skipResetTimer = useRef<number | undefined>(undefined);
  const clearSkipListeners = useRef<(() => void) | null>(null);
  useEffect(() => {
    return () => {
      window.clearTimeout(skipResetTimer.current);
      clearSkipListeners.current?.();
    };
  }, []);
  const closeInbox = useCallback((returnFocus: boolean) => {
    setInboxOpen(false);
    if (returnFocus) inboxBtn.current?.focus();
  }, []);
  const helpBtn = (
    <button
      onClick={() => openSheet({ kind: "cheatsheet" })}
      title="Cheat sheet: how to play, prices & odds"
      aria-label="Open the cheat sheet"
      // Phones only: on desktop the rail's "Cheat sheet" is the same thing (starl3xx, 2026-11-24).
      className="hit-44 hud-circle-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full md:hidden"
    >
      <GameIcon name="rulesCard" size={16} surface={isNight ? "dark" : "light"} />
    </button>
  );
  return (
    <div className="relative z-10 px-3 pt-[max(0.625rem,env(safe-area-inset-top))] md:px-8 md:pt-3">
      <header
        className={`app-topbar ${room.headClass} mx-auto flex w-full max-w-[560px] items-center justify-between gap-2 rounded-2xl px-3 py-2 md:max-w-5xl md:px-4 md:py-2.5`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {/* The lockup (components/brand/Lockup): on a phone the header has it, on a wide screen the rail
              does. It is 132 px wide at its full size and GIVES WAY as the row tightens, down to 91 px;
              under 360 px it shows only its tile (A, the square mark), cut from the same drawing so the
              eyes stay alive (under 390 px in the practice game, whose row also has Skip a day). Only
              the lockup gives way: letting this whole group shrink slid the chip beside it under the
              balance. */}
          <span className={state.chainBacked ? TILE_UNDER_360 : TILE_UNDER_390}>
            <Lockup alive={!still} height={28} className={state.chainBacked ? LOCKUP_UNDER_360 : LOCKUP_UNDER_390} />
          </span>
          {/* Desktop: the floating collector's tray shows the brand, so the room header names the page + room. */}
          {state.view === "word" && <GameIcon name="wordCoin" size={20} className="hidden shrink-0 md:inline-block" />}
          {state.view === "lhaw" && <LhawMark size={20} className="hidden shrink-0 md:inline-block" />}
          <h1 className="hidden min-w-0 truncate font-display text-xl font-extrabold tracking-tight md:block">{VIEW_TITLE[state.view]}</h1>
          <span className={`hidden shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium lg:inline-flex ${room.pillClass}`}>
            {room.label}
          </span>
          {/* Hidden on the chain store: there is no on-chain streak yet, and a hardcoded 0 in a
              flame chip reads as a real streak the player just lost. Absent beats wrong. */}
          {/* From md only: a phone's row has no room for it beside Skip a day. */}
          {!state.chainBacked && (
            <span data-practice-only className="hidden shrink-0 items-center gap-0.5 rounded-full border-2 border-ink bg-candy-deep px-1.5 py-0.5 text-[10px] font-medium text-paper md:inline-flex">
              <GameIcon name="burn" size={12} surface="dark" /> {state.streak}
            </span>
          )}
          {/* The chain game on Base Sepolia: say so, so nobody takes test $WORD for the real token. From
              md only: on a phone the balance's own "test $WORD" says it, and the row has no room. */}
          {state.chainBacked && NETWORK.isTestnet && (
            <span
              className="hidden shrink-0 whitespace-nowrap rounded-full border-2 border-ink bg-card px-1.5 py-0.5 text-[10px] font-medium text-ink/70 md:inline"
              title="This game runs on Base Sepolia, a test network, with test $WORD."
            >
              Testnet
            </span>
          )}
        </div>
        {/* gap-2 keeps the 44 px tap areas (hit-44) clear without overflowing narrow phones. */}
        <div className="flex shrink-0 items-center gap-2 min-[380px]:gap-2.5">
          <ParlorLampButton size="sm" className="md:hidden" />
          {helpBtn}
          {/* Practice game only: onchain, time moves on its own (and the chain store's skipDay is a no-op). */}
          {!state.chainBacked && (
            <button
              onClick={skipDay}
              title="Skip a day (practice): pays your earning words, makes your words a day sleepier, and draws a new daily word"
              className="hit-44 hud-circle-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              aria-label="Skip a day"
            >
              <SkipForward weight="fill" size={14} />
            </button>
          )}
          {signedOut ? (
            <Button
              size="sm"
              variant={onGated ? "ghost" : "primary"}
              onClick={() => (onGated ? focusConnectDoor() : nav("home"))}
            >
              <span className="sm:hidden">Connect</span>
              <span className="hidden sm:inline">Connect wallet</span>
            </Button>
          ) : (
            <>
              <InboxButton
                ref={inboxBtn}
                count={inbox.count}
                open={inboxOpen && mdUp}
                onPointerDown={() => {
                  if (mdUp && inboxOpen && typeof HTMLElement !== "undefined" && Object.hasOwn(HTMLElement.prototype, "popover")) {
                    skipNextInboxClick.current = true;
                    clearSkipListeners.current?.();
                    const reset = () => {
                      clearSkipListeners.current?.();
                      // Clear after the click turn so a pointerup/pointercancel that never produces a
                      // click (e.g. dragging off the button) cannot leave the skip flag stuck.
                      window.clearTimeout(skipResetTimer.current);
                      skipResetTimer.current = window.setTimeout(() => {
                        skipNextInboxClick.current = false;
                      }, 0);
                    };
                    window.addEventListener("pointerup", reset, { once: true });
                    window.addEventListener("pointercancel", reset, { once: true });
                    clearSkipListeners.current = () => {
                      window.removeEventListener("pointerup", reset);
                      window.removeEventListener("pointercancel", reset);
                      clearSkipListeners.current = null;
                    };
                  }
                }}
                onClick={() => {
                  if (skipNextInboxClick.current) {
                    skipNextInboxClick.current = false;
                    window.clearTimeout(skipResetTimer.current);
                    clearSkipListeners.current?.();
                    return;
                  }
                  if (mdUp) setInboxOpen((o) => !o);
                  else openSheet({ kind: "inbox" });
                }}
              />
              {/* The player's corner, at the far right, where players look for their account. */}
              <div className="flex shrink-0 items-center">
                <PurseButton />
                <ViewerChip />
              </div>
            </>
          )}
        </div>
        {!signedOut && inboxOpen && mdUp && <InboxPanel inbox={inbox} button={inboxBtn} onClose={closeInbox} />}
      </header>
    </div>
  );
}

// The phone's lockup and where it gives way to its tile alone (whole class names, for Tailwind).
const TILE_UNDER_360 = "min-w-[91px] shrink overflow-hidden md:hidden max-[359px]:w-[26px] max-[359px]:min-w-0 max-[359px]:shrink-0";
const TILE_UNDER_390 = "min-w-[91px] shrink overflow-hidden md:hidden max-[389px]:w-[26px] max-[389px]:min-w-0 max-[389px]:shrink-0";
const LOCKUP_UNDER_360 = "h-auto w-full max-[359px]:h-7 max-[359px]:w-auto max-[359px]:max-w-none";
const LOCKUP_UNDER_390 = "h-auto w-full max-[389px]:h-7 max-[389px]:w-auto max-[389px]:max-w-none";

/**
 * The balance's plate. Its right end runs under the player's picture (ViewerChip), so it has no
 * border there and room for the picture's overlap. Opens Your $WORD.
 */
function PurseButton() {
  const { state, openSheet } = useGame();
  const ready = state.status === "ready";
  const prevBal = useRef<number | null>(null);
  const flashTimer = useRef<number | undefined>(undefined);
  const [goldFlash, setGoldFlash] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const prev = prevBal.current;
    prevBal.current = state.balance;
    if (prev !== null && state.balance > prev) {
      setGoldFlash(true);
      window.clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => setGoldFlash(false), 320);
    }
  }, [ready, state.balance]);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);
  // The dollar figure is in the bar from lg, the owner's "85.4M $WORD (~$15 USD)": a phone's row has
  // no room for it, and at md it wrapped the longest page title ("Let’s Have A Word!") onto two lines.
  // The test game says "test $WORD (≈$15)" (starl3xx, 2026-11-29): what the balance is at the current
  // $WORD price, which Your $WORD (the sheet this opens) says in words. Only with a live price.
  // The test network's mark holds from the first frame, before the balance is known: on a phone the
  // Testnet chip is gone, and this line is what says it (Bugbot on #369).
  const unit = wordUnit(state);
  const usd = ready ? usdApprox(state.balance) : null;
  const wide = !usd ? unit : isTestWord(state) ? `test $WORD (${usd})` : `$WORD (~${fmtUsdShort(usdOf(state.balance))} USD)`;
  return (
    <button
      onClick={() => openSheet({ kind: "balance" })}
      title="Your $WORD: view your balance and buy more"
      aria-label="Your $WORD balance: open your wallet"
      className={`round-btn flex flex-col items-end rounded-l-xl border-y-2 border-l-2 border-ink bg-card py-1 pl-3 pr-6 leading-none md:flex-row md:items-baseline md:gap-1.5 md:py-2 md:pl-3.5 md:pr-7 ${goldFlash ? "purse-gold-flash" : ""}`}
    >
      {/* An unknown balance renders as "–", never as 0: a player who sees 0 concludes they are broke
          (or robbed), and every affordability affordance downstream agrees with it. */}
      <span className="fig text-[15px] md:text-base">{ready ? <TweenNumber value={state.balance} format={fmtWordTenth} /> : "–"}</span>
      <span className="mt-0.5 whitespace-nowrap text-[10px] text-ink/70 md:mt-0 md:text-xs lg:hidden">{unit}</span>
      <span className="hidden whitespace-nowrap text-xs text-ink/70 lg:inline">{wide}</span>
    </button>
  );
}

/**
 * The player's picture (from the linked account they chose: useProfile's resolveIdentity), or a
 * smiley. Opens the Profile sheet. It stands on the end of the balance's plate (PurseButton), drawn
 * over it, and is the largest round thing in the bar.
 */
function ViewerChip() {
  const v = useViewer();
  const p = useProfile();
  const me = resolveIdentity(v, p.profile);
  const { openSheet } = useGame();
  const { isNight } = useAppTheme();
  const size = "h-11 w-11 md:h-12 md:w-12";
  if (v.environment === "loading") {
    return <span className={`relative -ml-4 shrink-0 animate-pulse rounded-full border-[3px] border-ink bg-paper-dark ${size}`} />;
  }
  return (
    <button
      onClick={() => openSheet({ kind: "profile" })}
      title={me.name ? `${me.name}: your profile` : "Your profile"}
      aria-label={me.name ? `Your profile, ${me.name}` : "Your profile and linked accounts"}
      // The fill is the button's, so the round button's hover shows through a picture's clear parts and the smiley.
      className="round-btn gi-host relative -ml-4 shrink-0 rounded-full bg-card"
    >
      {me.pfpUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={me.pfpUrl} alt="" width={48} height={48} decoding="async" referrerPolicy="no-referrer" className={`rounded-full border-[3px] border-ink object-cover ${size}`} />
      ) : (
        <span className={`flex items-center justify-center rounded-full border-[3px] border-ink text-ink/70 ${size}`}>
          <GameIcon name="awake" size={22} surface={isNight ? "dark" : "light"} place="badge" />
        </span>
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Collector’s Tabletop Side Rail (md and up) — Hybrid 1A + 1C tray with custom scroll & collapse
// ---------------------------------------------------------------------------

/**
 * Screens that show public information and need no wallet, plus More, the directory that reaches
 * them on a phone. With NO wallet, ChainGate would cover them with the connect panel, and a visitor
 * deciding whether to play should be able to read them. Only that case skips the gate: while a
 * connected wallet's bag is loading, or the chain read failed, the gate still shows its skeleton or
 * error, so the Dictionary never says "you own 0" before the bag arrives (Bugbot on #121).
 */
// Shared live-world screens stay open with no wallet; only the player's personal desk
// (`Today`, `Collection`, `Mint`, `Spell`) waits for a wallet.
export const PUBLIC_VIEWS: ReadonlySet<View> = new Set<View>([
  "jackpot",
  "leaderboard",
  "swap",
  "shop",
  "dictionary",
  "letterpress",
  "word",
  "lhaw",
  "more",
]);

/** The page title the desktop header shows. */
const VIEW_TITLE: Record<View, string> = {
  home: "Today",
  bag: "Collection",
  mint: "Mint letters",
  claim: "Spell a word",
  jackpot: "Jackpot & bounty",
  dictionary: "Dictionary",
  leaderboard: "Leaderboard",
  word: "$WORD",
  lhaw: "Let’s Have A Word!",
  swap: "Market",
  shop: "Shop",
  letterpress: "Letterpress",
  more: "More",
};

/** Room atmosphere for the floating desktop header band (Part 4C + 4F). */
const ROOM_ATMOSPHERE: Record<View, { label: string; headClass: string; pillClass: string }> = {
  home:        { label: "Craft + Care",   headClass: "stage-head-care",    pillClass: "room-pill-care" },
  bag:         { label: "Craft + Care",   headClass: "stage-head-care",    pillClass: "room-pill-care" },
  mint:        { label: "Craft + Care",   headClass: "stage-head-care",    pillClass: "room-pill-care" },
  claim:       { label: "Craft + Care",   headClass: "stage-head-care",    pillClass: "room-pill-care" },
  jackpot:     { label: "Win",            headClass: "stage-head-win",     pillClass: "room-pill-win" },
  leaderboard: { label: "Win",            headClass: "stage-head-win",     pillClass: "room-pill-win" },
  swap:        { label: "Collect",        headClass: "stage-head-collect", pillClass: "room-pill-collect" },
  shop:        { label: "Collect",        headClass: "stage-head-collect", pillClass: "room-pill-collect" },
  dictionary:  { label: "Collect",        headClass: "stage-head-collect", pillClass: "room-pill-collect" },
  letterpress: { label: "Collect",        headClass: "stage-head-collect", pillClass: "room-pill-collect" },
  word:        { label: "$WORD universe", headClass: "stage-head-word",    pillClass: "room-pill-word" },
  lhaw:        { label: "$WORD universe", headClass: "stage-head-word",    pillClass: "room-pill-word" },
  more:        { label: "Craft + Care",   headClass: "stage-head-care",    pillClass: "room-pill-care" },
};

type RailIcon = React.ComponentType<{ size?: number; weight?: "regular" | "fill" | "bold"; className?: string }>;
type RailItem = { view: View; label: string; Icon?: RailIcon; gameIcon?: GameIconName; badge?: string };

const RAIL_GROUPS: { id: string; items: RailItem[] }[] = [
  {
    id: "care",
    items: [
      { view: "home", label: "Today", gameIcon: "today" },
      { view: "bag", label: "Collection", gameIcon: "collection" },
      { view: "mint", label: "Mint", gameIcon: "pack" },
      { view: "claim", label: "Spell", gameIcon: "spell" },
    ],
  },
  {
    id: "win",
    items: [
      { view: "jackpot", label: "Jackpot", gameIcon: "pot" },
      { view: "leaderboard", label: "Leaderboard", gameIcon: "leaderboard" },
    ],
  },
  {
    id: "collect",
    items: [
      { view: "swap", label: "Market", gameIcon: "market" },
      { view: "dictionary", label: "Dictionary", gameIcon: "dictionary" },
      { view: "letterpress", label: "Letterpress", gameIcon: "letterpress", badge: "Soon" },
    ],
  },
];

const RAIL_COLLAPSED_KEY = "lexigotchi:rail-collapsed";

function SideRail({ still }: { still: boolean }) {
  const onOpenQuickJump = useContext(QuickJumpContext);
  const { state, nav, openSheet } = useGame();
  const lp = useLetterpressStatus();
  const { isNight } = useAppTheme();
  const openUrl = useOpenUrl();
  const [collapsed, setCollapsed] = useState(false);

  // Restore saved collapse preference after mount (keeps SSR + hydration identical).
  useEffect(() => {
    try {
      if (localStorage.getItem(RAIL_COLLAPSED_KEY) === "1") setCollapsed(true);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(RAIL_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // Bespoke tray scroll state (fade edges + clickable nudge pills + 3px whisper thumb)
  const scRef = useRef<HTMLDivElement>(null);
  const [scrollUi, setScrollUi] = useState({ canScroll: false, showTop: false, showBot: false, thumbH: 24, thumbTop: 0, scrolling: false });
  const scrollTimer = useRef<number | undefined>(undefined);

  const syncScroll = useCallback(() => {
    const sc = scRef.current;
    if (!sc) return;
    const canScroll = sc.scrollHeight > sc.clientHeight + 2;
    const showTop = canScroll && sc.scrollTop > 4;
    const showBot = canScroll && sc.scrollTop + sc.clientHeight < sc.scrollHeight - 4;
    let thumbH = 24;
    let thumbTop = 0;
    if (canScroll) {
      const trackH = Math.max(24, sc.clientHeight - 16);
      thumbH = Math.max(24, (sc.clientHeight / sc.scrollHeight) * trackH);
      thumbTop = (sc.scrollTop / Math.max(1, sc.scrollHeight - sc.clientHeight)) * (trackH - thumbH);
    }
    setScrollUi((prev) => ({ ...prev, canScroll, showTop, showBot, thumbH, thumbTop }));
  }, []);

  // Traveling active highlight inside `.tray-scroll` (Delight & Motion System #1)
  const [railThumb, setRailThumb] = useState<{ top: number; height: number; ready: boolean; show: boolean }>({
    top: 0,
    height: 36,
    ready: false,
    show: false,
  });

  const syncRailThumb = useCallback(() => {
    const sc = scRef.current;
    if (!sc) return;
    const activeBtn = sc.querySelector<HTMLElement>('[data-rail-active="true"]');
    if (!activeBtn) {
      setRailThumb((prev) => (prev.show ? { ...prev, show: false } : prev));
      return;
    }
    const top = activeBtn.offsetTop;
    const height = activeBtn.offsetHeight;
    setRailThumb((prev) =>
      prev.show && prev.top === top && prev.height === height && prev.ready
        ? prev
        : { top, height, ready: true, show: true },
    );
  }, []);

  useIsoLayoutEffect(() => {
    syncRailThumb();
  }, [syncRailThumb, state.view, collapsed, state.chainBacked]);

  useEffect(() => {
    const sc = scRef.current;
    if (!sc) return;
    syncScroll();
    syncRailThumb();
    const onScroll = () => {
      syncScroll();
      setScrollUi((prev) => (prev.scrolling ? prev : { ...prev, scrolling: true }));
      window.clearTimeout(scrollTimer.current);
      scrollTimer.current = window.setTimeout(() => {
        setScrollUi((prev) => ({ ...prev, scrolling: false }));
      }, 700);
    };
    sc.addEventListener("scroll", onScroll, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        syncScroll();
        syncRailThumb();
      });
      ro.observe(sc);
    }
    return () => {
      sc.removeEventListener("scroll", onScroll);
      ro?.disconnect();
      window.clearTimeout(scrollTimer.current);
    };
  }, [syncScroll, syncRailThumb, collapsed, state.chainBacked]);

  const signedOut = isSignedOut(state);
  const news = useRoomNews();

  const renderRow = (it: RailItem, inScrollList = true) => {
    const active = state.view === it.view;
    const locked = signedOut && isWalletOnlyView(it.view);
    const darkSurface = active ? !isNight : isNight;
    const Icon = it.Icon;
    const lpOpen = it.view === "letterpress" && lp.deployed && Boolean(lp.status?.window.open && !lp.status?.paused);
    const badge =
      it.view === "letterpress" && lp.deployed
        ? lpOpen
          ? "Open"
          : lp.status?.paused
            ? "Paused"
            : "Sat"
        : it.badge;
    return (
      <button
        key={it.view}
        onClick={() => nav(it.view)}
        aria-current={active ? "page" : undefined}
        data-rail-active={inScrollList && active ? "true" : undefined}
        title={collapsed ? (locked ? `${it.label} (connect wallet)` : it.label) : undefined}
        className={`tray-nav-btn relative z-[1] flex w-full items-center gap-2.5 rounded-xl text-left text-sm font-medium ${
          collapsed ? "justify-center px-0 py-2" : "px-3 py-2"
        } ${active ? (inScrollList && railThumb.show ? "is-active is-thumb-backed" : "is-active") : ""}`}
      >
        <span className="tray-nav-ic inline-flex shrink-0">
          {it.gameIcon ? (
            <MomentIcon
              name={it.gameIcon}
              size={20}
              surface={darkSurface ? "dark" : "light"}
              place="nav"
              touchPlayOn={active}
              playOn={news[it.view]}
            />
          ) : (
            Icon && <Icon size={20} weight={active ? "fill" : "regular"} />
          )}
        </span>
        {!collapsed && <span className="truncate">{it.label}</span>}
        {!collapsed && badge && (
          <span
            className={`tray-nav-badge ml-auto shrink-0 rounded-full border-[1.25px] px-1.5 py-0.5 text-xs font-medium leading-none ${
              lpOpen
                ? "border-teal-ink/40 bg-teal/25 text-teal-ink"
                : "border-gold-ink/40 bg-gold/30 text-gold-ink"
            }`}
          >
            {badge}
          </span>
        )}
        {!collapsed && !badge && locked && (
          <Lock
            size={13}
            weight="bold"
            aria-hidden
            className={`ml-auto shrink-0 ${active ? "opacity-70" : "text-ink/40"}`}
          />
        )}
      </button>
    );
  };

  const wordActive = state.view === "word";
  const lhawActive = state.view === "lhaw";
  const wordDarkSurface = wordActive ? !isNight : isNight;

  return (
    <div
      className={`relative z-10 hidden h-full shrink-0 py-3 pl-3 transition-[width] duration-300 md:flex ${
        collapsed ? "w-[78px]" : "w-[238px]"
      }`}
    >
      <aside className="tray-chrome flex h-full w-full flex-col rounded-2xl">
        {/* Real blinking Lockup — clips cleanly to the L tile when collapsed */}
        <a
          href="/"
          title="Lexigotchi home"
          className={`flex shrink-0 items-center rounded-t-2xl border-b border-dashed border-ink/15 py-3 ${
            collapsed ? "justify-center px-0" : "px-4"
          }`}
        >
          <span className={collapsed ? "inline-block w-[30px] shrink-0 overflow-hidden" : "inline-flex items-center"}>
            <Lockup alive={!still} height={32} />
          </span>
        </a>

        {/* Quick Jump trigger (Delight & Motion System #7b — desktop ⌘K palette) */}
        <div className={`shrink-0 pt-2 ${collapsed ? "flex justify-center px-2" : "px-2.5"}`}>
          {collapsed ? (
            <Tooltip label="Quick jump ⌘K" side="right">
              <button
                type="button"
                onClick={onOpenQuickJump}
                aria-label="Quick jump"
                className="tray-search-btn flex h-8 w-8 items-center justify-center rounded-xl"
              >
                <MagnifyingGlass size={15} weight="bold" aria-hidden />
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={onOpenQuickJump}
              aria-label="Quick jump"
              className="tray-search-btn flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium"
            >
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                <MagnifyingGlass size={14} weight="bold" className="shrink-0" aria-hidden />
                <span className="truncate">Jump or look up…</span>
              </span>
              <kbd className="qj-kbd">⌘K</kbd>
            </button>
          )}
        </div>

        {/* Game navigation: scrollable primary rail groups + pinned $WORD & LHAW chips above the lamp dock */}
        <nav className="flex min-h-0 flex-1 flex-col" aria-label="Game">
          {/* Bespoke custom scroll tray (fade edges + clickable nudge pills + 3px whisper thumb) */}
          <div className={`tray-scroll-host ${scrollUi.canScroll ? "can-scroll" : ""} ${scrollUi.scrolling ? "is-scrolling" : ""}`}>
            <div className={`tray-fade is-top ${scrollUi.showTop ? "is-show" : ""}`}>
              <button
                type="button"
                className="tray-nudge"
                disabled={!scrollUi.showTop}
                tabIndex={scrollUi.showTop ? 0 : -1}
                aria-hidden={!scrollUi.showTop}
                aria-label="Scroll navigation up"
                onClick={() => scRef.current?.scrollBy({ top: -96, behavior: "smooth" })}
              >
                ⌃
              </button>
            </div>

            <div ref={scRef} className="tray-scroll relative px-2.5 py-2">
              {railThumb.ready && (
                <span
                  aria-hidden
                  className={`rail-thumb ${railThumb.show ? "is-visible" : ""}`}
                  style={{ height: `${railThumb.height}px`, transform: `translateY(${railThumb.top}px)` }}
                />
              )}
              {RAIL_GROUPS.map((group, gi) => {
                const items =
                  group.id === "collect" && (state.chainBacked || process.env.NEXT_PUBLIC_DOCS_SHOTS === "1") && shopEnabled()
                    ? [group.items[0], { view: "shop" as View, label: "Shop", gameIcon: "shop" as GameIconName }, ...group.items.slice(1)]
                    : group.items;
                return (
                  <div key={group.id}>
                    <div className="space-y-0.5">{items.map((it) => renderRow(it, true))}</div>
                    {gi < RAIL_GROUPS.length - 1 && <hr className="tray-divider" />}
                  </div>
                );
              })}
            </div>

            <div className={`tray-fade is-bot ${scrollUi.showBot ? "is-show" : ""}`}>
              <button
                type="button"
                className="tray-nudge"
                disabled={!scrollUi.showBot}
                tabIndex={scrollUi.showBot ? 0 : -1}
                aria-hidden={!scrollUi.showBot}
                aria-label="Scroll navigation down"
                onClick={() => scRef.current?.scrollBy({ top: 96, behavior: "smooth" })}
              >
                ⌄
              </button>
            </div>

            <div className="tray-rail-track" aria-hidden>
              <div className="tray-rail-thumb" style={{ height: `${scrollUi.thumbH}px`, top: `${scrollUi.thumbTop}px` }} />
            </div>
          </div>

          {/* 2-up bottom chips ($WORD & LHAW) pinned directly above the lamp dock */}
          <div className="shrink-0 px-2.5 pb-2.5 pt-1.5">
            {collapsed ? (
              <div className="space-y-0.5">
                {renderRow({ view: "word", label: "$WORD", gameIcon: "wordCoin" }, false)}
                {renderRow({ view: "lhaw", label: "Let’s Have A Word!", Icon: LhawMark }, false)}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 px-0.5">
                <button
                  onClick={() => nav("word")}
                  aria-current={wordActive ? "page" : undefined}
                  title="$WORD"
                  className={`tray-chip-btn flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium ${
                    wordActive ? "is-active" : ""
                  }`}
                >
                  <GameIcon name="wordCoin" size={16} surface={wordDarkSurface ? "dark" : "light"} />
                  <span>$WORD</span>
                </button>
                <button
                  onClick={() => nav("lhaw")}
                  aria-current={lhawActive ? "page" : undefined}
                  title="Let’s Have A Word!"
                  className={`tray-chip-btn flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-medium ${
                    lhawActive ? "is-active" : ""
                  }`}
                >
                  <LhawMark size={16} />
                  <span>LHAW</span>
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* Footer Instrument Dock: Parlor Lamp · Rules Card · X · Telegram · Sky Docs · Collapse */}
        <div
          className={`flex shrink-0 items-center justify-between gap-1 border-t border-dashed border-ink/15 py-2.5 ${
            collapsed ? "flex-col px-2.5" : "flex-row px-2"
          }`}
        >
          <Tooltip label={isNight ? "Lights on" : "Lights off"} side={collapsed ? "right" : "top"} align={collapsed ? "center" : "start"}>
            <ParlorLampButton size="sm" suppressTitle className={collapsed ? "" : "!h-[30px] !w-[30px]"} />
          </Tooltip>
          {!collapsed && (
            <div className="flex items-center gap-1">
              <Tooltip label="Cheat sheet" side="top">
                <button
                  type="button"
                  onClick={() => openSheet({ kind: "cheatsheet" })}
                  aria-label="Open the cheat sheet"
                  className="hud-circle-btn flex h-[30px] w-[30px] items-center justify-center rounded-full"
                >
                  <GameIcon name="rulesCard" size={16} surface={isNight ? "dark" : "light"} />
                </button>
              </Tooltip>
              <Tooltip label={`@${X_HANDLE} on X`} side="top">
                <button
                  type="button"
                  onClick={() => void openUrl(X_URL)}
                  aria-label={`@${X_HANDLE} on X`}
                  className="hud-circle-btn flex h-[30px] w-[30px] items-center justify-center rounded-full"
                >
                  <XLogo size={15} weight="regular" />
                </button>
              </Tooltip>
              {TELEGRAM_GROUP_URL && (
                <Tooltip label="Join Telegram group ↗" side="top">
                  <button
                    type="button"
                    onClick={() => void openUrl(TELEGRAM_GROUP_URL)}
                    aria-label="Join the Lexigotchi Telegram group"
                    className="hud-circle-btn flex h-[30px] w-[30px] items-center justify-center rounded-full"
                  >
                    <TelegramLogo size={15} weight="regular" />
                  </button>
                </Tooltip>
              )}
              <Tooltip label="Player docs ↗" side="top">
                <button
                  type="button"
                  onClick={() => void openUrl(DOCS_URL)}
                  aria-label="Open Lexigotchi Docs"
                  className="hud-circle-btn flex h-[30px] w-[30px] items-center justify-center rounded-full"
                >
                  <GameIcon name="docs" size={16} surface={isNight ? "dark" : "light"} />
                </button>
              </Tooltip>
            </div>
          )}
          <Tooltip
            label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            side={collapsed ? "right" : "top"}
            align={collapsed ? "center" : "end"}
          >
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              className={`hud-circle-btn flex items-center justify-center rounded-full ${collapsed ? "h-8 w-8" : "h-[30px] w-[30px]"}`}
            >
              {collapsed ? <CaretDoubleRight size={15} weight="bold" /> : <CaretDoubleLeft size={15} weight="bold" />}
            </button>
          </Tooltip>
        </div>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bottom nav (below md) — floating pill dock with traveling ink highlight (#1)
// ---------------------------------------------------------------------------

const TABS: RailItem[] = [
  { view: "home", label: "Today", gameIcon: "today" },
  { view: "bag", label: "Collection", gameIcon: "collection" },
  { view: "mint", label: "Mint", gameIcon: "pack" },
  { view: "jackpot", label: "Win", gameIcon: "pot" },
];

const SIGNED_OUT_TABS: RailItem[] = [
  { view: "home", label: "Today", gameIcon: "today" },
  { view: "jackpot", label: "Win", gameIcon: "pot" },
  { view: "swap", label: "Market", gameIcon: "market" },
  { view: "dictionary", label: "Words", gameIcon: "dictionary" },
];

const MORE: View[] = ["more", "claim", "dictionary", "leaderboard", "word", "lhaw", "swap", "shop", "letterpress"];

/**
 * A room's news, which plays its tab's icon once (decisions.md #123): a claim landing plays
 * Collection and Spell. Unknown while the words load, so the first list plays nothing.
 */
/**
 * A tab's news (decisions.md #123): the Bag's icon plays when a word joins the Bag (claimed,
 * bought, or sent), the Claim tab's for each claim. Both stores open the celebrate sheet as a
 * claim lands, with no `bought` (a purchase opens it with its price), so each one counts, a
 * dissolved word spelled again included.
 */
function useRoomNews(): Partial<Record<View, unknown>> {
  const { state } = useGame();
  const known = !state.wordsLoading && !state.wordsError;
  const joined = useRise(known ? state.words.length : undefined);
  const [claims, setClaims] = useState(0);
  const sheet = state.sheet;
  useEffect(() => {
    if (sheet?.kind === "celebrate" && !sheet.bought) setClaims((n) => n + 1);
  }, [sheet]);
  return { bag: joined, claim: claims };
}

function BottomNav() {
  const { state, nav } = useGame();
  const { isNight } = useAppTheme();
  const news = useRoomNews();
  const signedOut = isSignedOut(state);
  const tabs = signedOut ? SIGNED_OUT_TABS : TABS;
  const tabIdx = tabs.findIndex((t) => t.view === state.view);
  const onMore = signedOut ? tabIdx < 0 : MORE.includes(state.view);
  const activeIdx = onMore ? tabs.length : tabIdx;
  const totalSlots = tabs.length + 1;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] md:hidden">
      <nav
        aria-label="Primary"
        className="tray-chrome pointer-events-auto relative mx-auto grid max-w-[560px] grid-cols-5 items-stretch rounded-2xl p-1.5"
      >
        {activeIdx >= 0 && (
          <span
            aria-hidden
            className="nav-dock-thumb"
            style={{
              width: `calc((100% - 0.75rem) / ${totalSlots})`,
              transform: `translateX(${activeIdx * 100}%)`,
            }}
          />
        )}
        {tabs.map((t) => (
          <NavBtn
            key={t.view}
            active={state.view === t.view}
            isNight={isNight}
            Icon={t.Icon}
            gameIcon={t.gameIcon}
            news={news[t.view]}
            label={t.label}
            onClick={() => nav(t.view)}
          />
        ))}
        <NavBtn active={onMore} isNight={isNight} Icon={DotsThree} label="More" onClick={() => nav("more")} />
      </nav>
    </div>
  );
}

function NavBtn({
  active,
  isNight,
  Icon,
  gameIcon,
  news,
  label,
  onClick,
}: {
  active: boolean;
  isNight: boolean;
  Icon?: RailIcon;
  gameIcon?: GameIconName;
  /** The room's news (`useRoomNews`): a change plays the tab's icon once. */
  news?: unknown;
  label: string;
  onClick: () => void;
}) {
  const darkSurface = active ? !isNight : isNight;
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`tray-nav-btn relative z-[1] flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-xs font-medium ${
        active ? "is-active is-thumb-backed" : ""
      }`}
    >
      <span className="nav-dock-ic inline-flex">
        {gameIcon ? (
          <MomentIcon
            name={gameIcon}
            size={22}
            surface={darkSurface ? "dark" : "light"}
            place="nav"
            touchPlayOn={active}
            playOn={news}
          />
        ) : (
          Icon && <Icon size={22} weight={active ? "fill" : "regular"} aria-hidden />
        )}
      </span>
      {label}
    </button>
  );
}
