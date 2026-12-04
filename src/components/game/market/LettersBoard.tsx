"use client";
/**
 * Letters for sale (decisions.md #30 + Collector's Vitrine wishlist & case filter upgrade):
 * the signature 26-letter engraved shelf with hanging price tags, plus an All / lowercase /
 * UPPERCASE filter pill and Wishlist ♥ markers on letters that finish a wished word.
 */
import { useEffect, useRef, useState } from "react";
import { ALPHABET } from "@/lib/economy";
import { isUpperId, letterLabel, letterMakeCost, letterStalls } from "@/lib/market/deals";
import type { LetterAsk, LetterBook } from "@/lib/market/types";
import { finishTokens, wordNeed, type LetterBag } from "@/lib/wordNeed";
import { Button, Pill, Segmented } from "../primitives";
import { GameIcon } from "../GameIcon";
import { LetterTile } from "../LetterTile";
import { MiniTiles } from "../MiniTiles";
import { NeedText } from "../NeedText";
import { PlayerChip } from "../PlayerChip";
import { isSignedOut } from "../signedOut";
import { fmtWord, mineLower, mineUpper, useGame, wordUnit } from "../state";
import { UsdFig } from "../UsdNote";
import { useOpenWord } from "../useDictionary";
import { Qty, Versus, timeAgo, useAmount } from "./bits";
import { useTierOf } from "../useRarity";

export type ShelfCase = "all" | "lower" | "upper";

