"use client";
/**
 * Shared Collector's Appraisal & Listing Sheet: one modal experience everywhere a player can list
 * or reprice a word or loose letters (Market's Your Stall, Words Board Reprice, Letters Shelf,
 * Collection's WordSheet, Today, and Dictionary).
 *
 * Features:
 * - Live card preview (Stock / Collab Stock via SceneFrame) or LetterTile preview
 * - Visual Price Thermometer against cost to make
 * - 1-tap price reference chips (cost to make, floor, recent avg, last sold)
 * - Shorthand K / M / B price input (e.g. 350K, 2.5M) with live exact-number echo
 * - Two-tier underpricing safety net: amber note below make cost, and a blocking dropped-zero
 *   confirmation guard (>= 50% below make cost or floor) with 1-tap ×10 repair when applicable
 * - Live 90% seller payout / 10% Rewards Pool receipt in $WORD and ≈$USD
 */
import { useState } from "react";
import { shopEnabled } from "@/lib/shop/config";
import { DEFAULT_PARAMS } from "@/lib/params";
import { MIN_WORD_PRICE } from "@/lib/onchain/wordSale";
import { MIN_LETTER_PRICE } from "@/lib/onchain/letterSale";
import { roundPrice } from "@/lib/wordCost";
import {
  isUpperId,
  letterLabel,
  letterMakeCost,
  letterPriceIdeas,
  lowestOtherAsk,
  severeUnderprice,
  tierLowest,
  wordPriceIdeas,
  type SevereUnderprice,
} from "@/lib/market/deals";
import { SceneFrame } from "../../scenes/SceneFrame";
import { Button, Sheet, TierBadge } from "../primitives";
import { Tick } from "../controls";
import { LetterTile, PrestigeStars } from "../LetterTile";
import type { Gild } from "../TileCharacter";
import { Warning } from "../ui/icons";
import { fmtWord, mineLower, mineUpper, useGame, wordUnit } from "../state";
import { UsdFig } from "../UsdNote";
import { useCostToMake } from "../WordValue";
import { useTierOf } from "../useRarity";
import { PriceHint, PriceIdeas, PriceInput, Qty, isPriceShorthand, priceOf, priceText, useAmount } from "../market/bits";

const WORD_FEE = DEFAULT_PARAMS.market.wordSaleFee;
const LETTER_FEE = DEFAULT_PARAMS.market.letterSaleFee;

function PriceThermometer({ price, makeCost, severe }: { price: number; makeCost: number | null; severe: boolean }) {
  if (!makeCost || !(makeCost > 0)) return null;
  const pct = price > 0 ? Math.round((price / makeCost - 1) * 100) : 0;
  // Symmetric scale around 1.0× makeCost = 50% (0.5× -> 0%, 1.0× -> 50%, 1.5× -> 100%)
  const pos = Math.max(4, Math.min(96, (price / makeCost - 0.5) * 100));
  const readout =
    price <= 0
      ? { text: "Enter a price", cls: "text-ink/70" }
      : severe
        ? { text: `${Math.abs(pct)}% under make cost: verify price`, cls: "text-candy-ink" }
        : pct <= -3
          ? { text: `${Math.abs(pct)}% under make cost`, cls: "text-teal-ink" }
          : pct < 3
            ? { text: "Right at make cost", cls: "text-teal-ink" }
            : { text: `+${pct}% above make cost`, cls: pct > 35 ? "text-candy-ink" : "text-gold-ink" };

  return (
    <div className="my-3 rounded-xl border-2 border-ink/20 bg-paper-dark/50 px-3 py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-ink">Price vs. cost to make</span>
        <span className={`font-medium ${readout.cls}`}>{readout.text}</span>
      </div>
      <div className="mk-thermo-track my-2">
        {price > 0 && <div className="mk-thermo-pin" style={{ left: `${pos}%` }} />}
      </div>
      <div className="flex justify-between text-xs text-ink/70">
        <span>Bargain</span>
        <span>Make: {fmtWord(makeCost)}</span>
        <span>Premium</span>
      </div>
    </div>
  );
}

