"use client";
/**
 * The opened word's card, at the top of its sheet: the word in its scene, in focus (so it moves:
 * the scene, the bounce, the finish's moments), turned over with the button in its corner. Under it,
 * the Showcase's two jobs, folded in (starl3xx, 2026-11-25: "fold showcase into the bag"): pick the
 * word's scene, and share it. A word in a case (./CardCase, decisions.md #42, #90) shows in it, and
 * the Case button puts a word in a case (paying its one-time fee first, if it has none yet) or takes
 * it out.
 */
import { useCallback, useState } from "react";
import { NETWORK } from "@/lib/onchain/network";
import { CASE_FEE_LABEL, caseOffer, type CaseOffer } from "@/lib/shop/cases";
import { fmtUsdc, usdcLabel } from "@/lib/shop/rules";
import { toWholeWord } from "@/lib/onchain/reads";
import { fmtWord } from "@/lib/wordAmount";
import { useProfile } from "../game/useProfile";
import { useCaseFee, useWordCases, type WordCases } from "../game/useShop";
import { CardCase } from "./CardCase";
import { SceneFrame, toneOf } from "../scenes/SceneFrame";
import { useWordScene } from "../scenes/useWordScene";
import type { Gild } from "../game/TileCharacter";
import { careState } from "../game/LetterTile";
import { Button } from "../game/primitives";
import { CircleNotch, DownloadSimple, FarcasterArch, ShareNetwork, XLogo } from "../game/ui/icons";
import { CopyLink } from "../game/CopyLink";
import { GameIcon } from "../game/GameIcon";
import { MomentIcon } from "../game/MomentIcon";
import { useGame, wordUnit, type OwnedWord } from "../game/state";
import { usePostToX, useSaveImage, useShare } from "../game/useShare";
import { caseDayOf, showcaseCardPath, showcasePostText, showcaseUrl, showcaseWordText, showcaseXText } from "@/lib/showcase";
import { SceneCard } from "./SceneCard";
import { CardMore } from "./CardBack";
import { ShareVideo } from "./ShareVideo";
import { GroundChooser, useGround } from "./GroundChooser";
import { useCardNumber } from "./useCardNumber";
import { flipKey, useFlipOf } from "./useFlipOf";
import { useCollabLook } from "@/components/game/collabLooksContext";
import type { WakeAct } from "@/components/game/wake/useWakeAct";

export function WordSheetCard({ word, act, initialCase = false }: { word: OwnedWord; /** its part in a wake (game/wake) */ act: WakeAct; initialCase?: boolean }) {
  const g = useGame();
  const { scene } = useWordScene(word.word);
  const number = useCardNumber(word.word);
  const [sharing, setSharing] = useState(false);
  const [casing, setCasing] = useState(initialCase);
  const cases = useWordCases();
  const cased = cases.cased.has(word.word);
  // The Case button: for a word in a case, a player with a case, or one who can buy a case now.
  // Never on a guess (lib/shop/cases, caseOffer): while what they have isn't known, no button.
  // The word's fee is read for a player who holds a case, whether or not this word is in one: so
  // when it is taken out the fee is already known, and the panel offers to put it back at once
  // (read only for a word not in a case, the offer was "none" until the read landed, and the
  // panel closed under the player: Bugbot on #436).
  const fee = useCaseFee(word.word, cases.caseItemIds, (cases.bought ?? 0) > 0);
  const offer = caseOffer(word.word, cases, fee ?? null);
  const caseDoor = offer.kind !== "none";
  // Turned over, remembered with how the card is shown: the case and the bare card are two
  // components, and one that takes the other's place starts on its front, from its first render.
  const [back, setBack] = useFlipOf(flipKey(word.word, cased));
  // while the share loop is made, it holds the one WebGL context: the live back waits
  const [making, setMaking] = useState(false);
  const face = careState(word);
  // what the letters wear while the word is woken. (No tap to end it here: making the word a
  // button only for the act would take the letters out of the page and put them back.)
  const woke = { states: act.states, armsUp: act.armsUp, moments: act.moments, tone: act.tone ?? toneOf(face) };
  const gild = Math.max(0, Math.min(5, Math.round(word.prestigeLevel))) as Gild;
  return (
    // the card's width decides, by container query, whether the rows a phone-sized back leaves out
    // are listed under it (CardMore)
    <div className={`sc-more-host mb-3 space-y-2 ${cased ? "cc-host" : ""}`}>
      {cased ? (
        // in its case: the case is the card's turn, and it turns with a drag here
        <CardCase
          key={word.word}
          word={word}
          drag
          since={cases.cased.get(word.word)}
          onFlip={setBack}
          front={<SceneFrame scene={scene} word={word.word} upper={word.upper} state={face} {...woke} gild={gild} tier={word.tier} number={number} animated={!back} watch />}
        />
      ) : (
        <SceneCard
          word={word}
          framed
          flipped={back}
          live={!making}
          onFlip={setBack}
          front={<SceneFrame scene={scene} word={word.word} upper={word.upper} state={face} {...woke} gild={gild} tier={word.tier} number={number} animated={!back} watch />}
        />
      )}
      {back && <CardMore word={word} />}
      <div className={`sc-actions ${caseDoor ? "sc-actions-3" : ""}`}>
        <Button variant="ghost" onClick={() => g.openSheet({ kind: "scene", word: word.word, fromWord: true })}>
          <GameIcon name="cardFace" size={18} /> Face
        </Button>
        {caseDoor && (
          <Button
            variant={casing ? "ink" : "ghost"}
            className={!casing && cased ? "case-on" : ""}
            aria-expanded={casing}
            onClick={() => setCasing((c) => !c)}
          >
            {/* B8: plays when the word goes into its case (unknown until the cases are read). */}
            <MomentIcon
              key={word.word}
              name="cardCase"
              size={18}
              surface={casing ? "dark" : "light"}
              place="button"
              playOn={cases.bought === undefined ? undefined : cased}
            />{" "}
            Case
          </Button>
        )}
        <Button variant={sharing ? "ink" : "ghost"} aria-expanded={sharing} onClick={() => setSharing((s) => !s)}>
          <ShareNetwork /> Share
        </Button>
      </div>
      {casing && caseDoor && <CasePanel word={word} cases={cases} offer={offer} />}
      {/* Mounted only when asked for: saving the picture fetches it ahead on phones. */}
      {sharing && <ShareWord word={word} caseSince={cases.cased.get(word.word) ?? null} onMaking={setMaking} />}
    </div>
  );
}