export function LettersBoard({
  open,
  setOpen,
  shelfCase: controlledCase,
  setShelfCase: setControlledCase,
  short,
  here,
  all,
  wished,
  flagged,
  onSell,
}: {
  /** The letter whose counter is open (0-25), or null. */
  open: number | null;
  setOpen: (index: number | null) => void;
  /** Optional controlled case filter (so deal deep-links can reveal a hidden case). */
  shelfCase?: ShelfCase;
  setShelfCase?: (next: ShelfCase) => void;
  /** Words the bag is one letter short of, by the letter that finishes them. */
  short: ReadonlyMap<number, string[]>;
  /** The player's letters (the connected wallet's, and every wallet's), to draw a word with its gap. */
  here: LetterBag;
  all: LetterBag;
  /** The player's wishlist: letters that finish a wished word show a ♥ badge on the shelf. */
  wished?: ReadonlySet<string>;
  /** The letters among the player's picks (0-25): the only ones the shelf flags, or every tag would carry one. */
  flagged: ReadonlySet<number>;
  /** Open the Appraisal Sheet to sell this letter id. */
  onSell: (letterId: number) => void;
}) {
  const g = useGame();
  const [localCase, setLocalCase] = useState<ShelfCase>("all");
  const shelfCase = controlledCase ?? localCase;
  const setShelfCase = setControlledCase ?? setLocalCase;
  const rawStalls = letterStalls(g.market.letterBook);
  const stalls = rawStalls.map((s) => {
    const lower = shelfCase === "upper" ? undefined : s.lower;
    const upper = shelfCase === "lower" ? undefined : s.upper;
    const asks = [...(lower?.asks ?? []), ...(upper?.asks ?? [])];
    return {
      ...s,
      lower,
      upper,
      lowest: asks.length ? Math.min(...asks.map((a) => a.unitPrice)) : undefined,
      available: asks.reduce((n, a) => n + a.available, 0),
    };
  });
  const forSale = stalls.filter((s) => s.lowest !== undefined).length;
  const anyBothCases = shelfCase === "all" && stalls.some((s) => !!s.lower && !!s.upper);
  const counter = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open !== null) counter.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink/70">
          {g.market.loading ? (
            "Reading the shelf…"
          ) : forSale === 0 ? (
            shelfCase === "all" ? (
              "No letters are for sale right now. Yours could be the first on the shelf."
            ) : (
              `No ${shelfCase === "upper" ? "UPPERCASE" : "lowercase"} letters are for sale right now.`
            )
          ) : (
            <>
              Each tag is the lowest price for that letter, and how many are for sale. Tap a letter to see who’s selling it.
              {anyBothCases && (
                <>
                  {" "}
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <span className="inline-block h-2.5 w-2.5 rounded-full border-[1.5px] border-ink bg-lhaw" aria-hidden />
                    <span>UPPERCASE also for sale.</span>
                  </span>
                </>
              )}
            </>
          )}
        </p>
        <Segmented
          className="w-full shrink-0 sm:w-auto"
          value={shelfCase}
          onChange={setShelfCase}
          options={[
            { value: "all", label: "All" },
            { value: "lower", label: "lowercase" },
            { value: "upper", label: "UPPERCASE" },
          ]}
        />
      </div>

      <div className="grid grid-cols-7 gap-y-4 md:grid-cols-[repeat(13,minmax(0,1fr))]" role="group" aria-label="Letters for sale">
        {stalls.map((s) => {
          const ch = ALPHABET[s.index];
          const finishes = short.get(s.index);
          const firstWord = finishes?.[0];
          const finishesWish = Boolean(firstWord && wished?.has(firstWord));
          const showBadge = s.lowest !== undefined && (finishesWish || (flagged.has(s.index) && !!firstWord));
          const upperOnly = shelfCase === "upper" || (!s.lower && !!s.upper);
          const hasBothCases = shelfCase === "all" && !!s.lower && !!s.upper;
          const slotName = upperOnly
            ? `UPPERCASE ${ch}`
            : hasBothCases
              ? `${ch.toLowerCase()} (lowercase and UPPERCASE ${ch})`
              : ch.toLowerCase();
          return (
            <button
              key={ch}
              type="button"
              className="mk-slot"
              aria-pressed={open === s.index}
              aria-label={
                s.lowest !== undefined
                  ? `${slotName}: ${s.available} for sale, from ${fmtWord(s.lowest)} ${wordUnit(g.state)}${firstWord ? `. Finishes ${firstWord}` : ""}`
                  : `${slotName}: none for sale`
              }
              onClick={() => setOpen(open === s.index ? null : s.index)}
            >
              <span className="relative">
                <LetterTile char={upperOnly ? ch : ch.toLowerCase()} upper={upperOnly} size={38} dim={s.lowest === undefined} />
                {hasBothCases && (
                  <span
                    aria-hidden
                    title={`UPPERCASE ${ch} also for sale`}
                    className="absolute -left-1 -top-1 block h-3 w-3 rounded-full border-2 border-ink bg-lhaw"
                  />
                )}
                {showBadge && (
                  <span
                    aria-hidden
                    className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full border-2 border-ink bg-candy text-[9px] font-medium leading-none text-paper"
                  >
                    {finishesWish ? "♥" : "!"}
                  </span>
                )}
              </span>
              <span className="mk-rule" />
              {s.lowest !== undefined ? (
                <span className="mk-tag">
                  <span className="fig block text-[11px]">{fmtWord(s.lowest)}</span>
                  <span className="block text-[10px] opacity-70">×{s.available}</span>
                </span>
              ) : (
                <span className="mt-[9px] block h-[38px]" />
              )}
            </button>
          );
        })}
        {/* 26 letters in rows of 7 leave two places: the rule runs on, so the last row is a whole shelf. */}
        {[0, 1].map((k) => (
          <span key={k} className="mk-slot md:hidden" aria-hidden>
            <span className="invisible">
              <LetterTile char="a" size={38} />
            </span>
            <span className="mk-rule" />
          </span>
        ))}
      </div>

      <div ref={counter} className="scroll-mb-24">
        {open !== null && (
          <Counter
            index={open}
            shelfCase={shelfCase}
            lower={rawStalls[open].lower}
            upper={rawStalls[open].upper}
            finishes={short.get(open)}
            wished={wished}
            here={here}
            all={all}
            onShowAll={() => setShelfCase("all")}
            onSell={onSell}
            onClose={() => setOpen(null)}
          />
        )}
      </div>
    </div>
  );
}

