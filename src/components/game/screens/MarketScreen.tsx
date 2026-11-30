"use client";
/**
 * The Market (the `swap` view; decisions.md #18, #30, and the Collector's Vitrine redesign):
 *
 * Clear Buy vs. Sell architecture (Locked 1A):
 * - Left: pure browse tabs (`Words`, `Letters`, `Activity`)
 * - Right: high-contrast `Your Stall` action button with our custom homespun `stall` GameIcon and
 *   live listing count badge, toggling cleanly into the Seller's Desk (`SellDesk`).
 *
 * Scoped discovery & Wishlist integration:
 * - Compact live "Just sold" ticker paired with Market Pulse stats (listed count, floor, recent sales).
 * - On Words: live Wishlist alert strip whenever a wishlisted word is currently for sale, plus
 *   compact "Best deals in your balance" picks.
 * - On Letters: compact "Finishes your words" picks leading with wishlisted words, above the
 *   signature 26-letter engraved Alphabet Shelf.
 */
import { useEffect, useMemo, useState } from "react";
import { shopEnabled } from "@/lib/shop/config";
import { WORDS } from "@/lib/dictionary";
import { isUpperId, letterLabel, letterMakeCost, oneLetterShort, pickDeals, type Deal } from "@/lib/market/deals";
import { Segmented } from "../primitives";
import { GameIcon } from "../GameIcon";
import { CaretLeft, Heart } from "../ui/icons";
import { TierMark } from "../TierMark";
import { fmtWord, sectionLetter, useGame } from "../state";
import { UsdNote } from "../UsdNote";
import { useDictionary, useOpenWord } from "../useDictionary";
import { useWishlist } from "../useWishlist";
import { useStoredChoice } from "../useStoredChoice";
import { useWorld } from "../useWorld";
import { useAppTheme } from "@/lib/theme";
import { LettersBoard } from "../market/LettersBoard";
import { SellDesk, type SellKind } from "../market/SellDesk";
import { SoldList, SoldThing } from "../market/SoldList";
import { WordsBoard, useCostPrices } from "../market/WordsBoard";
import { timeAgo } from "../market/bits";
import { useTierOf } from "../useRarity";

type Tab = "words" | "letters" | "sell" | "sold";
const TABS: readonly Tab[] = ["words", "letters", "sell", "sold"];

