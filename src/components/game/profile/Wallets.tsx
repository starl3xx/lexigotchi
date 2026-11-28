"use client";
/**
 * Your wallets: one account across several wallets (lib/db/walletLinks.ts on the server). Was the
 * profile's Wallets card; regrouped in decisions.md #68.
 *
 * Three states, one part:
 * - This wallet holds a link code from another wallet (made here before a wallet switch, or opened
 *   from a `?link=` URL on another device or in a Farcaster host): offer to link it.
 * - A code was just made here: say how to sign with the other wallet (switch wallets here, or open
 *   the link where that wallet lives), until it joins or the code expires.
 * - Otherwise: the game wallet first, then the account's other wallets with what each holds, ONE
 *   line of advice from the rule the notice on Today and the Bag reads (gameWalletAdvice), "Link
 *   another wallet", and "Disconnect this wallet". Caretakers and the small print are folded away.
 *
 * Linked wallets are public (one player on the leaderboard, with the account's name and picture),
 * and letters stay in the wallet that holds them; the part says both by its buttons, as Link X does.
 *
 * Move here (lib/onchain/move.ts): the CONNECTED wallet can send its letters and held words to
 * another wallet in the account. It is offered only where the advice would send them: from a wallet
 * that is not the game wallet (decisions.md #68; before, it was offered on the game wallet too,
 * where it carried things out of it). To empty the game wallet, make another wallet the game wallet.
 */
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccountModal, useConnectModal } from "@rainbow-me/rainbowkit";
import { useDisconnect } from "wagmi";
import { readCaretakers } from "@/lib/onchain/reads";
import { Button } from "../primitives";
import { CaretRight, Check, CircleNotch, LinkSimple as LinkIcon, Wallet } from "../ui/icons";
import { Radio, Tick } from "../controls";
import { useGame } from "../state";
import { useViewer } from "../useViewer";
import { PENDING_LINK_EVENT, readPendingLink, writePendingLink, type PendingLink, useProfile } from "../useProfile";
import { SITE_URL } from "@/lib/site";
import { gameWalletAdvice, movableCount, type WalletHoldings } from "@/lib/profile/gameWalletAdvice";
import { useWalletHoldings } from "../useWalletHoldings";
import { NETWORK } from "@/lib/onchain/network";
import { Note, Quiet, Row, Section, shortAddress as short } from "./parts";

const MAX_WALLETS = 5;

const LINK_ERRORS: Record<string, string> = {
  too_many: "This account already has 5 wallets.",
  linked_elsewhere: "This wallet is already in another account. Unlink it there first.",
  has_wallets: "This wallet has wallets of its own linked. Unlink those first, or link the other way around.",
  has_profile: "This wallet has its own X link or email. Remove them in its profile first, then link it.",
  same_wallet: "That’s the wallet that made the link. Switch to the other wallet to link it.",
  stale_code: "That link expired or was already used. Make a new one from your other wallet.",
  bad_signature: "The signature didn’t match this wallet. Try again.",
  claimed_today: "This account took today’s free letter or woke a word for free today, so its wallets stay together until tomorrow (UTC).",
  first_wallet: "The account’s first wallet can’t leave. Unlink the others instead.",
  farcaster_wallet: "This wallet joined through your Farcaster account. Remove its verification in Farcaster to take it out.",
  no_session: "Sign in with your wallet first.",
  rejected: "Not linked: you declined in your wallet.",
  not_configured: "Linking wallets isn’t switched on yet.",
};
const errorText = (code: string) => LINK_ERRORS[code] ?? "Something went wrong. Try again.";

const movable = movableCount;
const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
/**
 * What a wallet holds that can MOVE (loose letters and held words), naming only what is there.
 * Staked words never move: they stay with the wallet that staked them (Bugbot on #343: the advice
 * once told a player to move them, and Move then offered nothing).
 */
const loose = (h: WalletHoldings) =>
  [h.letters > 0 && plural(h.letters, "letter", "letters"), h.words > 0 && plural(h.words, "word", "words")].filter(Boolean).join(" and ");
/** Everything a wallet plays with, staked words too: what "switch to it to play" is about. */
const playable = (h: WalletHoldings) =>
  [h.letters > 0 && plural(h.letters, "letter", "letters"), h.words + h.staked > 0 && plural(h.words + h.staked, "word", "words")].filter(Boolean).join(" and ") ||
  "nothing to play";
