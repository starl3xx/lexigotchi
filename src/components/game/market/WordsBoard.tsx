"use client";
/**
 * Words for sale (Collector's Vitrine redesign):
 *
 * - Default 3-up Showcase Card vitrine (Locked 2A) using real miniature `SceneFrame` Stock /
 *   Collab Stock cards with floating wishlist Heart toggle, gilding & serial badges, collector
 *   signals (Weekly Bounty, All UPPER, Pity), est. daily earn `(staked + fed)` (Locked 3A), and
 *   crisp price + `-X% vs make` footer.
 * - 1-click toggle between 3-up Showcase, 2-up Showcase, and Compact Ledger (persisted).
 * - Progressive-disclosure 2-tier controls: always-visible smart search (substring + `?I??T`
 *   positional patterns), Sort (8 collector sorts), `Filters` button, and 4 quick chips
 *   (Wishlisted, Under make cost, Weekly bounty, Within my $WORD), backed by an expandable
 *   Collector Filter Tray (Rarity, Case, Ascension/Pity, Sets, Hide mine).
 */
import { useMemo, useState } from "react";
import { TIERS, type Tier } from "@/lib/economy";
import { cardNumber } from "@/lib/cardFacts";
import { costToMake, dailyEarnEstimate, type CostPrices } from "@/lib/wordCost";
import {
  filterWords,
  sortWords,
  versus,
  type AscensionFilter,
  type CaseFilter,
  type WordFilter,
  type WordForSale,
  type WordSort,
} from "@/lib/market/deals";
import { SceneFrame } from "../../scenes/SceneFrame";
import type { Gild } from "../TileCharacter";
import { Button, Pill } from "../primitives";
import { ChipCount, FilterChip, INPUT_CLS, Select } from "../controls";
import { PlayerChip } from "../PlayerChip";
import { TierMark } from "../TierMark";
import { MagnifyingGlass, Rows, SlidersHorizontal, SquaresFour } from "../ui/icons";
import { GameIcon } from "../GameIcon";
import { useAppTheme } from "@/lib/theme";
import { useOpenWord } from "../useDictionary";
import { useWishlist } from "../useWishlist";
import { useMinuteClock, useSets } from "../useSets";
import { chosenSet, filterSets, setPick } from "../sets";
import { isSignedOut } from "../signedOut";
import { THEMES, fmtWord, useGame, wordUnit, type WordListing } from "../state";
import { UsdFig } from "../UsdNote";
import { useStoredChoice } from "../useStoredChoice";
import { shortAddress, useWorld } from "../useWorld";
import { timeAgo, useAmount } from "./bits";
import { useTierOf } from "../useRarity";

const SORTS: readonly WordSort[] = ["deal", "low", "high", "yield", "rare", "gild", "serial", "new"];
const SORT_LABEL: Record<WordSort, string> = {
  deal: "Best deal first",
  low: "Lowest price",
  high: "Highest price",
  yield: "Highest daily earnings",
  rare: "Rarest first",
  gild: "Highest ascension",
  serial: "Lowest card #",
  new: "Newest",
};
const LAYOUTS = ["g3", "g2", "list"] as const;
type Layout = (typeof LAYOUTS)[number];
const PAGE = 24;

export function useCostPrices(): CostPrices {
  const g = useGame();
  const pack = g.price("pack");
  const roll = g.price("roll");
  const claim = g.claimFee;
  const prestigeSnack = g.price("prestigeSnack");
  const prestigeFee = g.prestigePrice;
  return useMemo(() => ({ pack, roll, claim, prestigeSnack, prestigeFee }), [pack, roll, claim, prestigeSnack, prestigeFee]);
}