function DroppedZeroGuard({
  guard,
  subject,
  price,
  confirmed,
  onConfirm,
  onUseTen,
}: {
  guard: SevereUnderprice;
  subject: string;
  price: number;
  confirmed: boolean;
  onConfirm: (v: boolean) => void;
  onUseTen: (n: number) => void;
}) {
  const unit = wordUnit(useGame().state);
  return (
    <div role="alert" className="mt-3 rounded-xl border-2 border-candy bg-candy/10 px-3 py-2.5 text-xs text-ink">
      <div className="flex items-center gap-1.5 font-display text-sm font-extrabold text-candy-ink">
        <Warning size={16} weight="bold" className="shrink-0" />
        <span>Double-check that price: did you drop a zero?</span>
      </div>
      <p className="mt-1 leading-snug text-ink">
        <strong className="fig">{fmtWord(price)}</strong> {unit} (<UsdFig word={price} inline />) is{" "}
        <strong>{guard.pctBelow}% below</strong> the {fmtWord(guard.refPrice)} {guard.refLabel}. A buyer can snap it up the moment you sign.
      </p>
      {guard.suggestedTen && (
        <button
          type="button"
          onClick={() => onUseTen(guard.suggestedTen!)}
          className="press mt-2 inline-flex items-center gap-1.5 rounded-lg border-2 border-candy bg-card px-2.5 py-1 text-xs font-medium text-candy-ink"
        >
          Did you mean {guard.suggestedTen.toLocaleString("en-US")} ({fmtWord(guard.suggestedTen)})? · Use ×10
        </button>
      )}
      <label className="mt-2.5 flex cursor-pointer items-start gap-2 border-t border-dashed border-candy/40 pt-2 font-medium text-ink">
        <Tick
          checked={confirmed}
          onChange={(e) => onConfirm(e.target.checked)}
          className="mt-0.5 shrink-0"
        />
        <span>
          Yes, I intentionally want to list {subject} at {price.toLocaleString("en-US")} {unit}
        </span>
      </label>
    </div>
  );
}

function PayoutReceipt({
  unitPrice,
  qty = 1,
  feeRate,
}: {
  unitPrice: number;
  qty?: number;
  feeRate: number;
}) {
  const unit = wordUnit(useGame().state);
  const total = unitPrice * qty;
  const feeEach = Math.ceil(unitPrice * feeRate);
  const feeTotal = feeEach * qty;
  const netTotal = Math.max(0, total - feeTotal);
  return (
    <div className="mt-3 rounded-xl border-2 border-dashed border-ink/20 bg-paper-dark/40 px-3 py-2 text-xs">
      <div className="flex justify-between gap-3 py-0.5">
        <span className="text-ink/70">{qty > 1 ? `Buyer pays (${qty} × ${fmtWord(unitPrice)})` : "Buyer pays"}</span>
        <span className="fig text-ink">
          {fmtWord(total)} {unit} <UsdFig word={total} inline />
        </span>
      </div>
      <div className="flex justify-between gap-3 py-0.5">
        <span className="text-ink/70">Rewards Pool ({Math.round(feeRate * 100)}%)</span>
        <span className="fact text-ink/70">
          −{fmtWord(feeTotal)} {unit}
        </span>
      </div>
      <div className="mt-1 flex justify-between gap-3 border-t border-dashed border-ink/20 pt-1.5 font-medium">
        <span className="text-ink">You receive ({Math.round((1 - feeRate) * 100)}%)</span>
        <span className="fig text-teal-ink">
          {fmtWord(netTotal)} {unit} <UsdFig word={netTotal} inline />
        </span>
      </div>
    </div>
  );
}