/** The advice for things in other wallets: what to move, and what stays with its staker (the notice's own words). */
function gatherLine(elsewhere: { wallet: string; holdings: WalletHoldings }[], inHost: boolean): string {
  const movers = elsewhere.filter((e) => e.holdings.letters + e.holdings.words > 0);
  const stakers = elsewhere.filter((e) => e.holdings.staked > 0);
  const staked = stakers.reduce((n, e) => n + e.holdings.staked, 0);
  const them = staked === 1 ? "it" : "them";
  const move = movers.length
    ? `${movers.map((e) => `${loose(e.holdings)} in ${short(e.wallet)}`).join("; ")}. ${inHost ? "Open Lexigotchi on the web with" : "Switch to"} ${
        movers.length === 1 ? "that wallet" : "each wallet"
      } to move ${movers.length === 1 ? "them" : "what it holds"} to your game wallet.`
    : "";
  const stay = stakers.length
    ? `${stakers.map((e) => `${plural(e.holdings.staked, "staked word", "staked words")} in ${short(e.wallet)}`).join("; ")} ${staked === 1 ? "stays" : "stay"} with the wallet that staked ${them}. Wake ${them} from there, or, in that wallet’s profile, let this one care for ${them}.`
    : "";
  return [move, stay].filter(Boolean).join(" ");
}
/** What a wallet holds, naming only what is there ("212 letters · 21 words · 99,750,006 $WORD"), or "Empty". */
const holds = (h?: WalletHoldings) =>
  h
    ? [h.letters > 0 && plural(h.letters, "letter", "letters"), h.words + h.staked > 0 && plural(h.words + h.staked, "word", "words"), h.word > 0 && `${h.word.toLocaleString("en-US")} $WORD`]
        .filter(Boolean)
        .join(" · ") || "Empty"
    : null;