/** One letter's listings: respects the active shelf filter, cheapest first. */
function Counter({
  index,
  shelfCase,
  lower,
  upper,
  finishes,
  wished,
  here,
  all,
  onShowAll,
  onSell,
  onClose,
}: {
  index: number;
  shelfCase: ShelfCase;
  lower?: LetterBook;
  upper?: LetterBook;
  finishes?: string[];
  wished?: ReadonlySet<string>;
  here: LetterBag;
  all: LetterBag;
  onShowAll: () => void;
  onSell: (letterId: number) => void;
  onClose: () => void;
}) {
  const tierOf = useTierOf();
  const g = useGame();
  const ch = ALPHABET[index];
  const heldLower = mineLower(g.state)[index] ?? 0;
  const heldUpper = mineUpper(g.state)[index] ?? 0;
  const shownLower = shelfCase === "upper" ? undefined : lower;
  const shownUpper = shelfCase === "lower" ? undefined : upper;
  const none = !shownLower && !shownUpper;
  const hiddenOther = none && (shelfCase === "upper" ? !!lower : shelfCase === "lower" ? !!upper : false);
  const headerUpper = shelfCase === "upper" || (shelfCase === "all" && !lower && !!upper);
  const headerLabel =
    shelfCase === "upper"
      ? `UPPERCASE ${ch}`
      : shelfCase === "lower"
        ? `lowercase ${ch.toLowerCase()}`
        : headerUpper
          ? `UPPERCASE ${ch}`
          : ch.toLowerCase();
  const openWord = useOpenWord();
  const first = finishes?.[0];
  const isWished = Boolean(first && wished?.has(first));
  const need = first ? wordNeed(first, here, all) : null;
  return (
    <div className="mt-4 rounded-2xl border-[3px] border-ink bg-card px-3 py-3 [box-shadow:4px_4px_0_var(--shadow-ink)]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <LetterTile char={headerUpper ? ch : ch.toLowerCase()} upper={headerUpper} size={52} />
          <div className="min-w-0">
            <h3 className="font-display text-lg font-extrabold leading-tight">
              {none ? `No ${headerLabel} for sale` : `Who’s selling ${headerLabel}`}
            </h3>
            {first && need && finishes && (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="font-medium text-candy-ink">
                  {isWished && (
                    <>
                      <GameIcon name="wishOn" size={13} className="mr-0.5 inline align-[-2px]" />
                      Wishlisted ·{" "}
                    </>
                  )}
                  <NeedText tokens={finishTokens(ch.toLowerCase(), heldLower + heldUpper > 0, first)} />
                </span>
                <button type="button" className="word-press" aria-label={`Open ${first}`} onClick={() => openWord(first)}>
                  <MiniTiles word={first} upper={need.upper} letters={need.letters} tier={tierOf(first)} />
                </button>
                {finishes.length > 1 && (
                  <button type="button" className="font-medium text-teal-ink underline" onClick={() => g.nav("dictionary", `needs:${ch.toLowerCase()}`)}>
                    and {(finishes.length - 1).toLocaleString("en-US")} more word{finishes.length === 2 ? "" : "s"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <button type="button" onClick={onClose} className="shrink-0 text-xs font-medium text-ink/70 underline">
          Close
        </button>
      </div>

      {hiddenOther && (
        <p className="mt-3 text-xs text-ink/70">
          {shelfCase === "upper" ? `Lowercase ${ch.toLowerCase()} is` : `UPPERCASE ${ch} is`} on the shelf.{" "}
          <button type="button" className="font-medium text-teal-ink underline" onClick={onShowAll}>
            Show all cases
          </button>
        </p>
      )}

      <Asks letterId={index} book={shownLower} />
      <Asks letterId={index + 26} book={shownUpper} />

      {(heldLower > 0 || heldUpper > 0) && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t-2 border-dashed border-ink/20 pt-2 text-xs text-ink/70">
          <span>
            You hold {heldLower > 0 && `${heldLower} × ${ch.toLowerCase()}`}
            {heldLower > 0 && heldUpper > 0 && " and "}
            {heldUpper > 0 && `${heldUpper} × ${ch}`}.
          </span>
          {heldLower > 0 && (
            <button type="button" className="font-medium text-teal-ink underline" onClick={() => onSell(index)}>
              Sell {heldUpper > 0 ? ch.toLowerCase() : "some"}
            </button>
          )}
          {heldUpper > 0 && (
            <button type="button" className="font-medium text-teal-ink underline" onClick={() => onSell(index + 26)}>
              Sell {heldLower > 0 ? `UPPERCASE ${ch}` : "some"}
            </button>
          )}
        </p>
      )}
    </div>
  );
}

function Asks({ letterId, book }: { letterId: number; book?: LetterBook }) {
  const g = useGame();
  const amount = useAmount();
  const [extra, setExtra] = useState<{ asks: LetterAsk[]; more: boolean; next: number } | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => setExtra(null), [book]);
  if (!book) return null;
  const make =
    g.state.chainBacked && !g.state.pricesKnown
      ? null
      : letterMakeCost(letterId, { pack: g.price("pack"), roll: g.price("roll") });
  const stat = g.market.letterStats[letterId];
  const seen = new Set(book.asks.map((a) => a.orderHash));
  const asks = [...book.asks, ...(extra?.asks ?? []).filter((a) => !seen.has(a.orderHash))];
  const more = extra ? extra.more : book.more;
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b-2 border-ink pb-1">
        <h4 className="font-display text-sm font-extrabold">{isUpperId(letterId) ? `UPPERCASE ${letterLabel(letterId)}` : `lowercase ${letterLabel(letterId)}`}</h4>
        {(make !== null || stat) && (
          <span className="text-xs text-ink/70">
            {make !== null ? `About ${fmtWord(make)} to make` : ""}
            {make !== null && stat ? ". " : ""}
            {stat ? `Last sold for ${fmtWord(stat.last)}, ${timeAgo(stat.lastAt)}` : ""}
            .
          </span>
        )}
      </div>
      <ul className="divide-y-2 divide-dashed divide-ink/15">
        {asks.map((a, i) => (
          <AskRow key={a.orderHash} ask={a} make={make} best={i === 0 && asks.length > 1} amount={amount} />
        ))}
      </ul>
      {more && (
        <button
          type="button"
          disabled={loading}
          className="mt-1 text-xs font-medium text-teal-ink underline disabled:text-ink/40"
          onClick={async () => {
            setLoading(true);
            const page = await g.market.moreAsks(letterId, extra?.next ?? book.asks.length);
            setExtra((prev) => ({ asks: [...(prev?.asks ?? []), ...page.asks], more: page.more, next: page.next }));
            setLoading(false);
          }}
        >
          {loading ? "Reading…" : "Show more sellers"}
        </button>
      )}
    </div>
  );
}

function AskRow({ ask, make, best, amount }: { ask: LetterAsk; make: number | null; best: boolean; amount: (n: number) => string }) {
  const g = useGame();
  const signedOut = isSignedOut(g.state);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const mine = g.market.isMine(ask.maker);
  const take = Math.min(count, ask.available);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="fig text-base">{fmtWord(ask.unitPrice)}</span>
          <span className="text-xs text-ink/70">{wordUnit(g.state)} each</span>
          <UsdFig word={ask.unitPrice} inline />
          {best && <Pill tone="teal">Lowest</Pill>}
          {mine && <Pill tone="neutral">Yours</Pill>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink/70">
          <span>{ask.available} for sale</span>
          <Versus price={ask.unitPrice} reference={make} />
        </div>
        {!mine && (
          <span className="mt-1 block text-xs text-ink/70">
            <PlayerChip address={ask.maker} profile={g.market.faces[ask.maker]} size={18} />
          </span>
        )}
      </div>
      {mine ? (
        g.market.isHere(ask.maker) ? (
          <span className="flex shrink-0 items-center gap-3 text-xs font-medium">
            <button type="button" onClick={() => g.openSheet({ kind: "sellLetter", letterId: ask.letterId })} className="text-teal-ink underline">
              Reprice
            </button>
            <button type="button" onClick={() => g.market.cancelLetterListing(ask.orderHash)} className="text-ink/70 underline">
              Take off sale
            </button>
          </span>
        ) : (
          <span className="shrink-0 text-right text-xs leading-tight text-ink/70">From another of your wallets.</span>
        )
      ) : signedOut ? (
        <Button size="sm" variant="primary" onClick={() => g.nav("home")}>
          Connect to buy
        </Button>
      ) : (
        <div className="flex shrink-0 items-center gap-2">
          {ask.available > 1 && <Qty value={take} max={ask.available} onChange={setCount} label="How many" />}
          <Button
            size="sm"
            variant="teal"
            disabled={busy}
            title={amount(ask.unitPrice * take)}
            onClick={async () => {
              setBusy(true);
              await g.market.buyLetters(ask, take);
              setBusy(false);
              setCount(1);
            }}
          >
            Buy {take > 1 ? `${take} for ${fmtWord(ask.unitPrice * take)}` : `for ${fmtWord(ask.unitPrice)}`}
          </Button>
        </div>
      )}
    </li>
  );
}
