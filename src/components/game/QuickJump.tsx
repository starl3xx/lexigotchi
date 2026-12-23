"use client";
/**
 * Desktop `⌘K` / `Ctrl+K` Quick Jump palette (Delight & Motion System #7b).
 *
 * A native `<dialog>` top-layer palette styled as a Collector’s Tabletop index drawer: jump to any
 * room, trigger quick tabletop actions (Parlor Lamp, Cheat Sheet, $WORD wallet, Profile), or look
 * up any of the dictionary's five-letter words (opening your own card if you hold it, or the
 * LookupSheet otherwise). Zero extra runtime dependencies; respects Daylight & Night Table themes.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { DOCS_URL, TELEGRAM_GROUP_URL, X_HANDLE, X_URL } from "@/lib/site";
import { shopEnabled } from "@/lib/shop/config";
import { useAppTheme } from "@/lib/theme";
import { LhawMark } from "../brand/LhawMark";
import { GameIcon } from "./GameIcon";
import { Pill, TierBadge, popModalDialog, pushModalDialog, showModalDialog } from "./primitives";
import { isSignedOut, isWalletOnlyView } from "./signedOut";
import { useGame, type View } from "./state";
import { useLetterpressStatus } from "./useLetterpress";
import { Lock, MagnifyingGlass, TelegramLogo, Wallet, X, XLogo } from "./ui/icons";
import { useTierOf } from "./useRarity";
import { useWordPool } from "./useTodayPlan";
import { useOpenUrl } from "./useShare";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface JumpEntry {
  id: string;
  group: "Your words" | "Dictionary" | "Rooms" | "Actions";
  label: string;
  hint?: string;
  keywords?: string;
  badge?: ReactNode;
  locked?: boolean;
  icon: ReactNode;
  run: () => void;
}

export function QuickJump({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, nav, openSheet } = useGame();
  const lp = useLetterpressStatus();
  const lpOpen = lp.deployed && Boolean(lp.status?.window.open && !lp.status?.paused);
  const { isNight, toggle: toggleTheme } = useAppTheme();
  const openUrl = useOpenUrl();
  const tierOf = useTierOf();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  const surface: "dark" | "light" = isNight ? "dark" : "light";
  const signedOut = isSignedOut(state);
  const ownedSet = useMemo(() => new Set(state.words.map((w) => w.word)), [state.words]);
  // The words the search may name: the words the game offers (decisions.md #111), never a word
  // held back for a set. None while they aren't known. The player's own words are among them.
  const pool = useWordPool();

  // Reset search state every time the palette opens.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIdx(0);
    const raf = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  // Top-layer `<dialog>` lifecycle matching Sheet (primitives.tsx).
  useIsoLayoutEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (el.getAttribute("closedby") !== "any") el.setAttribute("closedby", "any");
    if (open) {
      showModalDialog(el);
      pushModalDialog(el);
    } else if (el.hasAttribute("open")) {
      popModalDialog(el);
      if (typeof el.close === "function") el.close();
      else el.removeAttribute("open");
    }
    return () => {
      popModalDialog(el);
      if (el.hasAttribute("open")) {
        if (typeof el.close === "function") el.close();
        else el.removeAttribute("open");
      }
    };
  }, [open]);

  // Safari fallback for `closedby="any"` (requires press + release outside dialog bounds).
  useEffect(() => {
    const el = dialogRef.current;
    if (!el || !open) return;
    if (typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype) return;
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest(".toast-host")) return false;
      const r = el.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) onClose();
      pressedOutside = false;
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
    };
  }, [open, onClose]);

  const entries = useMemo<JumpEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const qAlpha = query.trim().toUpperCase().replace(/[^A-Z]/g, "");

    const go = (view: View) => {
      onClose();
      nav(view);
    };

    const rooms: JumpEntry[] = (
      [
        {
          id: "room:home",
          view: "home" as View,
          group: "Rooms" as const,
          label: "Today",
          hint: "Daily desk & awake words",
          keywords: "home wake daily desk",
          icon: <GameIcon name="today" size={18} surface={surface} />,
          run: () => go("home"),
        },
        {
          id: "room:bag",
          view: "bag" as View,
          group: "Rooms" as const,
          label: "Collection",
          hint: "Your words and letters",
          keywords: "bag words letters inventory",
          icon: <GameIcon name="collection" size={18} surface={surface} />,
          run: () => go("bag"),
        },
        {
          id: "room:mint",
          view: "mint" as View,
          group: "Rooms" as const,
          label: "Mint letters",
          hint: "Free daily letter & packs",
          keywords: "pack draw odds free letter",
          icon: <GameIcon name="pack" size={18} surface={surface} />,
          run: () => go("mint"),
        },
        {
          id: "room:claim",
          view: "claim" as View,
          group: "Rooms" as const,
          label: "Spell a word",
          hint: "Lock 5 letters into a word card",
          keywords: "claim spell rack craft",
          icon: <GameIcon name="spell" size={18} surface={surface} />,
          run: () => go("claim"),
        },
        {
          id: "room:jackpot",
          view: "jackpot" as View,
          group: "Rooms" as const,
          label: "Jackpot & bounty",
          hint: "Daily draw & weekly theme pool",
          keywords: "win pot bounty theme draw",
          icon: <GameIcon name="pot" size={18} surface={surface} />,
          run: () => go("jackpot"),
        },
        {
          id: "room:leaderboard",
          view: "leaderboard" as View,
          group: "Rooms" as const,
          label: "Leaderboard",
          hint: "Top collectors",
          keywords: "ranks top collectors players",
          icon: <GameIcon name="leaderboard" size={18} surface={surface} />,
          run: () => go("leaderboard"),
        },
        {
          id: "room:swap",
          view: "swap" as View,
          group: "Rooms" as const,
          label: "Market",
          hint: "Buy and sell words or letters",
          keywords: "trade buy sell listings asks",
          icon: <GameIcon name="market" size={18} surface={surface} />,
          run: () => go("swap"),
        },
        ...(state.chainBacked && shopEnabled()
          ? [
              {
                id: "room:shop",
                view: "shop" as View,
                group: "Rooms" as const,
                label: "Shop",
                hint: "Card faces & collector cases",
                keywords: "faces cases accessories cosmetics",
                icon: <GameIcon name="shop" size={18} surface={surface} />,
                run: () => go("shop"),
              },
            ]
          : []),
        {
          id: "room:dictionary",
          view: "dictionary" as View,
          group: "Rooms" as const,
          label: "Dictionary",
          hint: pool.length > 0 ? `Browse all ${pool.length.toLocaleString("en-US")} words` : "Browse every word",
          keywords: "words search lookup rarity",
          icon: <GameIcon name="dictionary" size={18} surface={surface} />,
          run: () => go("dictionary"),
        },
        {
          id: "room:letterpress",
          view: "letterpress" as View,
          group: "Rooms" as const,
          label: "Letterpress",
          hint: "Press 5 extra letters into a rare Grail",
          keywords: "forge grail rare burn letters weekend soon",
          badge: (
            <Pill tone={lpOpen ? "teal" : "gold"} className="tray-nav-badge">
              {lp.deployed ? (lpOpen ? "Open" : lp.status?.paused ? "Paused" : "Sat") : "Soon"}
            </Pill>
          ),
          icon: <GameIcon name="letterpress" size={18} surface={surface} />,
          run: () => go("letterpress"),
        },
        {
          id: "room:word",
          view: "word" as View,
          group: "Rooms" as const,
          label: "$WORD",
          hint: "Swap, price, pool & burns",
          keywords: "token swap buy price burn market cap",
          icon: <GameIcon name="wordCoin" size={18} surface={surface} />,
          run: () => go("word"),
        },
        {
          id: "room:lhaw",
          view: "lhaw" as View,
          group: "Rooms" as const,
          label: "Let’s Have A Word!",
          hint: "Sibling daily guessing game",
          keywords: "lhaw sibling game base farcaster",
          icon: <LhawMark size={18} />,
          run: () => go("lhaw"),
        },
      ] as (JumpEntry & { view: View })[]
    ).map(({ view, ...entry }) => ({
      ...entry,
      locked: signedOut && isWalletOnlyView(view),
    }));

    const actions: JumpEntry[] = [
      {
        id: "act:lamp",
        group: "Actions",
        label: isNight ? "Switch to Daylight table" : "Switch to Night table",
        hint: isNight ? "Lights on" : "Lights off",
        keywords: "theme dark light mode lamp night day",
        icon: <GameIcon name={isNight ? "lampLit" : "lamp"} size={18} surface={surface} />,
        run: () => {
          // Commit the dialog dismissal before startViewTransition captures its `old` snapshot.
          try {
            flushSync(() => onClose());
          } catch {
            onClose();
          }
          toggleTheme();
        },
      },
      ...(signedOut
        ? [
            {
              id: "act:connect",
              group: "Actions" as const,
              label: "Connect wallet",
              hint: "Start playing and claim your free letters",
              keywords: "connect wallet sign in login account",
              icon: <Wallet size={17} weight="bold" />,
              run: () => go("home"),
            },
          ]
        : [
            {
              id: "act:balance",
              group: "Actions" as const,
              label: "Your $WORD wallet",
              hint: "Balance and top-up",
              keywords: "purse balance wallet buy",
              icon: <GameIcon name="wordCoin" size={18} surface={surface} />,
              run: () => {
                onClose();
                openSheet({ kind: "balance" });
              },
            },
            {
              id: "act:profile",
              group: "Actions" as const,
              label: "Profile & linked accounts",
              hint: "Wallets, Farcaster, X & reminders",
              keywords: "account wallets link farcaster email reminders",
              icon: <GameIcon name="awake" size={18} surface={surface} />,
              run: () => {
                onClose();
                openSheet({ kind: "profile" });
              },
            },
          ]),
      {
        id: "act:cheatsheet",
        group: "Actions",
        label: "Cheat sheet",
        hint: "How Lexigotchi works on one card",
        keywords: "rules help guide how to play",
        icon: <GameIcon name="rulesCard" size={18} surface={surface} />,
        run: () => {
          onClose();
          openSheet({ kind: "cheatsheet" });
        },
      },
      {
        id: "act:docs",
        group: "Actions",
        label: "Player docs",
        hint: "Opens in a new tab",
        keywords: "documentation faq guide",
        icon: <GameIcon name="docs" size={18} surface={surface} />,
        run: () => {
          onClose();
          void openUrl(DOCS_URL);
        },
      },
      {
        id: "act:x",
        group: "Actions",
        label: `@${X_HANDLE} on X`,
        hint: "Community updates",
        keywords: "twitter x social",
        icon: <XLogo size={17} weight="regular" />,
        run: () => {
          onClose();
          void openUrl(X_URL);
        },
      },
      ...(TELEGRAM_GROUP_URL
        ? [
            {
              id: "act:telegram",
              group: "Actions" as const,
              label: "Join Telegram group",
              hint: "Players chat and drops",
              keywords: "telegram tg chat community group",
              icon: <TelegramLogo size={17} weight="regular" />,
              run: () => {
                onClose();
                void openUrl(TELEGRAM_GROUP_URL);
              },
            },
          ]
        : []),
    ];

    if (!q) return [...rooms, ...actions];

    const matchesText = (item: JumpEntry) =>
      `${item.label} ${item.hint ?? ""} ${item.keywords ?? ""}`.toLowerCase().includes(q);

    const matchedRooms = rooms.filter(matchesText);
    const matchedActions = actions.filter(matchesText);

    // Live dictionary & owned-word lookup for 2-to-5-letter queries.
    const ownedMatches: JumpEntry[] = [];
    const dictMatches: JumpEntry[] = [];
    if (qAlpha.length >= 2 && qAlpha.length <= 5 && /^[a-zA-Z]+$/.test(query.trim())) {
      const prefix: string[] = [];
      const contains: string[] = [];
      for (const w of pool) {
        if (w.startsWith(qAlpha)) prefix.push(w);
        else if (w.includes(qAlpha)) contains.push(w);
      }
      const combined = [...prefix, ...contains];
      for (const w of combined) {
        if (ownedSet.has(w) && ownedMatches.length < 4) {
          ownedMatches.push({
            id: `owned:${w}`,
            group: "Your words",
            label: w,
            hint: "Open your card",
            badge: <TierBadge tier={tierOf(w)} />,
            icon: <GameIcon name="collection" size={18} surface={surface} />,
            run: () => {
              onClose();
              openSheet({ kind: "word", word: w });
            },
          });
        } else if (!ownedSet.has(w) && dictMatches.length < 6) {
          dictMatches.push({
            id: `word:${w}`,
            group: "Dictionary",
            label: w,
            hint: "Look up in Dictionary",
            badge: <TierBadge tier={tierOf(w)} />,
            icon: <GameIcon name="dictionary" size={18} surface={surface} />,
            run: () => {
              onClose();
              openSheet({ kind: "lookup", word: w });
            },
          });
        }
        if (ownedMatches.length >= 4 && dictMatches.length >= 6) break;
      }
    }

    return [...ownedMatches, ...matchedRooms, ...matchedActions, ...dictMatches];
  }, [query, state.chainBacked, signedOut, ownedSet, surface, isNight, nav, onClose, openSheet, toggleTheme, openUrl, tierOf, pool]);

  // Clamp active highlight whenever the filtered list shrinks.
  const safeIdx = entries.length > 0 ? Math.min(activeIdx, entries.length - 1) : 0;

  useEffect(() => {
    if (!open) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>('[data-qj-active="true"]');
    activeEl?.scrollIntoView?.({ block: "nearest" });
  }, [open, safeIdx, entries.length]);

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (entries.length > 0) setActiveIdx((i) => (i + 1) % entries.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (entries.length > 0) setActiveIdx((i) => (i - 1 + entries.length) % entries.length);
    } else if (e.key === "Enter") {
      const target = entries[safeIdx];
      if (target) {
        e.preventDefault();
        target.run();
      }
    }
  };

  // Group entries in display order without mutating flat keyboard indices.
  const groups = useMemo(() => {
    const out: { name: JumpEntry["group"]; items: { entry: JumpEntry; flatIdx: number }[] }[] = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const last = out[out.length - 1];
      if (last && last.name === entry.group) last.items.push({ entry, flatIdx: i });
      else out.push({ name: entry.group, items: [{ entry, flatIdx: i }] });
    }
    return out;
  }, [entries]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-label="Quick jump"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={(e) => {
        if (!e.currentTarget.open && open) onClose();
      }}
      className="qj-dialog m-auto mt-[11dvh] w-[min(32rem,calc(100vw-2rem))] overflow-visible bg-transparent p-0 text-ink"
    >
      <div className="qj-panel flex max-h-[min(34rem,76dvh)] flex-col overflow-hidden rounded-2xl border-[3px] border-ink bg-paper shadow-[6px_6px_0_#1b1714]">
        {/* Search header */}
        <div className="flex shrink-0 items-center gap-2.5 border-b-2 border-ink/15 px-4 py-3">
          <MagnifyingGlass size={18} weight="bold" className="shrink-0 text-ink/70" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder="Jump to a room, action, or 5-letter word…"
            aria-label="Jump to a room, action, or 5-letter word"
            aria-autocomplete="list"
            aria-controls="qj-listbox"
            className="min-w-0 flex-1 bg-transparent text-base font-medium text-ink placeholder:text-ink/40 focus:outline-none md:text-sm"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick jump"
            className="hit-44 round-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card text-ink"
          >
            <X size={14} weight="bold" />
          </button>
        </div>

        {/* Results list */}
        <div id="qj-listbox" ref={listRef} role="listbox" aria-label="Quick jump results" className="ink-scroll min-h-0 overflow-y-auto px-2 py-2">
          {entries.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-ink/70">No rooms, actions, or words match “{query.trim()}”.</p>
          ) : (
            groups.map((g, gi) => (
              <div key={g.name} className={gi > 0 ? "mt-2 border-t border-dashed border-ink/15 pt-2" : ""}>
                <p className="px-2.5 pb-1 text-xs font-medium text-ink/70">{g.name}</p>
                <div className="space-y-0.5">
                  {g.items.map(({ entry, flatIdx }) => {
                    const active = flatIdx === safeIdx;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        data-qj-active={active ? "true" : undefined}
                        onMouseEnter={() => setActiveIdx(flatIdx)}
                        onClick={entry.run}
                        className={`qj-row flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left text-sm ${
                          active ? "is-active" : ""
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-ink/15 bg-card">
                            {entry.icon}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{entry.label}</span>
                            {entry.hint && <span className="qj-row-hint block truncate text-xs">{entry.hint}</span>}
                          </span>
                        </span>
                        {entry.badge ? (
                          <span className="shrink-0">{entry.badge}</span>
                        ) : entry.locked ? (
                          <Lock
                            size={13}
                            weight="bold"
                            aria-hidden
                            className={`shrink-0 ${active ? "opacity-70" : "text-ink/40"}`}
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer keyboard hints */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t-2 border-ink/15 px-4 py-2 text-xs text-ink/70">
          <span className="flex items-center gap-2">
            <kbd className="qj-kbd">↑↓</kbd>
            <span>Move</span>
            <kbd className="qj-kbd">↵</kbd>
            <span>Open</span>
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="qj-kbd">Esc</kbd>
            <span>Close</span>
          </span>
        </div>
      </div>
    </dialog>
  );
}
