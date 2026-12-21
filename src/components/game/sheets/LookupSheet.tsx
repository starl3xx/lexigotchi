"use client";
/**
 * A word opened from the Dictionary or the Market (decisions.md #31, #32): what the player needs to
 * spell it ("You only need a q."), or who has it, and, when it is for sale, its price and a Buy.
 * The game's letter characters stand at the top, still, with an empty slot for each letter the
 * player doesn't hold; then the ways to get what's missing, and the word's facts.
 *
 * - **A promise, so it follows lib/wordNeed's rules:** only the connected wallet's letters count,
 *   and nothing is promised until the owners are known (useDictionary).
 * - **A word the player can spell is claimed right here** (starl3xx, 2026-11-30: "If I click Spell
 *   [WORD] shouldn't it just initiate that tx for me? And show me what it costs?", and "it's more
 *   important for us to reduce player friction and steps"; decisions.md #31, amended). It used to
 *   hand the word to Spell's rack, one more tap for the same claim. The button names the fee; the
 *   claim is the store's own `g.claim` (the letter check, the proof, the fee, a set's first-day
 *   voucher, the send), in the case Spell's list claims in (UPPERCASE first, the case the stage
 *   above draws), so nothing about a claim lives twice. Short of the fee, it says what is needed
 *   and opens the way to get it, as Spell's list does. It closes the sheet, as Buy does: the word
 *   is the player's from then on, and celebrates when it lands.
 * - **"Mint a pack" is offered only while the letter can still be minted** (the chain game reads
 *   each letter's supply here; a sold-out letter points at the Market).
 * - **A word for sale is bought here** (one word view for both screens): the listing as it is now
 *   (case, ascension, hunger), its price against what it costs to make, and Buy, which closes the
 *   sheet, because the word is the player's from then on and opens as its card. No Buy without a
 *   connected wallet (the Dictionary is public), nor on the player's own listing.
 * - **Its links land on the thing they name:** "Find a q in the Market" opens the Letters shelf at
 *   q, and a word for sale opens the Market on Words (`nav` with a section, state.tsx).
 * - **A word of a revealed set can be got ready for** (decisions.md, "A set's moments in the
 *   game"): it can't be claimed until its set unlocks, so there is no Spell here, but the view
 *   counts the player's letters against it, offers the ways to get what's missing, and says which
 *   set it is in and when that unlocks. A held word of a set nobody has seen says only "not yet".
 * The player's own words never open here: they open their card (sheets/WordSheet).
 */
import { useMemo, type ReactNode } from "react";
import { DICTIONARY_SIZE } from "@/lib/dictionaryStats";
import { LETTER_ODDS, LETTER_SUPPLY_CAP } from "@/lib/economy";
import { rankBy, useWordLookup } from "../useWordLookup";
import { cardNumber, wordPoints } from "@/lib/cardFacts";
import { stageName } from "@/lib/ascension";
import { dailyEarnEstimate } from "@/lib/wordCost";
import { article, finishedBy, nameList, needNote, needParts, needTokens, ordinal, wordNeed } from "@/lib/wordNeed";
import { Button, Sheet, TierBadge } from "../primitives";
import { TileCharacter, TileWord, type Gild } from "../TileCharacter";
import { PlayerChip } from "../PlayerChip";
import { NeedText } from "../NeedText";
import { WordValue, useCostToMake } from "../WordValue";
import { versus, versusLabel } from "@/lib/market/deals";
import { timeAgo } from "../market/bits";
import { useWorld } from "../useWorld";
import { useDictionary } from "../useDictionary";
import { useLetterSupply } from "../useLetterSupply";
import { aheadLine, firstDayHeldNote, revealedSetOf } from "../sets";
import { heldLine } from "@/lib/sets/copy";
import { useMinuteClock, useSets } from "../useSets";
import { THEMES, canSpellAs, claimCase, fmtWord, forSaleLower, forSaleUpper, useGame, wordAndUsd, wordUnit } from "../state";
import { onSaleLine } from "@/lib/market/forSale";
import { aTierWord, claimAction, claimLadderLive } from "@/lib/claimFee";
import { useTierOf } from "../useRarity";
import { useWishlist, useWordOrder } from "../useWishlist";
import { WISH_LIMIT } from "@/lib/wishlist";
import { MomentIcon } from "../MomentIcon";
import { FarcasterArch, XLogo } from "../ui/icons";
import { usePostToX, useShare } from "../useShare";
import { askLetterPostText, askLetterXText, showcaseUrl } from "@/lib/showcase";
import { tileTierOf, useCollabLook } from "../collabLooksContext";