export function WordsBoard({
  wishOnly: wishProp,
  setWishOnly: setWishProp,
  onOpenStall,
}: {
  wishOnly?: boolean;
  setWishOnly?: (v: boolean) => void;
  onOpenStall?: () => void;
} = {}) {
  const tierOf = useTierOf();
  const g = useGame();
  const signedOut = isSignedOut(g.state);
  const wishes = useWishlist();
  const openWord = useOpenWord();
  const amount = useAmount();
  const prices = useCostPrices();
  const world = useWorld().data;
  const numbers = world?.live ? world.numbers : undefined;
  const yieldToday = world?.yieldToday;
  const theme = g.state.bountyThemeKnown === false ? null : THEMES[g.state.bountyTheme];

  const [q, setQ] = useState("");
  const [tier, setTier] = useState<Tier | "all">("all");
  const [cases, setCases] = useState<CaseFilter>("all");
  const [ascension, setAscension] = useState<AscensionFilter>("all");
  const [underMake, setUnderMake] = useState(false);
  const [bountyOn, setBountyOn] = useState(false);
  const [withinBal, setWithinBal] = useState(false);
  const [hideMine, setHideMine] = useState(false);
  const [setId, setSetId] = useState<number | null>(null);
  const [localWishOnly, setLocalWishOnly] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [sort, setSort] = useStoredChoice<WordSort>("lexi:market:words:sort", SORTS, "deal");
  const [layout, setLayout] = useStoredChoice<Layout>("lexi:market:words:layout", LAYOUTS, "g3");
  const [limit, setLimit] = useState(PAGE);

  const wishOnly = wishProp ?? localWishOnly;
  const { isNight } = useAppTheme();
  const setWishOnly = setWishProp ?? setLocalWishOnly;

  const { sets, known: setsKnown } = useSets();
  const now = useMinuteClock();
  const offeredSets = useMemo(() => {
    if (!setsKnown) return [];
    const listedSet = new Set(g.wordBoard.map((l) => l.word));
    return filterSets(sets, now, true).filter((s) => s.words.some((w) => listedSet.has(w.word)));
  }, [setsKnown, sets, now, g.wordBoard]);
  const pickedSet = chosenSet(offeredSets, setId);
  const pickedSetWords = useMemo(() => (pickedSet ? setPick(pickedSet).words : null), [pickedSet]);

  const listings = g.wordBoard;
  const makeCostMap = useMemo(() => {
    const map = new Map<string, number | null>();
    if (g.state.chainBacked && !g.state.pricesKnown) return map;
    for (const l of listings) {
      const c = costToMake({ word: l.word, upper: l.upper, prestigeLevel: l.prestigeLevel }, prices);
      map.set(l.word, Number.isFinite(c.total) && c.total > 0 ? c.total : null);
    }
    return map;
  }, [listings, prices, g.state.chainBacked, g.state.pricesKnown]);
  const makeCost = useMemo(
    () => (l: WordForSale) => {
      if (g.state.chainBacked && !g.state.pricesKnown) return null;
      return makeCostMap.get(l.word) ?? null;
    },
    [makeCostMap, g.state.chainBacked, g.state.pricesKnown],
  );
  const yieldMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!yieldToday) return map;
    for (const l of listings) {
      if (!l.upper.every(Boolean)) continue;
      map.set(l.word, dailyEarnEstimate({ word: l.word, upper: l.upper, prestigeLevel: l.prestigeLevel }, yieldToday, tierOf) ?? 0);
    }
    return map;
  }, [listings, yieldToday, tierOf]);
  const yieldOf = useMemo(
    () => (l: WordListing): number => yieldMap.get(l.word) ?? 0,
    [yieldMap],
  );

  const counts = useMemo(() => {
    const byTier = new Map<Tier, number>();
    let wish = 0;
    let under = 0;
    let bounty = 0;
    let afford = 0;
    for (const l of listings) {
      const t = tierOf(l.word);
      byTier.set(t, (byTier.get(t) ?? 0) + 1);
      if (wishes.set.has(l.word)) wish++;
      const c = makeCost(l);
      if (c !== null && l.price < c) under++;
      if (theme?.test(l.word)) bounty++;
      if (l.price <= g.state.balance) afford++;
    }
    return { byTier, wish, under, bounty, afford };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings, tierOf, wishes.set, prices, theme, g.state.balance, g.state.chainBacked, g.state.pricesKnown]);

  const activeWithinBal = !signedOut && withinBal;
  const activeHideMine = !signedOut && hideMine;

  const rows = useMemo(() => {
    const filter: WordFilter = {
      q,
      tier,
      cases,
      within: activeWithinBal ? g.state.balance : null,
      wished: wishOnly ? wishes.set : null,
      underMake,
      makeCost,
      bounty: bountyOn && theme ? theme.test : null,
      ascension,
      setWords: pickedSetWords,
      hideMine: activeHideMine,
      isMine: g.market.isMine,
    };
    return sortWords(filterWords(listings, filter, tierOf), sort, makeCost, tierOf, {
      wished: wishes.set,
      yieldOf,
      serialOf: (word) => numbers?.[word],
    });
  }, [listings, q, tier, cases, activeWithinBal, g.state.balance, wishOnly, wishes.set, underMake, makeCost, bountyOn, theme, ascension, pickedSetWords, activeHideMine, g.market.isMine, tierOf, sort, yieldOf, numbers]);
  const shown = rows.slice(0, limit);

  const tier2ActiveCount =
    Number(tier !== "all") +
    Number(cases !== "all") +
    Number(ascension !== "all") +
    Number(pickedSet !== null) +
    Number(activeHideMine);

  const narrowed =
    q.trim() !== "" ||
    wishOnly ||
    underMake ||
    bountyOn ||
    activeWithinBal ||
    tier2ActiveCount > 0;

  const clearAll = () => {
    setQ("");
    setTier("all");
    setCases("all");
    setAscension("all");
    setUnderMake(false);
    setBountyOn(false);
    setWithinBal(false);
    setHideMine(false);
    setSetId(null);
    setWishOnly(false);
    setLimit(PAGE);
  };

  if (listings.length === 0) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-ink/20 bg-card px-4 py-8 text-center">
        <p className="text-sm text-ink/70">
          {g.market.loading ? "Reading what’s for sale…" : "No words are for sale right now."}
        </p>
        {!g.market.loading && (signedOut ? (
          <Button size="sm" variant="primary" className="mt-3" onClick={() => g.nav("home")}>
            Connect a wallet to list
          </Button>
        ) : onOpenStall ? (
          <Button size="sm" variant="teal" className="mt-3" onClick={onOpenStall}>
            List one of yours
          </Button>
        ) : null)}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Tier 1 Control Row: Smart Search (? pattern) · Sort · Filters · Layout */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <label className="sr-only" htmlFor="market-find">
            Search words or pattern
          </label>
          <MagnifyingGlass
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/40"
          />
          <input
            id="market-find"
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value.toUpperCase().replace(/[^A-Z?]/g, "").slice(0, 5));
              setLimit(PAGE);
            }}
            placeholder="Find a word or pattern (?I??T)"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className={`${INPUT_CLS} w-full pl-9 uppercase tracking-wide placeholder:normal-case placeholder:tracking-normal`}
          />
        </div>

        <label className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-ink/70">
          <span className="hidden sm:inline">Sort</span>
          <Select value={sort} onChange={(e) => setSort(e.target.value as WordSort)}>
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {SORT_LABEL[s]}
              </option>
            ))}
          </Select>
        </label>

        <button
          type="button"
          aria-expanded={trayOpen}
          onClick={() => setTrayOpen((o) => !o)}
          className={`press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-medium ${
            trayOpen || tier2ActiveCount > 0
              ? "border-ink bg-ink text-paper"
              : "border-ink bg-card text-ink"
          }`}
        >
          <SlidersHorizontal size={15} weight="bold" />
          <span>Filters</span>
          {tier2ActiveCount > 0 && <span className="fig">· {tier2ActiveCount}</span>}
        </button>

        <div
          className="hidden h-10 shrink-0 items-center gap-0.5 rounded-xl border-2 border-ink bg-card p-0.5 sm:inline-flex"
          role="group"
          aria-label="Card layout"
        >
          <button
            type="button"
            aria-pressed={layout === "g3"}
            title="3-up card grid"
            onClick={() => setLayout("g3")}
            className={`inline-flex h-full items-center gap-1 rounded-lg px-2 text-xs font-medium ${
              layout === "g3" ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"
            }`}
          >
            <SquaresFour size={14} weight={layout === "g3" ? "fill" : "regular"} />
            <span className="hidden lg:inline">3-up</span>
          </button>
          <button
            type="button"
            aria-pressed={layout === "g2"}
            title="2-up card grid"
            onClick={() => setLayout("g2")}
            className={`inline-flex h-full items-center rounded-lg px-2 text-xs font-medium ${
              layout === "g2" ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"
            }`}
          >
            2-up
          </button>
          <button
            type="button"
            aria-pressed={layout === "list"}
            title="Compact ledger view"
            onClick={() => setLayout("list")}
            className={`inline-flex h-full items-center gap-1 rounded-lg px-2 text-xs font-medium ${
              layout === "list" ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"
            }`}
          >
            <Rows size={14} weight={layout === "list" ? "fill" : "regular"} />
            <span className="hidden lg:inline">Ledger</span>
          </button>
        </div>
      </div>

      {/* High-signal Quick Chips (always visible) */}
      <div
        className="-mx-1 flex gap-1.5 overflow-x-auto overflow-y-hidden px-1 pb-1.5 pt-0.5 md:flex-wrap md:overflow-visible"
        role="group"
        aria-label="Quick filters"
      >
        {(wishes.words.length > 0 || counts.wish > 0) && (
          <FilterChip
            active={wishOnly}
            onClick={() => {
              setWishOnly(!wishOnly);
              setLimit(PAGE);
            }}
          >
            {/* An active chip is ink: dark by day, cream at night. */}
            <GameIcon name="wishOn" size={13} surface={wishOnly ? (isNight ? "light" : "dark") : undefined} />
            Wishlisted
            <ChipCount n={counts.wish} active={wishOnly} />
          </FilterChip>
        )}
        <FilterChip
          active={underMake}
          onClick={() => {
            setUnderMake(!underMake);
            setLimit(PAGE);
          }}
        >
          Under make cost
          <ChipCount n={counts.under} active={underMake} />
        </FilterChip>
        <FilterChip
          active={bountyOn}
          onClick={() => {
            setBountyOn(!bountyOn);
            setLimit(PAGE);
          }}
        >
          Weekly bounty
          <ChipCount n={counts.bounty} active={bountyOn} />
        </FilterChip>
        {!signedOut && (
          <FilterChip
            active={withinBal}
            onClick={() => {
              setWithinBal(!withinBal);
              setLimit(PAGE);
            }}
          >
            Within my $WORD
            <ChipCount n={counts.afford} active={withinBal} />
          </FilterChip>
        )}
      </div>

      {/* Tier 2 Collapsible Collector Filter Tray */}
      {trayOpen && (
        <div className="grid gap-3.5 rounded-2xl border-2 border-ink bg-card p-3.5 shadow-[0_3px_0_var(--shadow-ink)] sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="mb-1.5 text-xs font-medium text-ink/70">Rarity</div>
            <div className="flex flex-wrap gap-1.5">
              <FilterChip active={tier === "all"} onClick={() => { setTier("all"); setLimit(PAGE); }}>
                All <ChipCount n={listings.length} active={tier === "all"} />
              </FilterChip>
              {TIERS.toReversed()
                .filter((t) => counts.byTier.has(t.name))
                .map((t) => (
                  <FilterChip
                    key={t.name}
                    active={tier === t.name}
                    onClick={() => {
                      setTier(tier === t.name ? "all" : t.name);
                      setLimit(PAGE);
                    }}
                  >
                    <TierMark tier={t.name} size={12} />
                    {t.name}
                    <ChipCount n={counts.byTier.get(t.name) ?? 0} active={tier === t.name} />
                  </FilterChip>
                ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-ink/70">Case &amp; earning</div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", "Any"],
                  ["upper", "All UPPER (earns)"],
                  ["mixed", "Mixed"],
                  ["lower", "lowercase"],
                ] as const
              ).map(([k, lbl]) => (
                <FilterChip key={k} active={cases === k} onClick={() => { setCases(k); setLimit(PAGE); }}>
                  {lbl}
                </FilterChip>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-ink/70">Ascension &amp; pity</div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", "Any"],
                  ["g1", "Gilded ★1+"],
                  ["g3", "★3+"],
                  ["g5", "Max ★5"],
                  ["pity", "Has pity bonus"],
                ] as const
              ).map(([k, lbl]) => (
                <FilterChip key={k} active={ascension === k} onClick={() => { setAscension(k); setLimit(PAGE); }}>
                  {lbl}
                </FilterChip>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-ink/70">Sets &amp; ownership</div>
            <div className="flex flex-wrap gap-1.5">
              {offeredSets.map((s) => (
                <FilterChip
                  key={s.id}
                  active={setId === s.id}
                  onClick={() => {
                    setSetId(setId === s.id ? null : s.id);
                    setLimit(PAGE);
                  }}
                >
                  {s.name}
                </FilterChip>
              ))}
              {!signedOut && (
                <FilterChip active={hideMine} onClick={() => { setHideMine(!hideMine); setLimit(PAGE); }}>
                  Hide my listings
                </FilterChip>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active Tier-2 summary pills when tray is collapsed */}
      {!trayOpen && tier2ActiveCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {tier !== "all" && (
            <button type="button" onClick={() => setTier("all")} className="rounded-full border border-teal-ink bg-wash-teal px-2.5 py-0.5 font-medium text-teal-ink">
              {tier} ×
            </button>
          )}
          {cases !== "all" && (
            <button type="button" onClick={() => setCases("all")} className="rounded-full border border-teal-ink bg-wash-teal px-2.5 py-0.5 font-medium text-teal-ink">
              {cases === "upper" ? "All UPPER" : cases} ×
            </button>
          )}
          {ascension !== "all" && (
            <button type="button" onClick={() => setAscension("all")} className="rounded-full border border-teal-ink bg-wash-teal px-2.5 py-0.5 font-medium text-teal-ink">
              {ascension === "pity" ? "Has pity" : ascension === "g1" ? "Gilded ★1+" : ascension === "g3" ? "★3+" : "Max ★5"} ×
            </button>
          )}
          {pickedSet && (
            <button type="button" onClick={() => setSetId(null)} className="rounded-full border border-teal-ink bg-wash-teal px-2.5 py-0.5 font-medium text-teal-ink">
              Set: {pickedSet.name} ×
            </button>
          )}
          {activeHideMine && (
            <button type="button" onClick={() => setHideMine(false)} className="rounded-full border border-teal-ink bg-wash-teal px-2.5 py-0.5 font-medium text-teal-ink">
              Hiding yours ×
            </button>
          )}
          <button type="button" onClick={clearAll} className="font-medium text-ink/70 underline">
            Clear all
          </button>
        </div>
      )}

      {/* Listings */}
      {rows.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-ink/20 bg-card px-4 py-8 text-center text-sm text-ink/70">
          Nothing for sale matches those filters.{" "}
          <button type="button" className="font-medium text-teal-ink underline" onClick={clearAll}>
            Show everything
          </button>
        </div>
      ) : layout === "list" ? (
        <div className="overflow-x-auto rounded-2xl border-2 border-ink bg-card">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b-2 border-ink bg-paper-dark/50 text-ink/70">
                <th className="px-3 py-2 font-medium">Word</th>
                <th className="px-3 py-2 font-medium">Traits</th>
                <th className="px-3 py-2 text-right font-medium">Est. earnings (staked + awake)</th>
                <th className="px-3 py-2 text-right font-medium">vs Make</th>
                <th className="px-3 py-2 text-right font-medium">Price</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-dashed divide-ink/15">
              {shown.map((l) => {
                const t = tierOf(l.word);
                const c = makeCost(l);
                const v = versus(l.price, c);
                const pct = v !== null ? Math.round(v * 100) : null;
                const yld = yieldOf(l);
                const mine = g.market.isMine(l.maker);
                const here = g.market.isHere(l.maker);
                const wished = wishes.set.has(l.word);
                const num = numbers?.[l.word];
                return (
                  <tr key={l.orderHash} className={mine ? "bg-gold/10" : ""}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={wished ? `Remove ${l.word} from wishlist` : `Add ${l.word} to wishlist`}
                          aria-pressed={wished}
                          onClick={() => wishes.toggle(l.word)}
                          className="grid shrink-0 place-items-center"
                        >
                          <GameIcon name={wished ? "wishOn" : "wish"} size={14} />
                        </button>
                        <button type="button" onClick={() => openWord(l.word)} className="font-display text-sm font-extrabold text-ink hover:underline">
                          {l.word}
                        </button>
                        {num ? <span className="fact text-xs text-ink/70">{cardNumber(num)}</span> : null}
                        {mine && <Pill tone="neutral">Yours</Pill>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="inline-flex items-center gap-1 rounded-full border border-ink/20 bg-paper-dark/50 px-2 py-0.5 font-medium text-ink">
                          <TierMark tier={t} size={11} />
                          {t}
                        </span>
                        {l.prestigeLevel > 0 && <Pill tone="gold">★{l.prestigeLevel}</Pill>}
                        {theme?.test(l.word) && <Pill tone="gold">Bounty</Pill>}
                        {l.upper.every(Boolean) && <Pill tone="teal">All UPPER</Pill>}
                      </div>
                    </td>
                    <td className="fig px-3 py-2.5 text-right text-ink">{yld > 0 ? `~${fmtWord(yld)}/d` : "–"}</td>
                    <td className={`px-3 py-2.5 text-right font-medium ${pct !== null && pct <= -3 ? "text-teal-ink" : "text-ink/70"}`}>
                      {pct !== null ? `${pct > 0 ? "+" : ""}${pct}%` : "–"}
                    </td>
                    <td className="px-3 py-2.5 text-right" title={amount(l.price)}>
                      <div className="fig text-sm text-ink">{fmtWord(l.price)}</div>
                      <UsdFig word={l.price} />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {mine ? (
                        here ? (
                          <Button size="sm" variant="ghost" onClick={() => g.openSheet({ kind: "sellWord", word: l.word })}>
                            Reprice
                          </Button>
                        ) : (
                          <span className="text-xs text-ink/70">{shortAddress(l.maker)}</span>
                        )
                      ) : signedOut ? (
                        <Button size="sm" variant="primary" onClick={() => g.nav("home")}>
                          Connect
                        </Button>
                      ) : (
                        <Button size="sm" variant="teal" onClick={() => g.buyWord(l.orderHash)}>
                          Buy
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className={`grid gap-3.5 ${
            layout === "g2" ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {shown.map((l) => (
            <WordShowcaseCard
              key={l.orderHash}
              listing={l}
              cost={makeCost(l)}
              yieldDay={yieldOf(l)}
              number={numbers?.[l.word]}
              isBounty={Boolean(theme?.test(l.word))}
              wished={wishes.set.has(l.word)}
              onToggleWish={() => wishes.toggle(l.word)}
            />
          ))}
        </div>
      )}

      {rows.length > shown.length && (
        <div className="pt-1 text-center">
          <Button size="sm" variant="ghost" onClick={() => setLimit(limit + PAGE)}>
            Show {Math.min(PAGE, rows.length - shown.length)} more of {rows.length}
          </Button>
        </div>
      )}
      {narrowed && rows.length > 0 && (
        <p className="text-center text-xs text-ink/70">
          {rows.length} of {listings.length} words for sale.
        </p>
      )}
    </div>
  );
}

function WordShowcaseCard({
  listing: l,
  cost,
  yieldDay,
  number,
  isBounty,
  wished,
  onToggleWish,
}: {
  listing: WordListing;
  cost: number | null;
  yieldDay: number;
  number?: number;
  isBounty: boolean;
  wished: boolean;
  onToggleWish: () => void;
}) {
  const tierOf = useTierOf();
  const g = useGame();
  const signedOut = isSignedOut(g.state);
  const amount = useAmount();
  const openWord = useOpenWord();
  const mine = g.market.isMine(l.maker);
  const here = g.market.isHere(l.maker);
  const tier = tierOf(l.word);
  const gild = Math.max(0, Math.min(5, Math.round(l.prestigeLevel))) as Gild;
  const allUp = l.upper.every(Boolean);
  const upCount = l.upper.filter(Boolean).length;
  const v = versus(l.price, cost);
  const pct = v !== null ? Math.round(v * 100) : null;

  return (
    <article className={`mk-word-card flex flex-col gap-2.5 p-2.5 ${wished ? "is-wished" : ""} ${mine ? "is-mine" : ""}`}>
      {/* Collectible Card Preview (Stock / Collab Stock via real SceneFrame) */}
      <div className="relative">
        <button
          type="button"
          aria-label={`Open ${l.word}`}
          onClick={() => openWord(l.word)}
          className="card-corner block w-full overflow-hidden border-2 border-ink text-left"
        >
          <SceneFrame scene="stock" word={l.word} upper={l.upper} gild={gild} tier={tier} animated={false} small />
        </button>

        {/* Top-left: the wishlist's heart */}
        <button
          type="button"
          aria-label={wished ? `Remove ${l.word} from wishlist` : `Add ${l.word} to wishlist`}
          aria-pressed={wished}
          onClick={(e) => {
            e.stopPropagation();
            onToggleWish();
          }}
          className="mk-heart-btn absolute left-2 top-2 z-10"
        >
          {/* The button is always cream, so the heart takes the day colours. */}
          <GameIcon name={wished ? "wishOn" : "wish"} size={16} surface="light" />
        </button>

        {/* Top-right Gilding & Card Serial Stamps */}
        {(l.prestigeLevel > 0 || number) && (
          <div className="pointer-events-none absolute right-2 top-2 z-10 flex items-center gap-1">
            {l.prestigeLevel > 0 && <span className="mk-stamp-pill is-gold">★{l.prestigeLevel}</span>}
            {number ? <span className="mk-stamp-pill">{cardNumber(number)}</span> : null}
          </div>
        )}
      </div>

      {/* Identity & Collector Traits */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1">
            <span title={tier} className="inline-flex">
              <TierMark tier={tier} size={15} />
              <span className="sr-only">{tier}</span>
            </span>
            <button type="button" onClick={() => openWord(l.word)} className="font-display text-base font-extrabold leading-none text-ink hover:underline">
              {l.word}
            </button>
          </span>
          {isBounty && <Pill tone="gold">Bounty</Pill>}
          {l.prestigePity > 0 && (
            <Pill tone="neutral" title={`${l.prestigePity} failed ascension${l.prestigePity === 1 ? "" : "s"}: +${l.prestigePity * 10}% odds next try`}>
              Pity +{l.prestigePity}
            </Pill>
          )}
          {mine && <Pill tone="gold">Yours</Pill>}
        </div>
        {allUp ? <Pill tone="teal">All UPPER</Pill> : <Pill tone="neutral">{upCount}/5 UPPER</Pill>}
      </div>

      {/* Provenance & Daily Earnings (Locked 3A: always qualified with "(staked + awake)") */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-ink/70">
        {mine ? (
          <span>Listed by you{l.listedAt ? ` · ${timeAgo(Date.parse(l.listedAt))}` : ""}</span>
        ) : (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <PlayerChip address={l.maker} profile={l.face} size={18} />
            {l.listedAt && <span className="shrink-0">{timeAgo(Date.parse(l.listedAt))}</span>}
          </span>
        )}
        {yieldDay > 0 && (
          <span className="font-medium text-ink">
            ~{fmtWord(yieldDay)}/day <span className="text-ink/70">(staked + awake)</span>
          </span>
        )}
      </div>

      {/* Price Placard & Action */}
      <div className="mt-auto flex items-center justify-between gap-2 border-t-2 border-dashed border-ink/15 pt-2">
        <div className="min-w-0" title={amount(l.price)}>
          <div className="flex items-baseline gap-1">
            <span className="fig text-lg leading-none text-ink">{fmtWord(l.price)}</span>
            <span className="text-xs font-medium text-ink/70">{wordUnit(g.state)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink/70">
            <UsdFig word={l.price} inline />
            {pct !== null && (
              <span className={pct <= -3 ? "font-medium text-teal-ink" : "text-ink/70"}>
                · {pct > 0 ? `+${pct}%` : `${pct}%`} vs make
              </span>
            )}
          </div>
        </div>

        {mine ? (
          here ? (
            <Button size="sm" variant="ghost" onClick={() => g.openSheet({ kind: "sellWord", word: l.word })}>
              Reprice
            </Button>
          ) : (
            <span className="max-w-28 text-right text-xs leading-tight text-ink/70">
              Switch to {shortAddress(l.maker)}
            </span>
          )
        ) : signedOut ? (
          <Button size="sm" variant="primary" onClick={() => g.nav("home")}>
            Connect to buy
          </Button>
        ) : (
          <Button size="sm" variant="teal" onClick={() => g.buyWord(l.orderHash)}>
            Buy
          </Button>
        )}
      </div>
    </article>
  );
}