export function Wallets() {
  const { toast, state, moveToWallet, setCaretaker, busy } = useGame();
  const viewer = useViewer();
  const p = useProfile();
  const { openAccountModal } = useAccountModal();
  const { openConnectModal } = useConnectModal();
  const { disconnect } = useDisconnect();
  const address = p.address;
  const wallets = p.profile?.wallets?.length ? p.profile.wallets : address ? [address] : [];
  const account = p.profile?.account ?? address ?? null;
  // Wallets your Farcaster account verified join on their own (lib/profile/farcasterWallets.ts).
  const viaFarcaster = new Set(p.profile?.viaFarcaster ?? []);
  const [pending, setPending] = useState<PendingLink | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const inHost = viewer.environment === "farcaster";

  // The pending code lives in localStorage (it must survive a wallet switch); follow it.
  useEffect(() => {
    const sync = () => setPending(readPendingLink());
    sync();
    window.addEventListener(PENDING_LINK_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PENDING_LINK_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  // A code made by THIS wallet's account is the "waiting for the other wallet" state; once the
  // other wallet shows up in the account, the wait is over.
  const lower = (a?: string | null) => a?.toLowerCase() ?? null;
  const madeHere = Boolean(pending && (lower(pending.madeBy) === lower(address) || (pending.account && lower(pending.account) === lower(account))));

  // A code from a link names no account: ask the server which one it joins before offering to sign,
  // so the part shows it (anyone can send a link; the player should see where the wallet goes).
  const needsAccount = Boolean(pending && !pending.account && address);
  useEffect(() => {
    if (!needsAccount || !pending || !address) return;
    let cancelled = false;
    void (async () => {
      try {
        const r = await fetch("/api/profile/wallets/message", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code: pending.code, address }),
        });
        const d = (await r.json()) as { ok?: boolean; account?: string; error?: string };
        if (cancelled) return;
        if (d.ok && d.account) writePendingLink({ ...pending, account: d.account.toLowerCase() });
        else if (d.error === "stale_code" || r.status === 410) {
          writePendingLink(null);
          setNote(errorText("stale_code"));
        }
      } catch {
        /* offline: the button stays disabled until the account is known */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [needsAccount, pending, address]);

  // The offer sits below Accounts: on a phone, bring it into view when it appears.
  const offerRef = useRef<HTMLDivElement>(null);
  const showOffer = Boolean(address && pending && !madeHere);
  useEffect(() => {
    if (showOffer) offerRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [showOffer]);

  // ── what each wallet holds, and the advice ────────────────────────────────────────────────
  // Letters: one balanceOfBatch per wallet. Words: the bag already reads every bag wallet's words
  // and tags each with its holder (undefined = the connected wallet), so no second log scan.
  const hold = useWalletHoldings();
  const here = address?.toLowerCase() ?? "";
  const others = (wallets as string[]).filter((w) => w !== here);
  const gameWallet = p.profile?.gameWallet ?? null;
  // Stakers that named this wallet a caretaker: their staked words are cared for from here.
  const caretakerOf = new Set(state.words.filter((w) => w.care && w.holder).map((w) => w.holder!.toLowerCase()));
  const advice = gameWalletAdvice({ connected: address ?? null, gameWallet, wallets, holdings: hold.holdings, inHost, caretakerOf });
  // Caretakers (Staking.setCaretaker): which of the other wallets may wake, roll, and ascend the
  // words the CONNECTED wallet stakes. Read for this wallet as the staker; each wallet sets its own.
  const caretakersQ = useQuery({
    queryKey: ["caretakers", NETWORK.id, here, others.join(",")],
    queryFn: async () => {
      const flags = await readCaretakers(others.map((w) => ({ staker: here, wallet: w })));
      return Object.fromEntries(others.map((w, i) => [w, flags[i]])) as Record<string, boolean>;
    },
    enabled: state.chainBacked && !!address && others.length > 0,
    staleTime: 30_000,
  });
  const hereHoldings = hold.holdings[here];
  // Move is offered from a wallet that is not the game wallet (or while none is chosen).
  const canMove = state.chainBacked && others.length > 0 && movable(hereHoldings) > 0 && (!gameWallet || gameWallet !== here);
  const [moving, setMoving] = useState(false);
  const [moveTo, setMoveTo] = useState<string | null>(null);
  const [movedOnce, setMovedOnce] = useState(false);
  const [includeWord, setIncludeWord] = useState(false);
  const [changing, setChanging] = useState(false);
  // A notice elsewhere can open the profile with focus "move", which opens the Move panel once.
  const focusMove = state.sheet?.kind === "profile" && state.sheet.focus === "move";
  const focusedOnce = useRef(false);
  useEffect(() => {
    if (!focusMove || focusedOnce.current || !canMove) return;
    focusedOnce.current = true;
    setMoving(true);
  }, [focusMove, canMove]);

  if (!address) {
    // A link arrived before a wallet: say what to do; the offer appears once one connects.
    return pending && !pending.madeBy ? (
      <Section id="wallets" title="Wallets">
        <p className="mt-2 rounded-xl border-2 border-ink/15 bg-wash-gold px-3 py-2 text-sm">
          <span className="font-medium">Link a wallet:</span> connect the wallet you want to link, and this asks it to sign.
        </p>
      </Section>
    ) : null;
  }

  const startLink = async () => {
    setNote(null);
    const r = await p.makeLinkCode();
    if ("error" in r) return setNote(errorText(r.error));
    writePendingLink({ code: r.code, account: r.account, expiresAt: r.expiresAt, madeBy: address });
  };
  const join = async () => {
    if (!pending) return;
    setNote(null);
    const r = await p.joinWithCode(pending.code);
    if ("error" in r) {
      if (r.error === "stale_code") writePendingLink(null);
      return setNote(errorText(r.error));
    }
    writePendingLink(null);
    toast("Wallet linked: one bag, one profile", "good");
  };
  const unlink = async (w: string) => {
    setNote(null);
    const r = await p.unlinkWallet(w);
    if (r.error) return setNote(errorText(r.error));
    toast(`Unlinked ${short(w)}`, "info");
  };
  const makeGameWallet = async (w: string) => {
    setNote(null);
    const r = await p.setGameWallet(w);
    if (r.error) return setNote(errorText(r.error));
    setChanging(false);
    toast(`Game wallet: ${short(w)}`, "good");
  };
  // The destination: the player's pick, else the game wallet, else the only other wallet. Never a
  // wallet outside the account (the move re-checks the account fresh before it sends).
  const dest = moveTo && others.includes(moveTo) ? moveTo : gameWallet && others.includes(gameWallet) ? gameWallet : others.length === 1 ? others[0] : null;
  const startMove = () => {
    setNote(null);
    setMoving(true);
    hold.refetch(); // the panel's counts, fresh
  };
  const doMove = async () => {
    if (!dest) return;
    const r = await moveToWallet(dest, { includeWord: includeWord && (hereHoldings?.word ?? 0) > 0 });
    if (r !== "sent" && r !== "failed") return; // refused before anything reached the wallet
    // The chain read lags a fresh transfer: re-read a few times so the rows settle. A failed send
    // may still have moved part (the letters, say, before a word was declined), so it re-reads too.
    for (const ms of [4_000, 10_000, 20_000]) setTimeout(() => hold.refetch(), ms);
    if (r !== "sent") return;
    setMoving(false);
    setMovedOnce(true);
  };
  const linkUrl = pending ? `${SITE_URL}/play?link=${pending.code}` : "";
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(linkUrl);
      toast("Link copied", "good");
    } catch {
      setNote(linkUrl);
    }
  };

  // ── a code from another wallet, and this wallet isn't in that account yet ───────────────────
  if (pending && !madeHere) {
    return (
      <Section id="wallets" title="Wallets">
        <div ref={offerRef} className="mt-2 scroll-mt-4 rounded-xl border-2 border-ink/15 bg-wash-gold p-3">
          <div className="flex items-center gap-1.5 font-medium">
            <LinkIcon weight="bold" /> Link this wallet?
          </div>
          <p className="mt-1 text-sm text-ink/70">
            {pending.account ? (
              <>
                Sign to add this wallet (<span className="font-mono text-xs">{short(address)}</span>) to the account{" "}
                <span className="font-mono text-xs">{short(pending.account)}</span>: one bag, one profile, and one free daily letter. Only link a
                wallet you own. It’s free and sends no transaction.
              </>
            ) : (
              <>Checking the link…</>
            )}
          </p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="teal" disabled={p.busy || !pending.account} onClick={() => void join()}>
              {p.busy ? <CircleNotch className="animate-spin" /> : "Link this wallet"}
            </Button>
            <Button size="sm" variant="ghost" disabled={p.busy} onClick={() => writePendingLink(null)}>
              Not now
            </Button>
          </div>
          {note && <Note>{note}</Note>}
        </div>
        {/* A link opened with the wrong wallet connected: leave it without throwing the link away
            (the code is kept, and the offer comes back for the right wallet). Bugbot on #343. */}
        {viewer.environment === "web" && (
          <div className="mt-2 text-right">
            <Quiet onClick={() => disconnect()}>Disconnect this wallet</Quiet>
          </div>
        )}
      </Section>
    );
  }

  const choosing = (wallets.length > 1 && !gameWallet) || changing;
  // The game wallet first, then the others in the account's order.
  const ordered = gameWallet && wallets.includes(gameWallet) ? [gameWallet, ...wallets.filter((w) => w !== gameWallet)] : wallets;
  const where = (w: string) =>
    w === here ? "Connected now" : w === account && wallets.length > 1 ? "First wallet" : viaFarcaster.has(w) ? "Via Farcaster" : "Linked";
  const elsewhereLine =
    advice.kind === "gather"
      ? gatherLine(advice.elsewhere, advice.inHost)
      : advice.kind === "move_to_game"
        ? `This wallet holds ${loose(advice.holdings)}. Your game wallet is ${short(advice.to)}: move them there, or make this your game wallet.`
        : advice.kind === "switch_to_game"
          ? `Your game wallet (${short(advice.game)}) holds ${playable(advice.holdings)}. ${
              advice.inHost ? "Inside Farcaster you can only use this wallet: open Lexigotchi on the web with your game wallet to play with them." : "Switch to it to play."
            }`
          : null;

  return (
    <Section
      id="wallets"
      title="Wallets"
      sub={wallets.length > 1 ? `${wallets.length} wallets, one bag. You play with the connected one.` : "Your wallet is your account."}
    >
      {choosing && (
        <div className="mt-2 rounded-xl border-2 border-ink/15 bg-wash-gold p-3 text-sm text-ink/70">
          <div className="font-medium text-ink">Choose your game wallet</div>
          <p className="mt-1">
            Your letters, words, and $WORD are onchain, in whichever wallet holds them. You can only spell, roll, stake, and wake with the
            connected wallet’s own. So pick one wallet to keep everything in, and play with it.
          </p>
          {inHost && <p className="mt-1 text-xs">Inside Farcaster you can only use this Farcaster wallet ({short(here)}). If you play mostly here, choose it.</p>}
        </div>
      )}
      {!choosing && elsewhereLine && <p className="mt-2 rounded-xl border-2 border-ink/15 bg-wash-gold px-3 py-2 text-sm">{elsewhereLine}</p>}

      <div className="divide-y-2 divide-ink/10">
        {ordered.map((w) => {
          const isGame = w === gameWallet && wallets.length > 1;
          const h = hold.holdings[w];
          return (
            <Row
              key={w}
              icon={<Wallet weight="bold" size={14} />}
              iconBg={isGame ? "bg-wash-teal" : "bg-card"}
              name={<span className="font-mono text-sm font-normal">{short(w)}</span>}
              tag={isGame ? <span className="rounded-full border-2 border-ink bg-wash-teal px-1.5 text-xs font-medium">Game wallet</span> : null}
              detail={
                <>
                  {where(w)}
                  {holds(h) && <> · {holds(h)}</>}
                </>
              }
              action={
                <>
                  {isGame && !changing && <Quiet onClick={() => setChanging(true)}>Change</Quiet>}
                  {choosing && wallets.length > 1 && w !== gameWallet && (
                    <button type="button" onClick={() => void makeGameWallet(w)} disabled={p.busy} className="text-xs font-medium text-teal-ink underline">
                      Make game wallet
                    </button>
                  )}
                  {wallets.length > 1 && w !== account && !viaFarcaster.has(w) && (
                    <Quiet onClick={() => void unlink(w)} disabled={p.busy}>
                      Unlink
                    </Quiet>
                  )}
                </>
              }
            />
          );
        })}
      </div>
      {changing && (
        <div className="mt-1">
          <Quiet onClick={() => setChanging(false)}>Keep {gameWallet ? short(gameWallet) : "it"}</Quiet>
        </div>
      )}

      {canMove && !moving && (
        <div className="mt-2">
          <Button size="sm" variant="ghost" onClick={startMove}>
            {movedOnce ? "Move the rest" : gameWallet ? "Move these to your game wallet" : "Move this wallet’s letters"}
          </Button>
        </div>
      )}
      {moving && hereHoldings && (
        <div className="mt-2 rounded-xl border-2 border-ink/25 p-3 text-sm text-ink/70">
          <div className="font-medium text-ink">Move to another wallet</div>
          {others.length > 1 ? (
            <div role="radiogroup" aria-label="Destination wallet" className="mt-1.5 space-y-1.5">
              {others.map((w) => (
                <label key={w} className="flex cursor-pointer items-center gap-2.5">
                  <Radio name="move-to" checked={dest === w} onChange={() => setMoveTo(w)} />
                  <span className="break-all font-mono text-xs">{w}</span>
                </label>
              ))}
            </div>
          ) : (
            dest && <div className="mt-1 break-all font-mono text-xs text-ink">To {dest}</div>
          )}
          <p className="mt-2">
            {hereHoldings.letters + hereHoldings.words > 0 ? (
              <>
                Moves{" "}
                {[hereHoldings.letters > 0 && plural(hereHoldings.letters, "letter", "letters"), hereHoldings.words > 0 && plural(hereHoldings.words, "word", "words")]
                  .filter(Boolean)
                  .join(" and ")}
                .
              </>
            ) : (
              <>No letters or words to move.</>
            )}
            {hereHoldings.staked > 0 && (
              <> {plural(hereHoldings.staked, "staked word stays", "staked words stay")} here: unstake to move {hereHoldings.staked === 1 ? "it" : "them"}.</>
            )}
          </p>
          {hereHoldings.word > 0 && (
            <label className="mt-2 flex cursor-pointer items-start gap-2.5 text-sm">
              <Tick checked={includeWord} onChange={(e) => setIncludeWord(e.target.checked)} />
              <span>
                Also move my {hereHoldings.word.toLocaleString("en-US")} $WORD. It pays for spelling, rolling, and waking your words, so the wallet you
                play with needs it.
              </span>
            </label>
          )}
          <p className="mt-1.5 text-xs text-ink/70">
            {process.env.NEXT_PUBLIC_PAYMASTER_ENABLED === "1"
              ? `With Coinbase Wallet the move is free: the game pays the network fee. Other wallets need a little ETH on ${NETWORK.name}.`
              : `This wallet sends the move, so it needs a little ETH on ${NETWORK.name} for the network fee.`}{" "}
            Open swap offers from this wallet stop working. The game can’t undo a move.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="teal"
              disabled={!dest || busy !== null || (hereHoldings.letters + hereHoldings.words === 0 && !includeWord)}
              onClick={() => void doMove()}
            >
              {dest ? `Move to ${short(dest)}` : "Pick a wallet"}
            </Button>
            <Quiet onClick={() => setMoving(false)}>Cancel</Quiet>
          </div>
        </div>
      )}

      {madeHere && pending ? (
        <div className="mt-2 rounded-xl border-2 border-dashed border-ink/25 p-3 text-sm text-ink/70">
          <div className="font-medium text-ink">Now sign with the other wallet</div>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            {!inHost && <li>On this device: switch to it in your wallet app, or with Switch wallet below. This then asks it to sign.</li>}
            <li>On another device, or in Farcaster: open the link there with that wallet connected.</li>
          </ul>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!inHost && (
              // RainbowKit offers no account modal on a network it doesn't know: then disconnect, and
              // the game's connect panel takes the other wallet.
              <Button size="sm" variant="ghost" onClick={() => (openAccountModal ?? openConnectModal ?? (() => disconnect()))()}>
                Switch wallet
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => void copyLink()}>
              Copy link
            </Button>
            <Quiet onClick={() => writePendingLink(null)}>Cancel</Quiet>
          </div>
          <p className="mt-2 text-xs text-ink/70">The link works once, for 15 minutes.</p>
        </div>
      ) : null}
      {/* Disconnect is here in every state, as it was at the top of the old profile (Bugbot on #343). */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {!(madeHere && pending) && wallets.length < MAX_WALLETS && p.enabled ? (
            <Button size="sm" variant="ghost" disabled={p.busy} onClick={() => void startLink()}>
              {p.busy ? (
                <CircleNotch className="animate-spin" />
              ) : (
                <>
                  <LinkIcon weight="bold" /> Link another wallet
                </>
              )}
            </Button>
          ) : (
            <span />
          )}
          {/* Out of this wallet, on the web (in a Farcaster host the wallet is the host's). wagmi's own
              disconnect, not RainbowKit's account modal, which isn't offered on a network it doesn't know. */}
          {viewer.environment === "web" && <Quiet onClick={() => disconnect()}>Disconnect this wallet</Quiet>}
      </div>
      {note && <Note>{note}</Note>}

      <details className="group mt-3 text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-ink/70 [&::-webkit-details-marker]:hidden">
          <CaretRight weight="bold" className="transition-transform group-open:rotate-90" />
          {state.chainBacked && others.length > 0 ? "Caretakers, and how linked wallets work" : "How linked wallets work"}
        </summary>
        <div className="mt-2 space-y-2 pl-4 text-xs leading-snug text-ink/70">
          {state.chainBacked && others.length > 0 && (
            <div>
              <div className="text-sm font-medium text-ink">Care for staked words from any wallet</div>
              <p className="mt-1">
                Only this wallet can wake the words it stakes, unless you name your other wallets as caretakers. A caretaker can wake, roll, and
                ascend them, paying from its own wallet. Only this wallet can unstake them.
              </p>
              <div className="mt-2 space-y-1.5">
                {others.map((w) => {
                  const on = caretakersQ.data?.[w] ?? false;
                  return (
                    <div key={w} className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-ink">
                        {short(w)}
                        {on && <span className="ml-1.5 font-sans font-medium text-teal-ink">Caretaker</span>}
                      </span>
                      <button
                        type="button"
                        disabled={busy !== null || !caretakersQ.data}
                        onClick={() => void setCaretaker(w, !on)}
                        className={`shrink-0 text-xs font-medium underline ${on ? "text-ink/70" : "text-teal-ink"}`}
                      >
                        {on ? "Stop" : "Let it care for them"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <p>
            Linked wallets share one bag, one profile, and one set of free letters, and the links are public. Letters and words stay in the wallet
            that holds them: you play with the connected one, or move them into it.
          </p>
          {viaFarcaster.size > 0 && <p>Wallets your Farcaster account verified join on their own. To take one out, remove its verification in Farcaster.</p>}
          {wallets.length > 1 && (
            <p className="flex items-center gap-1">
              <Check weight="bold" className="text-teal-ink" /> Your bag shows all {wallets.length} wallets.
            </p>
          )}
        </div>
      </details>
    </Section>
  );
}