export function MarketScreen() {
  const tierOf = useTierOf();
  const { isNight } = useAppTheme();
  const g = useGame();
  const { state } = g;
  const world = useWorld().data;
  const prices = useCostPrices();
  const openWord = useOpenWord();
  const [tab, setTab] = useStoredChoice<Tab>("lexi:market:tab", TABS, "words");
  const [openLetter, setOpenLetter] = useState<number | null>(null);
  const [sellKind, setSellKind] = useState<SellKind>("words");
  const [wishOnly, setWishOnly] = useState(false);

  // Incoming deep links (`sellLetters`, `words`, `letters`, `letter:q`) win over the stored tab.
  const { section, navSeq } = state;
  useEffect(() => {
    if (section === "sellLetters") {
      setTab("sell");
      setSellKind("letters");
    } else if (section === "words" || section === "letters") {
      setTab(section);
    } else {
      const letter = sectionLetter(section, "letter");
      if (letter === null) return;
      setTab("letters");
      setOpenLetter(letter);
    }
  }, [section, navSeq, setTab]);

  const { ownersKnown, hasLetters, here, all, statusOf } = useDictionary();
  const wishes = useWishlist();
  const short = useMemo(() => {
    if (!ownersKnown || !hasLetters) return new Map<number, string[]>();
    return oneLetterShort(here, all, WORDS.filter((w) => statusOf(w) === "open"), tierOf, wishes.set);
  }, [ownersKnown, hasLetters, here, all, statusOf, tierOf, wishes.set]);

  const deals = pickDeals({
    book: g.market.letterBook,
    words: g.wordBoard,
    short,
    isMine: g.market.isMine,
    prices,
    balance: state.balance,
    yieldToday: world?.yieldToday,
    tierOf,
    wished: wishes.set,
  });

  const wordDeals = deals.filter((d): d is Extract<Deal, { kind: "word" }> => d.kind === "word");
  const letterDeals = deals.filter((d): d is Exclude<Deal, { kind: "word" }> => d.kind !== "word");
  const wishedForSale = useMemo(
    () => g.wordBoard.filter((l) => !g.market.isMine(l.maker) && wishes.set.has(l.word)),
    [g.wordBoard, g.market, wishes.set],
  );
  const myLiveCount = useMemo(
    () => g.wordBoard.filter((l) => g.market.isMine(l.maker)).length + g.market.myLetters.filter((l) => l.state === "live").length,
    [g.wordBoard, g.market],
  );
  const wordFloor = useMemo(() => {
    if (g.wordBoard.length === 0) return null;
    return Math.min(...g.wordBoard.map((l) => l.price));
  }, [g.wordBoard]);

  const showLetter = (letterId: number) => {
    setTab("letters");
    setOpenLetter(letterId % 26);
  };

  const inStall = tab === "sell";

  return (
    <div className="space-y-3.5">
      <div>
        <h1 className="font-display text-2xl font-extrabold md:hidden">Market</h1>
        <p className="text-sm text-ink/70">Buy and sell words and letters for $WORD. A sale happens the moment someone buys.</p>
        <UsdNote className="mt-0.5" />
      </div>

      {g.market.unavailable && (
        <p role="status" className="rounded-xl border-2 border-ink bg-candy/10 px-3 py-2 text-sm">
          The Market couldn’t be read just now. It tries again by itself in a few seconds.
        </p>
      )}

      {/* Live "Just sold" ticker + compact Market Pulse */}
      {(g.market.sales.length > 0 || g.wordBoard.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b-2 border-dashed border-ink/15 pb-2.5 text-xs text-ink/70">
          {g.market.sales.length > 0 ? (
            <div className="-mx-1 flex min-w-0 flex-1 items-center gap-3 overflow-x-auto overflow-y-hidden px-1" aria-label="Just sold">
              <button
                type="button"
                onClick={() => setTab("sold")}
                className="shrink-0 font-display text-xs font-extrabold text-ink underline decoration-2 underline-offset-2"
              >
                Just sold
              </button>
              {g.market.sales.slice(0, 8).map((s) => (
                <button
                  key={`${s.tx}:${s.kind}:${s.word ?? s.letterId}`}
                  type="button"
                  onClick={() => setTab("sold")}
                  title={timeAgo(s.at)}
                  className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-ink/70 hover:text-ink"
                >
                  {s.kind === "word" && s.word && <TierMark tier={tierOf(s.word)} size={12} />}
                  <SoldThing sale={s} size={22} />
                  {s.kind === "letter" && s.qty > 1 && <span>×{s.qty}</span>}
                  <span className="fig text-ink">{fmtWord(s.kind === "letter" ? s.unitPrice : s.price)}</span>
                </button>
              ))}
            </div>
          ) : (
            <span className="text-xs text-ink/70">Collector’s tabletop marketplace</span>
          )}
          <div className="flex shrink-0 items-center gap-3 text-xs">
            <span>
              Listed <strong className="fig text-ink">{g.wordBoard.length}</strong>
            </span>
            {wordFloor !== null && (
              <span>
                Floor <strong className="fig text-ink">{fmtWord(wordFloor)}</strong>
              </span>
            )}
            {g.market.sales.length > 0 && (
              <span>
                Sales <strong className="fig text-ink">{g.market.sales.length}</strong>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Primary Navigation (Locked 1A): Browse tabs on left + Your Stall action on right */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Segmented
          className="min-w-0 flex-1 sm:max-w-md"
          value={inStall ? ("__stall__" as Tab) : tab}
          onChange={(next) => {
            setTab(next);
          }}
          options={[
            { value: "words", label: g.wordBoard.length > 0 ? `Words · ${g.wordBoard.length}` : "Words" },
            { value: "letters", label: "Letters" },
            { value: "sold", label: "Activity" },
          ]}
        />
        <button
          type="button"
          aria-pressed={inStall}
          onClick={() => setTab(inStall ? "words" : "sell")}
          className="mk-stall-btn shrink-0"
        >
          {inStall ? (
            <>
              <CaretLeft size={15} weight="bold" />
              <span>Back to Market</span>
            </>
          ) : (
            <>
              <GameIcon name="stall" size={18} surface={isNight ? "dark" : "light"} />
              <span>Your Stall</span>
              {myLiveCount > 0 && (
                <span className="fig rounded-full bg-gold-ink px-1.5 py-0.5 text-xs leading-none text-paper">
                  {myLiveCount} live
                </span>
              )}
            </>
          )}
        </button>
      </div>

      {/* Live Wishlist Alert Strip on Words tab */}
      {tab === "words" && wishedForSale.length > 0 && (
        <section
          aria-label="Wishlist alerts"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-candy bg-candy/10 px-3.5 py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold text-candy-ink">
              <Heart size={15} weight="fill" />
              On your wishlist &amp; for sale now:
            </span>
            {wishedForSale.slice(0, 4).map((l) => (
              <button
                key={l.orderHash}
                type="button"
                onClick={() => openWord(l.word)}
                className="press inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-2.5 py-1 text-xs font-medium text-ink"
              >
                <span>{l.word}</span>
                <span className="fig text-teal-ink">{fmtWord(l.price)}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setWishOnly((v) => !v)}
            className="text-xs font-medium text-candy-ink underline"
          >
            {wishOnly ? "Show all words" : `Filter wishlisted (${wishedForSale.length})`}
          </button>
        </section>
      )}

      {/* Scoped compact Picks ribbon */}
      {tab === "words" && wordDeals.length > 0 && (
        <section
          aria-label="Best word deals for you"
          className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-gold-deep/60 bg-gold/10 px-3 py-2 text-xs"
        >
          <span className="font-display text-xs font-extrabold text-gold-ink">Best deals in your balance</span>
          {wordDeals.map((d) => {
            const pct = Math.round(d.under * 100);
            return (
              <button
                key={d.listing.orderHash}
                type="button"
                onClick={() => openWord(d.listing.word)}
                className="press inline-flex items-center gap-1.5 rounded-lg border border-ink/25 bg-card px-2.5 py-1 text-xs font-medium text-ink"
              >
                <span>{d.listing.word}</span>
                <span className="fig">{fmtWord(d.listing.price)}</span>
                <span className="font-extrabold text-teal-ink">−{pct}%</span>
              </button>
            );
          })}
        </section>
      )}

      {tab === "letters" && letterDeals.length > 0 && (
        <section
          aria-label="Letter picks for you"
          className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-gold-deep/60 bg-gold/10 px-3 py-2 text-xs"
        >
          <span className="font-display text-xs font-extrabold text-gold-ink">Picks for your bag</span>
          {letterDeals.map((d) => {
            const name = letterLabel(d.ask.letterId);
            const isWished = d.kind === "finish" && wishes.set.has(d.word);
            const make = letterMakeCost(d.ask.letterId, { pack: g.price("pack"), roll: g.price("roll") });
            return (
              <button
                key={d.ask.orderHash}
                type="button"
                onClick={() => showLetter(d.ask.letterId)}
                className="press inline-flex items-center gap-1.5 rounded-lg border border-ink/25 bg-card px-2.5 py-1 text-xs text-ink"
              >
                {isWished && <Heart size={13} weight="fill" className="text-candy-ink" />}
                <strong className="font-display">
                  {isUpperId(d.ask.letterId) ? `UPPER ${name}` : name}
                </strong>
                {d.kind === "finish" ? (
                  <span className="text-ink/70">
                    finishes <strong className="text-ink">{d.word}</strong>
                    {d.alsoFinishes > 0 ? ` +${d.alsoFinishes}` : ""}
                  </span>
                ) : (
                  <span className="font-medium text-teal-ink">
                    −{Math.round(d.under * 100)}% vs {fmtWord(make)}
                  </span>
                )}
                <span className="fig">{fmtWord(d.ask.unitPrice)}</span>
              </button>
            );
          })}
        </section>
      )}

      {tab === "words" && (
        <WordsBoard
          wishOnly={wishOnly}
          setWishOnly={setWishOnly}
          onOpenStall={() => {
            setSellKind("words");
            setTab("sell");
          }}
        />
      )}
      {tab === "letters" && (
        <LettersBoard
          open={openLetter}
          setOpen={setOpenLetter}
          short={short}
          here={here}
          all={all}
          wished={wishes.set}
          flagged={new Set(deals.flatMap((d) => (d.kind === "finish" ? [d.ask.letterId % 26] : [])))}
          onSell={(letterId) => {
            g.openSheet({ kind: "sellLetter", letterId });
          }}
        />
      )}
      {tab === "sell" && <SellDesk kind={sellKind} setKind={setSellKind} />}
      {tab === "sold" && <SoldList />}

      <p className="border-t-2 border-ink/15 pt-3 text-xs text-ink/70">
        The buyer pays the price in $WORD: 90% goes to the seller, and 10% to the Rewards Pool, which pays staked words. A word arrives with
        its letters, case, and ascension. “To make” is about what a thing costs to build at today’s prices, with the average number of tries.
        {shopEnabled() && " Card faces, cases, and costumes stay with the seller."}
      </p>
    </div>
  );
}