/**
 * Share the word in its scene: X first, the link alone beside it, Farcaster second (lib/showcase),
 * or keep the picture. Share wears Phosphor's share-network with open circles, and Cast the
 * Farcaster arch (starl3xx, 2026-11-30). The
 * link's card draws the word in this scene; a saved picture carries the game's name in a corner.
 * What the player keeps (the saved picture and the video) lies on the background they pick
 * (./GroundChooser; decisions.md #84); a link's picture lies on the dark one. A word the game shows
 * in its case is pictured in its case (decisions.md #110): every address names the day it went in
 * (`k`), so the link, the saved picture, and the video change when that does. The server draws the
 * case only where it says the word shows one.
 */
function ShareWord({ word, caseSince, onMaking }: { word: OwnedWord; /** when the word went in the case the game shows it in (ms), or null */ caseSince: number | null; onMaking: (making: boolean) => void }) {
  const share = useShare();
  const postToX = usePostToX();
  const { scene } = useWordScene(word.word);
  const text = showcaseWordText(word.word, word.upper);
  const look = useCollabLook(word.word);
  const [ground, setGround] = useGround();
  const caseDay = caseSince ? caseDayOf(caseSince) : null;
  const link = showcaseUrl(text, scene, word.prestigeLevel, caseDay);
  // the choice holds still while a video is made (the video would be let go)
  const [making, setMakingHere] = useState(false);
  const videoMaking = useCallback(
    (m: boolean) => {
      setMakingHere(m);
      onMaking(m);
    },
    [onMaking],
  );
  const { save: saveImage, saving: savingImage } = useSaveImage(
    showcaseCardPath(text, "x", scene, true, word.prestigeLevel, look?.mark, ground, caseDay),
    `lexigotchi-${word.word.toLowerCase()}-${scene}${ground === "dark" ? "-dark" : ""}.png`,
  );
  return (
    <div className="space-y-2 rounded-2xl border-2 border-ink bg-card p-2.5">
      {/* the link alone beside it, for a player who just wants the address (../game/CopyLink) */}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" className="min-w-0 flex-1" onClick={() => postToX({ text: showcaseXText(text), url: link })}>
          <XLogo weight="bold" /> Post {word.word} on X
        </Button>
        <CopyLink url={link} />
      </div>
      {/* X's composer shows no card for a link it hasn't read yet, and each new word or scene is a
          new link: the card comes once X has read it (tested 2026-11-24, even with a fast image). */}
      <p className="text-center text-xs text-ink/70">X adds the picture once it reads the link.</p>
      <GroundChooser word={word} scene={scene} ground={ground} caseSince={caseSince} disabled={making || savingImage} onPick={setGround} />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" onClick={() => share({ text: showcasePostText(text), embed: link })}>
          <FarcasterArch /> Cast
        </Button>
        <Button variant="ghost" disabled={savingImage} aria-busy={savingImage || undefined} onClick={() => void saveImage()}>
          {savingImage ? <CircleNotch weight="bold" className="animate-spin" /> : <DownloadSimple weight="bold" />}
          {savingImage ? "Saving image…" : "Save image"}
        </Button>
      </div>
      {/* the card turning over, as a video to post or keep (made only when asked: ./ShareVideo) */}
      <ShareVideo word={word} text={text} scene={scene} ground={ground} link={link} caseDay={caseDay} onMaking={videoMaking} />
    </div>
  );
}