/** Collector's Appraisal & Listing modal for a single word. */
export function SellWordSheet({ word: wordKey, fromWord = false }: { word: string; fromWord?: boolean }) {
  const tierOf = useTierOf();
  const g = useGame();
  const amount = useAmount();
  const word = g.state.words.find((w) => w.word === wordKey);
  const listing = g.wordBoard.find((l) => l.word === wordKey && g.market.isHere(l.maker));
  const cost = useCostToMake(word ?? { word: wordKey, upper: [false, false, false, false, false], prestigeLevel: 0 });
  const [text, setText] = useState(() => (listing ? priceText(listing.price) : ""));
  const [busy, setBusy] = useState(false);
  const [unstakeSent, setUnstakeSent] = useState(false);
  const [confirmedLow, setConfirmedLow] = useState(false);

  const dismiss = () => {
    if (fromWord && word) g.openSheet({ kind: "word", word: word.word });
    else g.closeSheet();
  };

  if (!word || !word.mine) {
    return (
      <Sheet open onClose={g.closeSheet} title="Sell word">
        <p className="py-6 text-center text-sm text-ink/70">This word isn’t in the connected wallet.</p>
      </Sheet>
    );
  }

  const price = priceOf(text);
  const shorthand = isPriceShorthand(text);
  const floor = tierLowest(g.wordBoard, word.tier, g.market.isMine, word.word, tierOf);
  const lastSale = listing?.lastSale?.price ?? g.market.sales.find((s) => s.kind === "word" && s.word === word.word)?.price;
  const ideas = wordPriceIdeas({
    makeCost: cost?.total ?? null,
    lastSale,
    tier: word.tier,
    tierStat: g.market.tierStats[word.tier],
    tierLowest: floor,
    minPrice: MIN_WORD_PRICE,
  });
  const guard = severeUnderprice(price, [
    { price: cost?.total, label: "cost to make" },
    { price: floor, label: `${word.tier} floor` },
  ]);
  const blocked = busy || price < MIN_WORD_PRICE || (guard !== null && !confirmedLow);
  const gild = Math.max(0, Math.min(5, Math.round(word.prestigeLevel))) as Gild;

  return (
    <Sheet
      open
      onClose={dismiss}
      title={
        <span className="flex items-center gap-1.5">
          {listing ? `Reprice ${word.word}` : `List ${word.word}`} <PrestigeStars level={word.prestigeLevel} />
        </span>
      }
    >
      {/* Buyer-facing card preview (Stock / Collab Stock — custom scenes stay with seller) */}
      <div className="mx-auto mb-3 max-w-[280px]">
        <div className="card-corner overflow-hidden border-2 border-ink">
          <SceneFrame scene="stock" word={word.word} upper={word.upper} gild={gild} tier={word.tier} animated={false} small />
        </div>
        <div className="mt-1.5 flex items-center justify-center gap-2">
          <TierBadge tier={word.tier} />
          {listing && (
            <span className="text-xs text-ink/70">
              Currently <strong className="fig text-ink">{fmtWord(listing.price)}</strong>
            </span>
          )}
        </div>
      </div>

      {word.staked ? (
        <div className="rounded-xl border-2 border-ink/20 bg-paper-dark/40 px-3.5 py-3 text-center">
          <p className="text-sm font-medium text-ink">{word.word} is staked and earning.</p>
          <p className="mt-1 text-xs text-ink/70">Only a word in your wallet can be listed for sale. Unstake it first, then set your price here.</p>
          <div className="mt-3 flex justify-center gap-2">
            <Button
              variant="teal"
              disabled={unstakeSent}
              onClick={async () => {
                if (unstakeSent) return;
                setUnstakeSent(true);
                try {
                  await g.toggleStake(word.word);
                } finally {
                  setUnstakeSent(false);
                }
              }}
            >
              {unstakeSent ? "Unstaking…" : "Unstake to list"}
            </Button>
            <Button variant="ghost" onClick={dismiss}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (blocked) return;
            setBusy(true);
            const ok = await g.listWord(word.word, price);
            setBusy(false);
            if (ok) dismiss();
          }}
        >
          <PriceThermometer price={price} makeCost={cost?.total ?? null} severe={guard !== null} />

          {ideas.length > 0 && (
            <div className="mb-3">
              <div className="mb-1.5 text-xs font-medium text-ink/70">1-tap price references</div>
              <PriceIdeas
                ideas={ideas}
                current={price}
                onPick={(n) => {
                  setConfirmedLow(false);
                  setText(priceText(n));
                }}
              />
            </div>
          )}

          <div className="flex items-baseline justify-between gap-2">
            <label className="text-xs font-medium text-ink/70" htmlFor={`sell-${word.word}`}>
              {listing ? "New price ($WORD · e.g. 2.5M)" : "Listing price ($WORD · e.g. 2.5M)"}
            </label>
            {shorthand && price > 0 && (
              <span className="fig text-xs text-teal-ink">
                = {price.toLocaleString("en-US")} {wordUnit(g.state)}
              </span>
            )}
          </div>
          <div className="mt-1 flex gap-2">
            <PriceInput
              id={`sell-${word.word}`}
              value={text}
              onChange={(v) => {
                setConfirmedLow(false);
                setText(v);
              }}
              placeholder={cost ? fmtWord(roundPrice(cost.total)) : "2.5M"}
            />
            <Button size="sm" variant="teal" type="submit" disabled={blocked}>
              {busy ? "Signing…" : listing ? "Update price" : "List word"}
            </Button>
          </div>
          <PriceHint text={text} />
          {price > 0 && price < MIN_WORD_PRICE && (
            <p role="alert" className="mt-1 text-xs font-medium text-candy-ink">
              Minimum word price is {fmtWord(MIN_WORD_PRICE)} {wordUnit(g.state)}.
            </p>
          )}

          {guard && (
            <DroppedZeroGuard
              guard={guard}
              subject={word.word}
              price={price}
              confirmed={confirmedLow}
              onConfirm={setConfirmedLow}
              onUseTen={(n) => {
                setConfirmedLow(false);
                setText(priceText(n));
              }}
            />
          )}

          {price > 0 && <PayoutReceipt unitPrice={price} feeRate={WORD_FEE} />}

          {!guard && cost && price >= MIN_WORD_PRICE && price < roundPrice(cost.total) && (
            <p className="mt-2 text-xs font-medium text-gold-ink">
              Heads up: {amount(price)} is below what {word.word} costs to make (about {fmtWord(cost.total)}). Totally your call.
            </p>
          )}

          <p className="mt-2.5 text-xs text-ink/70">
            Listing is a free signature. While it’s for sale, {word.word} earns nothing and has no jackpot entry.
            {listing && " Your old listing is replaced in the same step."}
            {shopEnabled() && " Card faces, cases, and costumes stay with you."}
          </p>

          <div className="mt-3 flex items-center justify-between gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={dismiss}>
              Cancel
            </Button>
            {listing && (
              <button
                type="button"
                onClick={async () => {
                  await g.cancelWordListing(listing.orderHash);
                  dismiss();
                }}
                className="text-xs font-medium text-candy-ink underline"
              >
                Take off sale
              </button>
            )}
          </div>
        </form>
      )}
    </Sheet>
  );
}

