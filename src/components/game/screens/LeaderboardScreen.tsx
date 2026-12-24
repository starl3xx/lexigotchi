"use client";
/**
 * Leaderboard: players ranked by words, letters, UPPERCASE letters, and jackpot wins
 * (lib/world, served paginated by /api/leaderboard with instant page-1 fallback from /api/world).
 * Shows 25 players per page with Prev/Next controls, inline search once a board passes 25 players,
 * and a pinned "Your rank" strip with "Jump to me" whenever the player's rank is off-page.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, EmptyState } from "../primitives";
import { FilterChip, INPUT_CLS } from "../controls";
import { CaretLeft, CaretRight, MagnifyingGlass, X } from "../ui/icons";
import { fmtWord, useGame } from "../state";
import { PlayerChip } from "../PlayerChip";
import { TableMilestoneCard } from "../TableMilestoneCard";
import { Tooltip } from "../Tooltip";
import { WordmarkMedallion, wordmarkLabel } from "../WordmarkMedallion";
import { useMyWallets, useWorld } from "../useWorld";
import { prefetchPlayerCollector } from "../useWordmarks";
// What each board counts is one wording, shared with the bot's /leaderboard (lib/telegramLeaderboard).
import { BOARD_INFO as BOARDS, type BoardKey, type BoardScope } from "@/lib/boardInfo";
import {
  DEFAULT_LEADERBOARD_PAGE_SIZE,
  MAX_ME_WALLETS,
  MAX_SEARCH_LENGTH,
  parseSearchQuery,
  type LeaderboardPageResponse,
  type RankedBoardRow,
} from "@/lib/leaderboardPage";

const PAGE_SIZE = DEFAULT_LEADERBOARD_PAGE_SIZE;

function behindCopy(rank: number, behindNext: number | null): string {
  if (behindNext === null || rank <= 1) return "Leading the board";
  const ahead = `#${(rank - 1).toLocaleString("en-US")}`;
  if (behindNext === 0) return `Tied with ${ahead}`;
  return `${behindNext.toLocaleString("en-US")} behind ${ahead}`;
}

export function LeaderboardScreen() {
  const { state, openSheet } = useGame();
  const qc = useQueryClient();
  const world = useWorld();
  const mine = useMyWallets();
  const [board, setBoard] = useState<BoardKey>("words");
  const [scope, setScope] = useState<BoardScope>("all");
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [pendingScrollToMe, setPendingScrollToMe] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const myRowRef = useRef<HTMLLIElement>(null);

  const meta = BOARDS.find((b) => b.key === board)!;
  const meParam = useMemo(() => [...mine].slice(0, MAX_ME_WALLETS).join(","), [mine]);

  // Debounce search typing using the same normalizer as `/api/leaderboard` so `debouncedQ` always
  // matches `activeLb.q` (including control-char stripping and the 64-character cap).
  useEffect(() => {
    const normalized = parseSearchQuery(q);
    if (normalized === debouncedQ) return;
    const id = window.setTimeout(() => {
      setDebouncedQ(normalized);
      setPage(1);
    }, 200);
    return () => window.clearTimeout(id);
  }, [q, debouncedQ]);

  const lb = useQuery({
    queryKey: ["leaderboard", board, scope, page, debouncedQ, meParam],
    enabled: state.chainBacked && world.data?.live !== false,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    refetchInterval: 120_000,
    queryFn: async (): Promise<LeaderboardPageResponse> => {
      const params = new URLSearchParams({
        board,
        scope,
        page: String(page),
        limit: String(PAGE_SIZE),
      });
      if (debouncedQ) params.set("q", debouncedQ);
      if (meParam) params.set("me", meParam);
      const res = await fetch(`/api/leaderboard?${params.toString()}`);
      if (!res.ok) throw new Error(`leaderboard ${res.status}`);
      return res.json();
    },
  });

  // Only treat `lb.data` as matching the current view when its board & scope match (prevents flashing
  // mismatched units while switching tabs with `keepPreviousData` enabled).
  const lbMatches = Boolean(!lb.isError && lb.data?.live && lb.data.board === board && lb.data.scope === scope);
  const activeLb = lbMatches ? lb.data : undefined;
  const queryMatches = Boolean(activeLb && (activeLb.q ?? "") === debouncedQ);

  // Instant page-1 fallback from `/api/world` (already cached by the app shell) so switching tabs
  // never flashes a loading spinner before `/api/leaderboard` answers.
  const canFallbackToWorld = !activeLb && !lb.isError && page === 1 && !debouncedQ && Boolean(world.data?.live);
  const fallbackRawRows = canFallbackToWorld
    ? scope === "month"
      ? world.data?.monthlyBoards?.[board]
      : world.data?.boards?.[board]
    : undefined;
  const fallbackRows: RankedBoardRow[] | undefined = useMemo(
    () => fallbackRawRows?.map((r, i) => ({ ...r, rank: i + 1 })),
    [fallbackRawRows],
  );
  const fallbackBoardTotal = canFallbackToWorld
    ? scope === "month"
      ? (world.data?.monthlyBoardTotals?.[board] ?? fallbackRawRows?.length ?? 0)
      : (world.data?.boardTotals?.[board] ?? fallbackRawRows?.length ?? 0)
    : 0;

  const rows = activeLb?.rows ?? fallbackRows ?? [];
  const profiles = activeLb?.profiles ?? (canFallbackToWorld ? world.data?.profiles : undefined) ?? {};
  const pinnedWordmarks =
    activeLb?.pinnedWordmarks ?? (canFallbackToWorld ? world.data?.pinnedWordmarks : undefined) ?? {};
  const boardTotal = activeLb?.boardTotal ?? fallbackBoardTotal;
  const total = activeLb?.total ?? fallbackBoardTotal;
  const totalPages = activeLb?.totalPages ?? Math.max(1, Math.ceil(total / PAGE_SIZE));
  // Track the requested page independently from the placeholder's rendered page so rapid Prev/Next
  // clicks advance immediately while the displayed range still reflects the visible rows.
  const requestedPage = Math.max(1, Math.min(page, totalPages));
  const shownPage = activeLb?.page ?? requestedPage;
  const pageLimit = activeLb?.limit ?? PAGE_SIZE;
  const me = activeLb?.me ?? null;

  // Keep local `page` clamped if a live refresh returns fewer pages than previously selected.
  useEffect(() => {
    if (!lb.isPlaceholderData && activeLb && activeLb.page !== undefined && activeLb.page < page) {
      setPage(activeLb.page);
    }
  }, [lb.isPlaceholderData, activeLb, page]);

  const meVisibleInRows = Boolean(me && rows.some((r) => r.address === me.row.address));

  // Scroll the player's highlighted row into view once "Jump to me" finishes loading its page.
  useEffect(() => {
    if (!pendingScrollToMe || !activeLb || lb.isPlaceholderData) return;
    if (me && rows.some((r) => r.address === me.row.address)) {
      myRowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      setPendingScrollToMe(false);
    } else if (!lb.isFetching) {
      setPendingScrollToMe(false);
    }
  }, [pendingScrollToMe, activeLb, lb.isPlaceholderData, lb.isFetching, me, rows]);

  if (!state.chainBacked || world.data?.live === false || lb.data?.live === false) {
    return (
      <EmptyState
        icon="leaderboard"
        title="The leaderboard opens with the onchain game"
        sub="It ranks players by words, letters, UPPERCASE letters, and jackpot wins. Linked wallets count as one player."
      />
    );
  }

  const monthLabel = activeLb?.monthLabel ?? world.data?.monthLabel ?? "this month";
  const isInitialLoading = !activeLb && !canFallbackToWorld && (lb.isLoading || world.isLoading);
  const isError = lb.isError || (!activeLb && world.isError);
  const monthlyUnavailable =
    scope === "month" &&
    !isInitialLoading &&
    !isError &&
    (activeLb ? Boolean(activeLb.monthlyUnavailable) : Boolean(world.data?.live && !world.data.monthlyBoards));

  const changeBoard = (next: BoardKey) => {
    setBoard(next);
    setPage(1);
    setPendingScrollToMe(false);
  };

  const changeScope = (next: BoardScope) => {
    setScope(next);
    setPage(1);
    setPendingScrollToMe(false);
  };

  const clearSearch = () => {
    setQ("");
    setDebouncedQ("");
    setPage(1);
    setPendingScrollToMe(false);
  };

  const goToPage = (next: number) => {
    const clamped = Math.max(1, Math.min(totalPages, next));
    if (clamped === requestedPage) return;
    setPage(clamped);
    setPendingScrollToMe(false);
    if (cardRef.current && cardRef.current.getBoundingClientRect().top < 0) {
      cardRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const jumpToMe = () => {
    if (!me) return;
    setQ("");
    setDebouncedQ("");
    setPage(me.page);
    setPendingScrollToMe(true);
  };

  const showSearch = boardTotal > PAGE_SIZE || q.length > 0 || debouncedQ.length > 0;
  const showPinnedMe = Boolean(!isInitialLoading && !isError && !monthlyUnavailable && me && !meVisibleInRows);
  const isQueryPending = Boolean(!queryMatches && lb.isFetching);
  const searchIncomplete = Boolean(debouncedQ && queryMatches && activeLb?.searchIncomplete);
  const startRow = total > 0 ? (shownPage - 1) * pageLimit + 1 : 0;
  const endRow = total > 0 ? Math.min(total, startRow + rows.length - 1) : 0;
  const pagingDim = lb.isPlaceholderData && lb.isFetching && lbMatches;

  return (
    <div className="space-y-3">
      <h1 className="font-display text-2xl font-extrabold md:hidden">Leaderboard</h1>
      <div className="empty:hidden">
        <TableMilestoneCard />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Leaderboard category">
          {BOARDS.map((b) => (
            <FilterChip key={b.key} active={board === b.key} onClick={() => changeBoard(b.key)}>
              {b.label}
            </FilterChip>
          ))}
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Leaderboard timeframe">
          <FilterChip active={scope === "all"} onClick={() => changeScope("all")}>
            All time
          </FilterChip>
          <FilterChip active={scope === "month"} onClick={() => changeScope("month")}>
            This month
          </FilterChip>
        </div>
      </div>

      <p className="text-xs text-ink/70">
        {scope === "month"
          ? `${meta.blurbMonth(monthLabel)} Resets on the 1st (UTC). Updated every minute.`
          : `${meta.blurbAll} Updated every minute.`}
        {boardTotal > 0 ? ` · ${boardTotal.toLocaleString("en-US")} ${boardTotal === 1 ? "player" : "players"}` : null}
      </p>

      {showSearch && (
        <div className="relative flex items-center">
          <MagnifyingGlass
            size={16}
            weight="bold"
            aria-hidden
            className="pointer-events-none absolute left-3 text-ink/70"
          />
          <input
            type="search"
            value={q}
            maxLength={MAX_SEARCH_LENGTH}
            onChange={(e) => {
              setQ(e.target.value);
              setPendingScrollToMe(false);
            }}
            placeholder="Find a player by name or 0x…"
            aria-label="Find a player on this leaderboard"
            className={`${INPUT_CLS} w-full pl-9 ${q ? "pr-9" : "pr-3"}`}
          />
          {q && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Clear search"
              className="absolute right-2 inline-flex size-7 items-center justify-center rounded-lg text-ink/70 hover:text-ink"
            >
              <X size={15} weight="bold" aria-hidden />
            </button>
          )}
        </div>
      )}

      <div ref={cardRef} className="scroll-mt-4">
        <Card className="overflow-hidden p-0">
          {showPinnedMe && me && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-teal/10 px-3 py-2.5 text-sm">
              <button
                type="button"
                onClick={() => openSheet({ kind: "player", address: me.row.address })}
                onMouseEnter={() => state.chainBacked && prefetchPlayerCollector(qc, me.row.address)}
                onFocus={() => state.chainBacked && prefetchPlayerCollector(qc, me.row.address)}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                <span className="fig min-w-9 shrink-0 text-center tabular-nums text-teal-ink">
                  #{me.rank.toLocaleString("en-US")}
                </span>
                <div className="min-w-0">
                  <span className="inline-flex max-w-full items-center gap-1.5">
                    <PlayerChip address={me.row.address} profile={profiles[me.row.address]} you />
                    {pinnedWordmarks[me.row.address] && (
                      <Tooltip
                        label={wordmarkLabel(
                          pinnedWordmarks[me.row.address].id,
                          pinnedWordmarks[me.row.address].tier,
                        )}
                        side="top"
                      >
                        <span className="wm-host inline-flex shrink-0">
                          <WordmarkMedallion
                            id={pinnedWordmarks[me.row.address].id}
                            tier={pinnedWordmarks[me.row.address].tier}
                            size="xs"
                          />
                        </span>
                      </Tooltip>
                    )}
                  </span>
                  <span className="mt-0.5 block text-xs text-ink/70">
                    Your rank of {boardTotal.toLocaleString("en-US")} · {behindCopy(me.rank, me.behindNext)}
                  </span>
                </div>
              </button>
              <div className="ml-auto flex shrink-0 items-center gap-3">
                <span className="text-right tabular-nums">
                  <span className="fig">{me.row.value.toLocaleString("en-US")}</span>{" "}
                  <span className="text-xs text-ink/70">{meta.unit(me.row.value)}</span>
                  {board === "wins" && me.row.amount ? (
                    <span className="block text-xs text-ink/70">{fmtWord(me.row.amount)} $WORD</span>
                  ) : null}
                </span>
                <Button variant="ghost" size="sm" onClick={jumpToMe}>
                  Jump to me
                </Button>
              </div>
            </div>
          )}

          {isInitialLoading ? (
            <p className="p-6 text-center text-sm text-ink/70">Loading the leaderboard…</p>
          ) : isError ? (
            <p className="p-6 text-center text-sm text-ink/70">The leaderboard couldn’t load. Try again in a minute.</p>
          ) : monthlyUnavailable ? (
            <p className="p-6 text-center text-sm text-ink/70">This month’s board couldn’t load. Try again in a minute.</p>
          ) : rows.length === 0 ? (
            isQueryPending ? (
              <p className="p-6 text-center text-sm text-ink/70">
                {debouncedQ ? "Searching…" : "Loading the leaderboard…"}
              </p>
            ) : debouncedQ ? (
              <div className="space-y-2.5 p-6 text-center">
                <p className="text-sm text-ink/70">
                  {searchIncomplete
                    ? `Some player names didn’t finish loading for “${debouncedQ}”. Try again or search by 0x address.`
                    : `No players match “${debouncedQ}”.`}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {searchIncomplete && (
                    <Button variant="ghost" size="sm" onClick={() => void lb.refetch()}>
                      Try again
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={clearSearch}>
                    Clear search
                  </Button>
                </div>
              </div>
            ) : (
              <p className="p-6 text-center text-sm text-ink/70">
                {scope === "month"
                  ? "Nobody’s on this month’s board yet. You could be first."
                  : "Nobody’s on this board yet. You could be first."}
              </p>
            )
          ) : (
            <>
              <ol
                start={startRow}
                className={`divide-y-2 divide-ink/10 transition-opacity duration-150 ${pagingDim ? "opacity-60" : ""}`}
              >
                {rows.map((r) => {
                  const isMeRow = me?.row.address === r.address;
                  const you = mine.has(r.address) || isMeRow;
                  const pin = pinnedWordmarks[r.address];
                  return (
                    <li
                      key={r.address}
                      ref={isMeRow ? myRowRef : undefined}
                      className={you ? "bg-teal/10" : ""}
                    >
                      <button
                        type="button"
                        onClick={() => openSheet({ kind: "player", address: r.address })}
                        onMouseEnter={() => state.chainBacked && prefetchPlayerCollector(qc, r.address)}
                        onFocus={() => state.chainBacked && prefetchPlayerCollector(qc, r.address)}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
                      >
                        <span
                          className={`fig min-w-9 shrink-0 text-center tabular-nums ${
                            r.rank <= 3 ? "text-gold-ink" : "text-ink/70"
                          }`}
                        >
                          {r.rank.toLocaleString("en-US")}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="inline-flex max-w-full items-center gap-1.5">
                            <PlayerChip address={r.address} profile={profiles[r.address]} you={you} />
                            {pin && (
                              <Tooltip label={wordmarkLabel(pin.id, pin.tier)} side="top">
                                <span className="wm-host inline-flex shrink-0">
                                  <WordmarkMedallion id={pin.id} tier={pin.tier} size="xs" />
                                </span>
                              </Tooltip>
                            )}
                          </span>
                          {r.wallets ? (
                            <span className="mt-0.5 block text-xs text-ink/70">{r.wallets} linked wallets</span>
                          ) : null}
                        </span>
                        <span className="shrink-0 text-right tabular-nums">
                          <span className="fig">{r.value.toLocaleString("en-US")}</span>{" "}
                          <span className="text-xs text-ink/70">{meta.unit(r.value)}</span>
                          {board === "wins" && r.amount ? (
                            <span className="block text-xs text-ink/70">{fmtWord(r.amount)} $WORD</span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>

              {(totalPages > 1 || debouncedQ.length > 0) && (
                <div className="space-y-2 border-t-2 border-dashed border-ink/15 px-3 py-2.5 text-xs text-ink/70">
                  {totalPages > 1 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={requestedPage <= 1}
                        onClick={() => goToPage(requestedPage - 1)}
                        aria-label="Previous page"
                      >
                        <CaretLeft size={14} weight="bold" aria-hidden />
                        Prev
                      </Button>
                      <span className="tabular-nums text-center">
                        {startRow.toLocaleString("en-US")}–{endRow.toLocaleString("en-US")} of{" "}
                        {total.toLocaleString("en-US")}
                        {" · "}Page {requestedPage.toLocaleString("en-US")} / {totalPages.toLocaleString("en-US")}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={requestedPage >= totalPages}
                        onClick={() => goToPage(requestedPage + 1)}
                        aria-label="Next page"
                      >
                        Next
                        <CaretRight size={14} weight="bold" aria-hidden />
                      </Button>
                    </div>
                  ) : (
                    <div className="text-center tabular-nums">
                      {total.toLocaleString("en-US")} {total === 1 ? "match" : "matches"} of{" "}
                      {boardTotal.toLocaleString("en-US")} players
                    </div>
                  )}
                  {searchIncomplete ? (
                    <div className="text-center">
                      Some player names are still loading.{" "}
                      <button
                        type="button"
                        onClick={() => void lb.refetch()}
                        className="font-medium text-ink underline underline-offset-2"
                      >
                        Try again
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