/**
 * Put this word in a case, or take it out (decisions.md #42, #90). A case is bought once in the Shop,
 * and each word it goes on costs a one-time fee in $WORD (ItemFees); after that the word goes in and
 * out for free. The server checks the case and the fee (`/api/cases`): this only says what
 * `caseOffer` allows. Saving needs the wallet's profile session; without one the wallet asks to sign
 * in first.
 */
function CasePanel({ word, cases, offer }: { word: OwnedWord; cases: WordCases; offer: CaseOffer }) {
  const g = useGame();
  const profile = useProfile();
  const [busy, setBusy] = useState(false);
  const W = word.word;
  const unit = wordUnit(g.state);
  const paying = g.busy?.label === CASE_FEE_LABEL;

  /** Save the word's case. Just after a payment the server's own read of it can lag: it asks again. */
  const save = async (token: string, on: boolean, justPaid = false) => {
    let r = await cases.set(W, on, token);
    for (let i = 0; justPaid && r === "not_paid" && i < 3; i++) {
      await new Promise((ok) => setTimeout(ok, 2_000));
      r = await cases.set(W, on, token);
    }
    if (r === "ok") g.toast(on ? `${W} is in its case.` : `${W} is out of its case.`, "good");
    else if (r === "no_case") g.toast("You don’t have a case right now.", "bad");
    else if (r === "not_paid") g.toast(justPaid ? "Your payment landed. Try again in a moment to put it in." : `${W}’s case isn’t paid for yet.`, "bad");
    else if (r === "no_session") {
      profile.signOut();
      g.toast("That sign-in ran out. Try again.", "bad");
    } else g.toast("Couldn’t save that. Try again.", "bad");
  };
  const act = async (on: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const token = await profile.ensureToken();
      if (!token) return; // they closed the sign-in
      await save(token, on);
    } finally {
      setBusy(false);
    }
  };
  // The sign-in comes FIRST: nobody pays and is then asked to sign in, or turned away by it.
  // While the payment is in flight the action gate says so (`paying`, from g.busy), never this
  // panel's own flag: a wallet that never answers leaves the payment pending for good, and Hide on
  // the status pill releases the gate, so the button must come back then (as the Shop's Buy does:
  // Bugbot on #436).
  const payThenPut = async (itemId: number) => {
    if (busy || paying) return;
    setBusy(true);
    let token: string | null = null;
    try {
      token = await profile.ensureToken();
    } finally {
      setBusy(false);
    }
    if (!token) return; // they closed the sign-in, and nothing was paid
    // The payment says for itself how it ended. What it can't say is that it never got going: its
    // first read threw (offline, or the RPC didn't answer). That would be a tap with nothing after it.
    const ok = await g.payCaseFee(W, itemId).catch(() => {
      g.toast("Couldn’t reach the chain. Check your connection and try again.", "bad");
      return false;
    });
    if (!ok) return;
    setBusy(true);
    try {
      await save(token, true, true);
    } finally {
      setBusy(false);
    }
  };
  const spinner = (busy || paying) && <CircleNotch className="animate-spin" />;
  const signInFirst = !profile.signedIn && <p className="text-center text-xs text-ink/70">Your wallet asks you to sign in first.</p>;

  return (
    <div className="space-y-2 rounded-2xl border-2 border-ink bg-card p-2.5 text-sm">
      {offer.kind === "cased" && (
        <>
          <p className="text-center text-ink/70">{W} is in its case. Drag the case to turn it.</p>
          <Button full variant="ghost" disabled={busy} onClick={() => void act(false)}>
            {spinner} Take {W} out
          </Button>
          {signInFirst}
        </>
      )}
      {offer.kind === "put" && (
        <>
          <p className="text-center text-ink/70">{W}’s case is paid for. It goes in and out for free.</p>
          <Button full variant="teal" disabled={busy} onClick={() => void act(true)}>
            {spinner} Put {W} in its case
          </Button>
          {signInFirst}
        </>
      )}
      {offer.kind === "pay" && (
        <>
          <p className="text-center text-ink/70">
            Your case goes on any of your words. Putting {W} in it costs ${fmtUsdc(offer.priceUsdc)} in {unit}, once. After that it goes in and out for free.
          </p>
          <Button full variant="teal" disabled={busy || paying} onClick={() => void payThenPut(offer.itemId)}>
            {spinner} Put {W} in its case: {fmtWord(toWholeWord(offer.quote))} {unit}
          </Button>
          {signInFirst}
        </>
      )}
      {offer.kind === "buy" && cases.onSale && (
        <>
          <p className="text-center text-ink/70">A clear case for your words’ cards, with a sticker of its own. Buy it once, then put any of your words in it.</p>
          <Button full variant="primary" onClick={() => g.nav("shop", "accessories")}>
            Get a case in the Shop: {usdcLabel(cases.onSale.priceUsdc, NETWORK.isTestnet)}
          </Button>
        </>
      )}
    </div>
  );
}