/** Collector's Appraisal & Listing modal for loose letters (lowercase or UPPERCASE). */
export function SellLetterSheet({ letterId }: { letterId: number }) {
  const g = useGame();
  const name = letterLabel(letterId);
  const upper = isUpperId(letterId);
  const held = (upper ? mineUpper(g.state) : mineLower(g.state))[letterId % 26] ?? 0;
  const current = g.market.myLetters.find((l) => l.letterId === letterId && g.market.isHere(l.maker));
  const [qty, setQty] = useState(Math.max(1, Math.min(held || 1, current?.unsold ?? 1)));
  const [text, setText] = useState(() => (current ? priceText(current.unitPrice) : ""));
  const [busy, setBusy] = useState(false);
  const [confirmedLow, setConfirmedLow] = useState(false);

  if (held === 0 && !current) {
    return (
      <Sheet open onClose={g.closeSheet} title={`Sell ${name}`}>
        <p className="py-6 text-center text-sm text-ink/70">You don’t hold any loose {name} in this wallet.</p>
      </Sheet>
    );
  }

  const count = Math.min(qty, Math.max(1, held));
  const price = priceOf(text);
  const shorthand = isPriceShorthand(text);
  const make = letterMakeCost(letterId, { pack: g.price("pack"), roll: g.price("roll") });
  const lowest = lowestOtherAsk(g.market.letterBook, letterId, g.market.isMine);
  const ideas = letterPriceIdeas({ makeCost: make, lowestAsk: lowest, stat: g.market.letterStats[letterId], minPrice: MIN_LETTER_PRICE });
  const guard = severeUnderprice(price, [
    { price: make, label: "cost to make" },
    { price: lowest, label: `lowest ${name} for sale` },
  ]);
  const blocked = busy || held < 1 || count < 1 || price < MIN_LETTER_PRICE || (guard !== null && !confirmedLow);

  return (
    <Sheet open onClose={g.closeSheet} title={current ? `Reprice ${name}` : `List ${name} for sale`}>
      <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border-2 border-ink/20 bg-paper-dark/40 px-3 py-2.5">
        <div className="flex items-center gap-3">
          <LetterTile char={name} upper={upper} size={46} count={held} />
          <div className="text-xs text-ink/70">
            <div className="font-display text-sm font-extrabold text-ink">
              {upper ? `UPPERCASE ${name}` : `lowercase ${name}`}
            </div>
            <div>You hold {held} in this wallet</div>
            {lowest !== undefined && (
              <div>
                Lowest other ask: <strong className="fig text-ink">{fmtWord(lowest)}</strong>
              </div>
            )}
          </div>
        </div>
        {held > 1 && (
          <div className="flex flex-col items-end gap-1">
            <Qty value={count} max={held} onChange={setQty} label={`How many ${name}`} />
            {held > 2 && count < held && (
              <button type="button" onClick={() => setQty(held)} className="text-xs font-medium text-teal-ink underline">
                All {held}
              </button>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (blocked) return;
          setBusy(true);
          const ok = await g.market.listLetters(letterId, count, price);
          setBusy(false);
          if (ok) g.closeSheet();
        }}
      >
        <PriceThermometer price={price} makeCost={make} severe={guard !== null} />

        {ideas.length > 0 && (
          <div className="mb-3">
            <div className="mb-1.5 text-xs font-medium text-ink/70">1-tap price references</div>
            <PriceIdeas
              ideas={ideas}
              current={price}
              onPick={(n) => {
                setConfirmedLow(false);
                setText(priceText(n));
              }}
            />
          </div>
        )}

        <div className="flex items-baseline justify-between gap-2">
          <label className="text-xs font-medium text-ink/70" htmlFor={`sell-letter-${letterId}`}>
            {current ? "New price each ($WORD · e.g. 350K)" : "Price each ($WORD · e.g. 350K)"}
          </label>
          {shorthand && price > 0 && (
            <span className="fig text-xs text-teal-ink">
              = {price.toLocaleString("en-US")} {wordUnit(g.state)}
            </span>
          )}
        </div>
        <div className="mt-1 flex gap-2">
          <PriceInput
            id={`sell-letter-${letterId}`}
            value={text}
            onChange={(v) => {
              setConfirmedLow(false);
              setText(v);
            }}
            placeholder={fmtWord(Math.max(MIN_LETTER_PRICE, roundPrice(make)))}
          />
          <Button size="sm" variant="teal" type="submit" disabled={blocked}>
            {busy ? "Signing…" : current ? "Update" : `List ${count} × ${name}`}
          </Button>
        </div>
        <PriceHint text={text} />
        {price > 0 && price < MIN_LETTER_PRICE && (
          <p role="alert" className="mt-1 text-xs font-medium text-candy-ink">
            Minimum letter price is {fmtWord(MIN_LETTER_PRICE)} {wordUnit(g.state)}.
          </p>
        )}

        {guard && (
          <DroppedZeroGuard
            guard={guard}
            subject={`${count} × ${name}`}
            price={price}
            confirmed={confirmedLow}
            onConfirm={setConfirmedLow}
            onUseTen={(n) => {
              setConfirmedLow(false);
              setText(priceText(n));
            }}
          />
        )}

        {price > 0 && <PayoutReceipt unitPrice={price} qty={count} feeRate={LETTER_FEE} />}

        <p className="mt-2.5 text-xs text-ink/70">
          Listing is a free signature. Listed letters stay in your collection until they sell, but you can’t spell or roll with them
          while they’re for sale. A buyer can take any number of them.
          {current && " Your old listing is replaced in the same step."}
        </p>

        <div className="mt-3 flex items-center justify-between gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={g.closeSheet}>
            Cancel
          </Button>
          {current && (
            <button
              type="button"
              onClick={async () => {
                await g.market.cancelLetterListing(current.orderHash);
                g.closeSheet();
              }}
              className="text-xs font-medium text-candy-ink underline"
            >
              Take off sale
            </button>
          )}
        </div>
      </form>
    </Sheet>
  );
}