const LOWER = [false, false, false, false, false];
const ALL_UPPER = [true, true, true, true, true];
const STAGE = 54; // a letter character's width on the stage, px
const idx = (letter: string) => letter.toUpperCase().charCodeAt(0) - 65;

export function LookupSheet({ word, cases, onClose }: { word: string; cases?: boolean[]; onClose?: () => void }) {
  const tierOf = useTierOf();
  // wished first, then rarest (./useWishlist): "would also finish" names a wished word first
  const wordOrder = useWordOrder();
  const g = useGame();
  const { state } = g;
  const world = useWorld();
  const d = useDictionary();
  const tier = tierOf(word);
  // The letters drawn one by one below are the word's own: a collab word's wear its set's two colors.
  const tileTier = tileTierOf(tier, useCollabLook(word));
  const status = d.statusOf(word);
  const listing = d.listings.get(word);
  // a word on the board is its seller's, whatever the minute-old world read says (useDictionary)
  const holder = d.holderOf(word);
  const open = status === "open";
  // A held word of a REVEALED set (decisions.md, "A set's moments in the game"): it can't be
  // claimed yet, but its set is public, so the view counts the player's letters against it and they
  // can get ready. A held word of a set nobody has seen names no set, and stays a plain "not yet".
  const sets = useSets();
  const now = useMinuteClock();
  const ahead = status === "held" ? revealedSetOf(sets.sets, word) : null;
  // The word's own set, once it is unlocked: in its first day, whether the player already holds the
  // words that day allows them (null on a network with no first day, and once the day is over).
  const own = open ? sets.sets.find((s) => s.kind === "released" && s.words.some((w) => w.word === word.toUpperCase())) : undefined;
  const dayNote = own && own.kind === "released" ? firstDayHeldNote(own, own.words.map((w) => d.statusOf(w.word)), now, sets.gate) : null;

  const need = useMemo(() => wordNeed(word, d.here, d.all), [word, d.here, d.all]);
  const parts = useMemo(() => needParts(need, word), [need, word]);
  // A letter the word lacks only because the player has it on sale (decisions.md #115): say so,
  // and where to take it off sale. Named in the case that is on sale (UPPERCASE first).
  const saleLower = forSaleLower(state);
  const saleUpper = forSaleUpper(state);
  const onSale = [...new Set(need.missing)].flatMap((ch) => {
    const i = ch.toUpperCase().charCodeAt(0) - 65;
    return saleUpper[i] > 0 ? [i + 26] : saleLower[i] > 0 ? [i] : [];
  });
  const canSpell = open && d.hasLetters && need.missing.length === 0 && need.away.length === 0;
  // When opened from a case-filtered list or Spell's manual rack, preserve those exact letter cases
  // as long as the connected wallet still holds them; otherwise default to UPPERCASE-first.
  const spellCases = useMemo(
    () => (cases && cases.length === 5 && canSpellAs(word, cases, d.here.lower, d.here.upper) ? cases : claimCase(word, d.here.upper)),
    [word, cases, d.here.lower, d.here.upper],
  );
  // The wishlist (../useWishlist): the heart by the title, and what a tap says.
  const wishes = useWishlist();
  const postToX = usePostToX();
  const cast = useShare();
  const wishedHere = wishes.has(word);
  const toggleWish = () => {
    const r = wishes.toggle(word);
    if (r === "added") g.toast(`${word} is on your wishlist. It comes first when you can spell it.`, "good");
    else if (r === "removed") g.toast(`${word} is off your wishlist.`, "info");
    else if (r === "full") g.toast(`Your wishlist holds ${WISH_LIMIT} words. Take one off first.`, "info");
  };
  // The claim, here (see the top): its fee by the word's tier, and whether the player has it.
  const fee = g.claimFee(word);
  const afford = g.canAfford(fee);
  const counting = (open || ahead !== null) && d.hasLetters; // the player's letters are counted against this word
  const supply = useLetterSupply(counting && parts.length > 0);

  // unclaimed words the same letter would also finish, rarest first (one pass over the dictionary)
  const skip = (w: string) => w === word || d.statusOf(w) !== "open";
  const also = useMemo(() => {
    if (!counting || parts.length !== 1 || parts[0].count !== 1) return [];
    return finishedBy(parts[0].letter, d.words, d.here, skip, d.all).sort(wordOrder);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counting, parts, d.here, d.all, d.statusOf, d.words, word, wordOrder]);
  // for a word someone has: unclaimed words one of ITS letters would finish, the rarest letter first
  const consolation = useMemo(() => {
    if ((status !== "taken" && status !== "sale") || !d.hasLetters) return null;
    const lacking = [...new Set(need.missing)].sort((a, b) => LETTER_ODDS[a.toUpperCase()] - LETTER_ODDS[b.toUpperCase()]);
    for (const letter of lacking) {
      const words = finishedBy(letter, d.words, d.here, skip, d.all).sort(wordOrder);
      if (words.length) return { letter, words };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, d.hasLetters, need, d.here, d.all, d.statusOf, d.words, word, wordOrder]);

  const cost = useCostToMake({ word, upper: LOWER, prestigeLevel: 0 });
  // A word for sale is priced against what IT costs to make: its own case and ascension stage.
  const listed = { word, upper: listing?.upper ?? LOWER, prestigeLevel: listing?.prestigeLevel ?? 0 };
  const listedCost = useCostToMake(listed);
  const unfed = listing && listing.lastFedAt > 0 ? Math.floor((Date.now() / 1000 - listing.lastFedAt) / 86_400) : 0;
  // Buying needs a wallet that can pay (the Dictionary is public, and the stores ignore a Buy without one).
  const canBuy = status === "sale" && !!listing && state.status === "ready";
  const today = world.data?.live ? world.data.yieldToday : undefined;
  const earns = today ? dailyEarnEstimate({ word, upper: ALL_UPPER, prestigeLevel: 0 }, today, tierOf) : null;
  const drawn = !state.chainBacked ? "never" : world.data?.live && world.data.drawn ? (world.data.drawn[word] ?? "never") : null;
  const theme = state.bountyThemeKnown === false ? null : THEMES[state.bountyTheme];
  const number = d.numbers?.[word];
  // "the Nth rarest" (1 = the rarest word): the server's rank, asked once a word (decisions.md #111:
  // the browser has no word list). Not asked for a held word of a set nobody has seen.
  const rarest = rankBy(useWordLookup(status === "held" && !ahead ? null : word));

  // ── the first line, and the line under it ────────────────────────────────────────────────────
  const the = parts.length === 1 ? parts[0] : null;
  let lead: ReactNode;
  let sub: ReactNode = null;
  if (status === "unknown") {
    lead = d.checkFailed ? "Can’t check who owns it yet." : "Checking who owns it…";
    sub = d.checkFailed ? "Try again in a moment." : null;
  } else if (status === "sale") {
    lead = `${word} is for sale.`;
    // the price, beside what this word costs to make as it is (under is the news, as on the Market's rows)
    const v = listing ? versus(listing.price, listedCost?.total) : null;
    const beside = versusLabel(v);
    sub = listing ? (
      <>
        Its owner is asking {fmtWord(listing.price)} $WORD
        {beside && (
          <>
            , <span className={v !== null && v <= -0.03 ? "font-medium text-teal-ink" : undefined}>{beside} what it costs to make</span>
          </>
        )}
        .
      </>
    ) : null;
  } else if (ahead) {
    // In a revealed set: what the player needs for it (never "spell it": that waits for the unlock),
    // then the set and its countdown.
    lead = d.hasLetters ? <NeedText tokens={needTokens(need, word, "lead")} /> : heldLine(word);
    sub = aheadLine(word, ahead, now);
  } else if (status === "taken" || status === "mineAway") {
    lead = status === "mineAway" ? `${word} is yours, in a linked wallet.` : `${word} has an owner.`;
    sub = status === "mineAway" ? "Connect that wallet to open its card." : "There’s only one of each word.";
  } else if (!d.hasLetters) {
    lead = `Nobody owns ${word} yet.`;
    // (not in their set's first day once they hold their word of it: the note below says why,
    // and no line beside it may promise the word; Bugbot on #351)
    sub = dayNote ? null : "Five letters make a word, and this one could be yours alone.";
  } else {
    lead = <NeedText tokens={needTokens(need, word, "lead")} />;
    // what's held, what else the letter would finish, and any letter to move (lib/wordNeed needNote)
    // (no promise that it is theirs for the spelling while their set's first day is used up: below)
    sub = canSpell ? (dayNote ? `Nobody owns ${word}.` : `Nobody owns ${word}. Spell it and it’s yours alone.`) : needNote(need, word, also) || null;
  }
  // For a word someone has: what the player could spell instead. Its own line, after the price.
  let instead: string | null = null;
  if (consolation && (status === "taken" || status === "sale")) {
    const { letter, words } = consolation;
    instead =
      words.length === 1
        ? `${words[0]} is still unclaimed, and you’re one ${letter} away.`
        : `${nameList(words)} are still unclaimed, and each needs only ${article(letter)} ${letter}.`;
  }

  // For a word of a revealed set: what the player holds of it, and what else the letter would finish.
  if (ahead && d.hasLetters) instead = needNote(need, word, also) || null;
  // For a word of an unlocked set in its first day, when the player already holds their word of it:
  // said here, before they try (sets.ts firstDayHeldNote). Its own line; the Spell button stays.
  if (dayNote) instead = dayNote;

  // ── what to do about it ──────────────────────────────────────────────────────────────────────
  // A letter the chain says is minted out can't come from a pack. Unknown (practice, or the read
  // still loading) is not sold out: the button stays, and only the supply line waits.
  const soldOut = (letter: string) => supply.data?.available[idx(letter)] === 0;
  // No pack can be opened once fewer than five letters are left in all (as the Mint screen says).
  const packsOut = g.lettersLeft !== null && g.lettersLeft < 5;
  const allSoldOut = parts.length > 0 && (packsOut || parts.every((p) => soldOut(p.letter)));
  const capOf = (letter: string) => (state.chainBacked ? supply.data?.caps[idx(letter)] : LETTER_SUPPLY_CAP[letter.toUpperCase()]);
  // "Only 115 q’s will ever exist" is worth saying for a scarce letter, and silly for an o.
  const SCARCE = 1000;
  const cap = the ? capOf(the.letter) : undefined;
  const scarce = cap && cap <= SCARCE ? cap : null;
  // The letter for sale in the Market right now (decisions.md #30), in either case, since a claim
  // takes either; the player's own listings aside. How many, and the least one costs.
  const asks = the
    ? [idx(the.letter), idx(the.letter) + 26].flatMap((id) => g.market.letterBook[id]?.asks ?? []).filter((a) => a.available > 0 && !g.market.isMine(a.maker))
    : [];
  const forSale = asks.reduce((n, a) => n + a.available, 0);
  const least = asks.reduce((m, a) => Math.min(m, a.unitPrice), Infinity);
  const go = g.nav; // a nav closes the sheet

  // A word held back for a set nobody has seen (decisions.md #111, the owner's choice, 2026-12-02):
  // one line and nothing else. No card, no letters, no rarity, no heart, no claim. And while the
  // words the game offers aren't known, nothing is shown of a word nobody holds: it may be one.
  const unsure = status === "unknown" && !d.wordsKnown;
  if ((status === "held" && !ahead) || unsure) {
    return (
      <Sheet open onClose={onClose ?? g.closeSheet} title={word}>
        <p className="font-display text-xl font-extrabold leading-tight">
          {unsure ? (d.wordsFailed ? `Can’t check ${word} right now.` : `Checking ${word}…`) : heldLine(word)}
        </p>
      </Sheet>
    );
  }

  return (
    <Sheet
      open
      onClose={onClose ?? g.closeSheet}
      title={
        <span className="flex items-center gap-2">
          {word} <TierBadge tier={tier} />
          {/* The wishlist's heart (decisions.md #92): a word the player wants comes first wherever
              the game names one. Not on the player's own words: they hold them already. */}
          {/* Never on a held word, a revealed set's either (decisions.md #111): it can't be wished for until it unlocks. */}
          {wishes.on && status !== "mine" && status !== "mineAway" && status !== "held" && (
            <button
              type="button"
              aria-pressed={wishedHere}
              aria-label={wishedHere ? `Take ${word} off your wishlist` : `Add ${word} to your wishlist`}
              title={wishedHere ? "On your wishlist" : "Add to your wishlist"}
              onClick={toggleWish}
              className="press-icon grid size-8 shrink-0 place-items-center rounded-full text-ink"
            >
              {/* M1: on, the heart pops; off, a small squeeze. */}
              <MomentIcon key={word} name={wishedHere ? "wishOn" : "wish"} size={20} place="button" playOn={wishedHere ? "on" : "off"} />
            </button>
          )}
        </span>
      }
    >
      {/* the word, in the game's letter characters, still: a slot for each letter the player lacks */}
      <div className="char-stage mb-3 flex min-h-[96px] items-end justify-center rounded-2xl border-2 border-ink/15 bg-card px-2 pb-1 pt-3" role="img" aria-label={word}>
        {counting && !canSpell ? (
          [...word].map((ch, k) =>
            need.letters[k] === "missing" ? (
              <span key={k} className="lk-slot" style={{ width: STAGE * 0.7, height: STAGE * 0.7, marginBottom: STAGE * 0.2 }}>
                {ch.toLowerCase()}
              </span>
            ) : (
              <span key={k} className={need.letters[k] === "away" ? "lk-letter opacity-50" : "lk-letter"} style={{ margin: `0 ${-STAGE * 0.11}px` }}>
                <TileCharacter char={ch} upper={need.upper[k]} size={STAGE} detail="full" tier={tileTier} index={k} still />
              </span>
            ),
          )
        ) : (
          <TileWord
            word={word}
            upper={status === "sale" && listing ? listing.upper : canSpell ? spellCases : LOWER}
            gild={status === "sale" && listing ? (Math.min(5, Math.max(0, listing.prestigeLevel)) as Gild) : 0}
            size={STAGE}
            detail="full"
            tier={tier}
            still
          />
        )}
      </div>

      <p className="font-display text-xl font-extrabold leading-tight">{lead}</p>
      {sub && <p className="mt-1 text-sm leading-snug text-ink/70">{sub}</p>}
      {instead && <p className="mt-1 text-sm leading-snug text-ink/70">{instead}</p>}

      <div className="mt-3 space-y-3">
        {canSpell &&
          (afford ? (
            <Action hint={`The letters above go into ${word}.`}>
              <Button
                full
                variant="teal"
                onClick={() => {
                  // the word is the player's from here on, and celebrates when it lands: this view is done
                  onClose?.();
                  g.closeSheet();
                  g.claim(word, spellCases);
                }}
              >
                Claim {word} · {fmtWord(fee)} {wordUnit(state)}
              </Button>
            </Action>
          ) : (
            <Action hint={`Claiming ${word} costs ${wordAndUsd(state, fee)}.`}>
              <Button full variant="ghost" onClick={() => g.openSheet({ kind: "balance", need: { amount: fee, action: claimAction(tier) } })}>
                Need {fmtWord(fee)} {wordUnit(state)}
              </Button>
            </Action>
          ))}
        {counting && parts.length > 0 && !allSoldOut && (
          <Action hint={scarce ? `Only ${scarce.toLocaleString("en-US")} ${the!.letter}’s will ever exist.` : "Every pack holds five letters."}>
            <Button full variant="primary" onClick={() => go("mint")}>
              Mint a pack
            </Button>
          </Action>
        )}
        {counting && parts.length > 0 && (
          <Action
            hint={
              allSoldOut
                ? packsOut
                  ? "Packs are sold out, so the Market is the only place to find letters."
                  : the
                    ? `Every ${the.letter} has been minted, so the Market is the only place to find one.`
                    : "These letters have all been minted, so the Market is the only place to find them."
                : !the
                  ? "Letters are for sale there, from other players."
                  : forSale > 0
                    ? `${forSale.toLocaleString("en-US")} for sale now, from ${fmtWord(least)} $WORD.`
                    : "None for sale right now."
            }
          >
            {/* the shelf, at this letter's sellers when there is one letter to find */}
            <Button full variant={allSoldOut ? "primary" : "ghost"} onClick={() => go("swap", the ? `letter:${the.letter}` : "letters")}>
              {the ? `Find ${article(the.letter)} ${the.letter} in the Market` : "Find letters in the Market"}
            </Button>
          </Action>
        )}
        {counting && open && the && the.count === 1 && need.away.length === 0 && onSale.length === 0 && (
          <Action hint={`Ask players to list or swap ${article(the.letter)} ${the.letter} on the Market.`}>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() =>
                  void postToX({
                    text: askLetterXText(word, the.letter, tier),
                    url: showcaseUrl(word, "stock"),
                  })
                }
              >
                <XLogo /> Ask on X
              </Button>
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() =>
                  void cast({
                    text: askLetterPostText(word, the.letter, tier),
                    embed: showcaseUrl(word, "stock"),
                  })
                }
              >
                <FarcasterArch /> Cast
              </Button>
            </div>
          </Action>
        )}
        {counting && onSale.length > 0 && (
          <Action hint={onSaleLine(onSale, `spell ${word}`)}>
            <Button full variant="ghost" onClick={() => go("swap", "sellLetters")}>
              Your letters for sale
            </Button>
          </Action>
        )}
        {counting && need.away.length > 0 && (
          <Action hint="Only the wallet you’re connected with can spell.">
            <Button full variant={parts.length ? "ghost" : "teal"} onClick={() => g.openSheet({ kind: "profile", focus: "move" })}>
              Move {need.away.length === 1 ? "it" : "them"} here
            </Button>
          </Action>
        )}
        {(open || ahead !== null) && !d.hasLetters && (
          <Button full variant="primary" onClick={() => go("mint")}>
            Get letters
          </Button>
        )}
        {canBuy && listing && (
          <Action hint={`${word} arrives with its letters, their case, and its ascension.`}>
            <Button
              full
              variant="teal"
              onClick={() => {
                // the word is the player's from here on, and opens as its card: this view is done
                g.closeSheet();
                g.buyWord(listing.orderHash);
              }}
            >
              Buy for {fmtWord(listing.price)} $WORD
            </Button>
          </Action>
        )}
        {/* From the Dictionary, the way to the other words for sale. On the Market it would lead nowhere. */}
        {status === "sale" && state.view !== "swap" && (
          <Button full variant="ghost" onClick={() => go("swap", "words")}>
            See it in the Market
          </Button>
        )}
      </div>

      {status === "sale" && listing && <WordValue word={listed} cost={listedCost} compact />}

      <dl className="mt-4">
        {(status === "taken" || status === "sale" || status === "mineAway") && holder && (
          <Fact label="Owner">
            <PlayerChip address={holder.address} profile={holder.profile} size={18} />
          </Fact>
        )}
        {number ? <Fact label="Card" fact>{cardNumber(number)}</Fact> : null}
        {rarest ? (
          <Fact label="Rarity" fact>
            {tier} · the {ordinal(rarest)} rarest of {DICTIONARY_SIZE.toLocaleString("en-US")}
          </Fact>
        ) : null}
        <Fact label="Points" fact>{wordPoints(word)}</Fact>
        {open && <Fact label="Owner" fact>Nobody yet</Fact>}
        {ahead && <Fact label="Set">{ahead.name}</Fact>}
        {/* The claim fee for THIS word, by its tier (decisions.md #60). */}
        {(open || ahead !== null) && (
          <Fact label="To claim" fact>
            {fmtWord(g.claimFee(word))} {wordUnit(g.state)}{claimLadderLive() ? `, ${aTierWord(tier)}` : ""}
          </Fact>
        )}
        {open && drawn !== null && <Fact label="The daily word" fact>{drawn === "never" ? "Not drawn yet" : `Drawn already (draw ${drawn})`}</Fact>}
        {open && cost && <Fact label="Cost to make" fact>~{fmtWord(cost.total)} {wordUnit(g.state)}</Fact>}
        {open && earns ? <Fact label="Earns staked" fact>~{fmtWord(earns)} $WORD a day, once all UPPERCASE</Fact> : null}
        {open && theme && theme.test(word) && <Fact label="Fits this week’s bounty">{theme.name}</Fact>}
        {status === "taken" && <Fact label="In the Market" fact>Not for sale</Fact>}
        {status === "sale" && listing && (
          <Fact label="In the Market" fact>
            {wordAndUsd(g.state, listing.price)}{listing.listedAt ? `, listed ${timeAgo(Date.parse(listing.listedAt))}` : ""}
          </Fact>
        )}
        {status === "sale" && listing && listing.prestigeLevel > 0 && <Fact label="Ascension" fact>{stageName(listing.prestigeLevel)}</Fact>}
        {status === "sale" && listing && listing.prestigePity > 0 && (
          <Fact label="Failed ascensions" fact>{listing.prestigePity}, so better odds next time</Fact>
        )}
        {status === "sale" && listing && unfed > 0 && (
          <Fact label="Not woken for" fact>
            {unfed} day{unfed === 1 ? "" : "s"}
          </Fact>
        )}
        {status === "sale" && listing?.lastSale && (
          <Fact label="Last sold for" fact>
            {fmtWord(listing.lastSale.price)} {wordUnit(g.state)}, {timeAgo(listing.lastSale.at)}
          </Fact>
        )}
      </dl>
    </Sheet>
  );
}

/** A button and the line under it that says what it does. */
function Action({ hint, children }: { hint: string; children: ReactNode }) {
  return (
    <div>
      {children}
      <p className="mt-1.5 text-center text-xs text-ink/70">{hint}</p>
    </div>
  );
}

/**
 * One row of the word's ledger. `fact` sets its value in the card's serif: a figure, or a fact in
 * words. Never set it for a NAME (the owner, a set, the bounty's theme, which may name a letter):
 * the serif never letters a name, a word, or a letter of the game (decisions.md #66, part 3).
 */
function Fact({ label, fact = false, children }: { label: string; fact?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-ink/15 py-2 text-sm">
      <dt className="shrink-0 font-medium text-ink/70">{label}</dt>
      <dd className={`min-w-0 text-right ${fact ? "fact" : ""}`}>{children}</dd>
    </div>
  );
}
