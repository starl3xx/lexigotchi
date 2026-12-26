// @vitest-environment jsdom
/**
 * Sprint A customer acquisition funnel tests:
 * 1. Peak-moment share CTAs on CelebrateSheet (claimed & bought words) and MailSheet (rare pulls).
 * 2. Live word availability + `/play?word=<WORD>` deep-link handoff in LandingCardPlayground and GoHost.
 * 3. Inline WordAvailabilityChecker on `/s/[text]` share pages.
 * 4. Pure `rareLettersIn` + server `readWordAvailability` ("Unknown is not 'no'") + `/api/dictionary/word?live=1` held-word guard.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { WORDS } from "@/lib/dictionary";
import { LETTER_SUPPLY_CAP } from "@/lib/economy";
import { wordPlayPath, wordTarget } from "@/lib/gameLinks";
import { rareLettersIn, shortWallet, type WordAvailability } from "@/lib/wordAvailability";

window.matchMedia = ((q: string) => ({
  matches: false,
  media: q,
  addEventListener() {},
  removeEventListener() {},
})) as unknown as typeof window.matchMedia;

const hoisted = vi.hoisted(() => ({
  held: new Set<string>(),
  setsKnown: true,
  sets: [] as { kind: string; words?: { word: string }[] }[],
  postToX: vi.fn(),
  cast: vi.fn(),
  saveImage: vi.fn(),
  suiteDeployed: true,
  readContract: vi.fn(),
  multicall: vi.fn(),
  worldSoon: vi.fn(),
  readWordBoard: vi.fn(),
  setsServing: vi.fn(),
  allowRate: vi.fn(),
}));

vi.mock("@/components/game/useWordLookup", () => import("./word-lookup-mock"));
vi.mock("@/components/landing/useOfferedWords", async () => {
  const { WORDS: ALL } = await import("@/lib/dictionary");
  return {
    useOfferedWords: () => {
      const words = ALL.filter((w) => !hoisted.held.has(w));
      return { words, offered: new Set(words), failed: false };
    },
  };
});
vi.mock("@/components/game/useSets", async (orig) => {
  const real = await orig<typeof import("@/components/game/useSets")>();
  const { WORDS: ALL } = await import("@/lib/dictionary");
  return {
    ...real,
    useSets: () => {
      const words = ALL.filter((w) => !hoisted.held.has(w));
      return {
        ...real.useSets(),
        known: hoisted.setsKnown,
        offeredWords: words,
        offered: new Set(words),
        sets: hoisted.sets,
      };
    },
  };
});
vi.mock("@/components/game/useShare", () => ({
  usePostToX: () => hoisted.postToX,
  useShare: () => hoisted.cast,
  useSaveImage: () => ({ save: hoisted.saveImage, saving: false }),
}));
vi.mock("@/components/scenes/useWordScene", () => ({ useWordScene: () => ({ scene: "stage" }) }));
vi.mock("@/components/game/useWorld", () => ({
  useWorld: () => ({ data: undefined, isPending: false }),
  useMyWallets: () => new Set<string>(),
  shortAddress: (a: string) => a,
}));
vi.mock("@/components/game/useMyName", () => ({ useMyName: () => null }));
vi.mock("@/components/game/DailyUnlock", () => ({
  useDailyEligibility: () => ({ eligible: false, checking: false }),
  DailyUnlock: () => null,
}));
vi.mock("@/components/game/useLetterSupply", () => ({ useLetterSupply: () => ({ data: undefined }) }));

vi.mock("@/lib/onchain/addresses", async (orig) => {
  const real = await orig<typeof import("@/lib/onchain/addresses")>();
  return {
    ...real,
    isSuiteDeployed: () => hoisted.suiteDeployed,
    addressOf: () => "0x0000000000000000000000000000000000000001" as `0x${string}`,
  };
});
vi.mock("@/lib/onchain/reads", () => ({
  getPublicClient: () => ({
    readContract: hoisted.readContract,
    multicall: hoisted.multicall,
  }),
}));
vi.mock("@/lib/worldSnapshot", () => ({
  worldSoon: (...args: unknown[]) => hoisted.worldSoon(...args),
}));
vi.mock("@/lib/market/wordBoard", () => ({
  readWordBoard: (...args: unknown[]) => hoisted.readWordBoard(...args),
}));
vi.mock("@/lib/sets/server", () => ({
  serving: (...args: unknown[]) => hoisted.setsServing(...args),
}));
vi.mock("@/lib/ratelimit", () => ({
  allow: (...args: unknown[]) => hoisted.allowRate(...args),
}));

const { GameCtx, GameProvider, useGame } = await import("@/components/game/state");
const { CelebrateSheet } = await import("@/components/game/sheets/CelebrateSheet");
const { MailSheet } = await import("@/components/game/sheets/MailSheet");
const { GoHost } = await import("@/components/game/GoHost");
const { LandingCardPlayground } = await import("@/components/landing/LandingCardPlayground");
const { clearWordAvailabilityCache } = await import("@/components/landing/useWordAvailability");
const { WordAvailabilityChecker } = await import("@/components/landing/WordAvailabilityChecker");
const { readWordAvailability, readWordAvailabilityBatch } = await import("@/lib/wordAvailabilityServer");
const { GET: lookupWordRoute } = await import("@/app/api/dictionary/word/route");

type GameApi = ReturnType<typeof useGame>;

beforeEach(() => {
  clearWordAvailabilityCache();
  hoisted.held = new Set();
  hoisted.setsKnown = true;
  hoisted.sets = [];
  hoisted.postToX.mockReset();
  hoisted.cast.mockReset();
  hoisted.saveImage.mockReset();
  hoisted.suiteDeployed = true;
  hoisted.readContract.mockReset();
  hoisted.multicall.mockReset();
  hoisted.worldSoon.mockReset();
  hoisted.readWordBoard.mockReset();
  hoisted.setsServing.mockReset();
  hoisted.allowRate.mockReset().mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/play");
});

describe("CelebrateSheet peak-moment share CTAs", () => {
  const wordObj = {
    word: "CRANE",
    tier: "Common" as const,
    upper: [true, true, false, false, false],
    staked: false,
    daysUnfed: 0,
    prestigeLevel: 0,
    prestigePity: 0,
    mine: true,
  };

  function renderCelebrate(bought?: { price: number }) {
    const toast = vi.fn();
    const api = {
      state: {
        chainBacked: false,
        status: "ready",
        view: "today",
        words: [wordObj],
        wordsLoading: false,
        wordsSpelled: 1,
        lower: Array(26).fill(0),
        upper: Array(26).fill(0),
        balance: 0,
        usdPerWord: null,
      },
      closeSheet: vi.fn(),
      openSheet: vi.fn(),
      toggleStake: vi.fn(),
      price: () => 5_000_000,
      claimFee: () => 2_000_000,
      toast,
    } as unknown as GameApi;
    return { toast, ...render(<GameCtx.Provider value={api}><CelebrateSheet word="CRANE" bought={bought} /></GameCtx.Provider>) };
  }

  it("offers Post on X, Copy link, and Cast on a freshly claimed word using the same share link", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderCelebrate();

    fireEvent.click(screen.getByRole("button", { name: /Post CRANE on X/ }));
    expect(hoisted.postToX).toHaveBeenCalledTimes(1);
    const xArg = hoisted.postToX.mock.calls[0][0] as { text: string; url: string };
    expect(xArg.text).toContain("@lexigotchi");
    expect(xArg.url).toMatch(/\/s\/CRane$/);

    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
    expect(writeText).toHaveBeenCalledWith(xArg.url);

    fireEvent.click(screen.getByRole("button", { name: "Cast" }));
    expect(hoisted.cast).toHaveBeenCalledTimes(1);
    const fcArg = hoisted.cast.mock.calls[0][0] as { text: string; embed: string };
    expect(fcArg.text).not.toMatch(/@lexigotchi/i);
    expect(fcArg.embed).toBe(xArg.url);
  });

  it("uses bought-word copy on a word purchased from the Market", () => {
    renderCelebrate({ price: 2_400_000 });
    fireEvent.click(screen.getByRole("button", { name: /Post CRANE on X/ }));
    expect((hoisted.postToX.mock.calls[0][0] as { text: string }).text).toContain("CRane ✨ just added to my collection on @lexigotchi");
    fireEvent.click(screen.getByRole("button", { name: "Cast" }));
    const fc = hoisted.cast.mock.calls[0][0] as { text: string };
    expect(fc.text).toContain("CRane ✨ just added to my collection in Lexigotchi");
    expect(fc.text).not.toMatch(/@lexigotchi/i);
  });
});

describe("MailSheet rare-pull share CTAs", () => {
  function openTornMail(letters: number[]) {
    const api = {
      state: {
        chainBacked: false,
        status: "ready",
        view: "today",
        words: [],
        lower: Array(26).fill(0),
        upper: Array(26).fill(0),
        balance: 100_000_000,
        dailyMinted: false,
        dailyLetter: null,
      },
      mail: {
        seq: 1,
        count: letters.length,
        free: false,
        mine: true,
        plain: true,
        phase: "ready",
        number: 42,
        letters,
        had: Array(26).fill(0),
        torn: false,
      },
      mailTorn: vi.fn(),
      closeSheet: vi.fn(),
      openSheet: vi.fn(),
      nav: vi.fn(),
      claim: vi.fn(),
      claimFee: () => 2_000_000,
      tierClaimFee: () => 2_000_000,
      price: () => 5_000_000,
      canAfford: () => true,
      buyPack: vi.fn(),
      openPack: vi.fn(),
      dailyMint: vi.fn(),
      freeLetters: null,
      busy: null,
      wordBoard: [],
      market: { letterBook: {}, isMine: () => false },
    } as unknown as GameApi;

    // reduced motion so tearing lands directly on the counted state synchronously
    window.matchMedia = ((q: string) => ({
      matches: /reduce/.test(q),
      media: q,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;

    vi.useFakeTimers();
    const res = render(<GameCtx.Provider value={api}><MailSheet /></GameCtx.Provider>);
    fireEvent.click(screen.getByRole("button", { name: "Tear the envelope open" }));
    act(() => void vi.advanceTimersByTime(600));
    vi.useRealTimers();
    window.matchMedia = ((q: string) => ({
      matches: false,
      media: q,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    return res;
  }

  it("shows Cast and Save image for a rare letter pull (q) and never says post", () => {
    const Q = "Q".charCodeAt(0) - 65;
    const E = "E".charCodeAt(0) - 65;
    openTornMail([E, E, E, E, Q]);
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).not.toMatch(/\bpost\b/i);

    fireEvent.click(screen.getByRole("button", { name: "Cast" }));
    expect(hoisted.cast).toHaveBeenCalledTimes(1);
    const castText = (hoisted.cast.mock.calls[0][0] as { text: string }).text;
    expect(castText).toContain("Just pulled a q");
    expect(castText).not.toMatch(/@lexigotchi/i);

    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    expect(hoisted.saveImage).toHaveBeenCalledTimes(1);
  });

  it("omits Cast and Save image when the envelope holds only common letters", () => {
    const E = "E".charCodeAt(0) - 65;
    const A = "A".charCodeAt(0) - 65;
    const T = "T".charCodeAt(0) - 65;
    const R = "R".charCodeAt(0) - 65;
    const S = "S".charCodeAt(0) - 65;
    openTornMail([E, A, T, R, S]);
    expect(screen.queryByRole("button", { name: "Cast" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save image" })).toBeNull();
  });
});

describe("LandingCardPlayground live availability + /play?word= handoff", () => {
  const QUICK = ["CRANE", "JAZZY", "PIXEL"];
  const ADDR = "0x00000000000000000000000000000000000000aa";

  it("renders Unclaimed, For sale, and Owned live states with context-aware CTAs and collector links", () => {
    const map: Record<string, WordAvailability> = {
      CRANE: { state: "unclaimed" },
      JAZZY: { state: "owned", ownerLabel: "@alice", collectorSlug: ADDR, number: 7, salePriceWord: 4_500_000 },
      PIXEL: { state: "owned", ownerLabel: "@bob", collectorSlug: ADDR, number: 19, salePriceWord: null },
    };
    render(<LandingCardPlayground initial="CRANE" quick={QUICK} availability={map} />);

    // Unclaimed
    expect(screen.getByText("Unclaimed")).toBeTruthy();
    expect(screen.getByText("Nobody owns CRANE yet.")).toBeTruthy();
    const claimLink = screen.getByRole("link", { name: /Claim CRANE/ }) as HTMLAnchorElement;
    expect(claimLink.getAttribute("href")).toBe("/play?word=CRANE");

    // For sale
    fireEvent.click(screen.getByRole("button", { name: "JAZZY" }));
    expect(screen.getByText("For sale")).toBeTruthy();
    expect(screen.getByRole("link", { name: "@alice" }).getAttribute("href")).toBe(`/c/${ADDR}`);
    expect(screen.getByRole("link", { name: /See JAZZY on the Market/ }).getAttribute("href")).toBe("/play?word=JAZZY");

    // Owned (not listed)
    fireEvent.click(screen.getByRole("button", { name: "PIXEL" }));
    expect(screen.getByText("Owned")).toBeTruthy();
    expect(screen.getByRole("link", { name: "@bob" }).getAttribute("href")).toBe(`/c/${ADDR}`);
    expect(screen.getByRole("link", { name: "View card" }).getAttribute("href")).toBe("/s/PIXEL");
    expect(screen.getByRole("link", { name: /Get your free letters/ }).getAttribute("href")).toBe("/play?word=PIXEL");
  });

  it("fetches /api/dictionary/word?w=<WORD>&live=1 on demand for newly typed offered words, never for held words", async () => {
    hoisted.held = new Set(["BLAZE"]);
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(String(url));
      return new Response(
        JSON.stringify({ ok: true, word: "PLANT", status: "offered", rank: 100, availability: { state: "unclaimed" } }),
        { status: 200 },
      );
    });
    render(<LandingCardPlayground initial="CRANE" quick={QUICK} availability={{ CRANE: { state: "unclaimed" } }} />);
    const input = screen.getByRole("searchbox", { name: /Try any 5-letter dictionary word/ });

    // Typing a held word never calls ?live=1
    fireEvent.change(input, { target: { value: "blaze" } });
    expect(screen.getByText("BLAZE joins the game in an upcoming themed set.")).toBeTruthy();
    expect(asked).toEqual([]);

    // Typing an unseeded offered word fetches live availability
    fireEvent.change(input, { target: { value: "plant" } });
    await waitFor(() => expect(screen.getByText("Nobody owns PLANT yet.")).toBeTruthy());
    expect(asked).toEqual(["/api/dictionary/word?w=PLANT&live=1"]);
  });

  it("keeps fetching live availability when live=true even if SSR availability seed was null (Bugbot on #697)", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(String(url));
      const w = new URL(String(url), "https://lexigotchi.fun").searchParams.get("w") ?? "CRANE";
      return new Response(
        JSON.stringify({ ok: true, word: w, status: "offered", rank: 100, availability: { state: "unclaimed" } }),
        { status: 200 },
      );
    });
    render(<LandingCardPlayground initial="CRANE" quick={QUICK} live availability={null} />);
    await waitFor(() => expect(screen.getByText("Nobody owns CRANE yet.")).toBeTruthy());
    const input = screen.getByRole("searchbox", { name: /Try any 5-letter dictionary word/ });
    fireEvent.change(input, { target: { value: "plant" } });
    await waitFor(() => expect(screen.getByText("Nobody owns PLANT yet.")).toBeTruthy());
    expect(asked).toEqual(["/api/dictionary/word?w=CRANE&live=1", "/api/dictionary/word?w=PLANT&live=1"]);
  });
});

describe("WordAvailabilityChecker on /s/[text]", () => {
  it("excludes the current share page word, fetches live status for offered words, and hides held words", async () => {
    hoisted.held = new Set(["BLAZE"]);
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(String(url));
      return new Response(
        JSON.stringify({ ok: true, word: "CRANE", status: "offered", rank: 200, availability: { state: "unclaimed" } }),
        { status: 200 },
      );
    });
    render(<WordAvailabilityChecker live exclude="CRAMP" />);
    const input = screen.getByRole("searchbox", { name: "Check any 5-letter word" });

    // Prefix chips exclude CRAMP
    fireEvent.change(input, { target: { value: "cram" } });
    expect(screen.queryByRole("button", { name: "CRAMP" })).toBeNull();

    // Non-word
    fireEvent.change(input, { target: { value: "zzzzz" } });
    expect(screen.getByText(/ZZZZZ isn’t in the dictionary/)).toBeTruthy();

    // Held word: one line, no live fetch
    fireEvent.change(input, { target: { value: "blaze" } });
    expect(screen.getByText("BLAZE joins the game in an upcoming themed set.")).toBeTruthy();
    expect(asked).toEqual([]);

    // Offered word: shows rarity, live status, /s/ link, and /play?word= CTA
    fireEvent.change(input, { target: { value: "crane" } });
    await waitFor(() => expect(screen.getByText("Nobody owns CRANE yet.")).toBeTruthy());
    expect(asked).toEqual(["/api/dictionary/word?w=CRANE&live=1"]);
    expect(screen.getByRole("link", { name: "View card" }).getAttribute("href")).toBe("/s/CRANE");
    expect(screen.getByRole("link", { name: /Claim CRANE/ }).getAttribute("href")).toBe("/play?word=CRANE");
  });
});

describe("GoHost ?word= deep-link handoff", () => {
  it("parses valid 5-letter word targets and rejects malformed input", () => {
    expect(wordTarget("crane")).toBe("CRANE");
    expect(wordTarget("  Jazzy ")).toBe("JAZZY");
    expect(wordPlayPath("crane")).toBe("/play?word=CRANE");
    for (const bad of [null, undefined, "", "hi", "TOOLONG", "12345", "CRA!E"]) {
      expect(wordTarget(bad), String(bad)).toBeNull();
    }
  });

  function mountGoHost(words: { word: string }[] = []) {
    const nav = vi.fn();
    const openSheet = vi.fn();
    const api = {
      state: { chainBacked: false, status: "ready", view: "today", words },
      nav,
      openSheet,
    } as unknown as GameApi;
    return { nav, openSheet, ...render(<GameCtx.Provider value={api}><GoHost /></GameCtx.Provider>) };
  }

  it("opens an offered word in LookupSheet on the Dictionary screen and strips ?word= from URL", () => {
    window.history.replaceState(null, "", "/play?word=crane&keep=1");
    const { nav, openSheet } = mountGoHost();
    expect(nav).toHaveBeenCalledWith("dictionary");
    expect(openSheet).toHaveBeenCalledWith({ kind: "lookup", word: "CRANE" });
    expect(window.location.search).toBe("?keep=1");
  });

  it("opens an owned word directly on its own word card sheet", () => {
    window.history.replaceState(null, "", "/play?word=CRANE");
    const { nav, openSheet } = mountGoHost([{ word: "CRANE" }]);
    expect(nav).toHaveBeenCalledWith("dictionary");
    expect(openSheet).toHaveBeenCalledWith({ kind: "word", word: "CRANE" });
  });

  it("drops held-back and invalid ?word= links silently", () => {
    hoisted.held = new Set(["BLAZE"]);
    window.history.replaceState(null, "", "/play?word=blaze");
    const a = mountGoHost();
    expect(a.nav).not.toHaveBeenCalled();
    expect(a.openSheet).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
    cleanup();

    window.history.replaceState(null, "", "/play?word=zzzzz");
    const b = mountGoHost();
    expect(b.nav).not.toHaveBeenCalled();
    expect(b.openSheet).not.toHaveBeenCalled();
  });

  it("waits for connected wallet words to finish loading before choosing WordSheet vs LookupSheet (Bugbot on #697)", () => {
    window.history.replaceState(null, "", "/play?word=CRANE");
    const nav = vi.fn();
    const openSheet = vi.fn();
    const loadingApi = {
      state: { chainBacked: true, status: "ready", wordsLoading: true, view: "today", words: [] },
      nav,
      openSheet,
    } as unknown as GameApi;
    const { rerender } = render(<GameCtx.Provider value={loadingApi}><GoHost /></GameCtx.Provider>);
    expect(nav).not.toHaveBeenCalled();
    expect(openSheet).not.toHaveBeenCalled();

    const loadedApi = {
      state: { chainBacked: true, status: "ready", wordsLoading: false, view: "today", words: [{ word: "CRANE" }] },
      nav,
      openSheet,
    } as unknown as GameApi;
    rerender(<GameCtx.Provider value={loadedApi}><GoHost /></GameCtx.Provider>);
    expect(nav).toHaveBeenCalledWith("dictionary");
    expect(openSheet).toHaveBeenCalledWith({ kind: "word", word: "CRANE" });
  });

  it("waits for sets to load before dropping a revealed set word deep link (Bugbot on #697)", () => {
    hoisted.held = new Set(["BLAZE"]);
    hoisted.setsKnown = false;
    hoisted.sets = [];
    window.history.replaceState(null, "", "/play?word=BLAZE");
    const nav = vi.fn();
    const openSheet = vi.fn();
    const api = {
      state: { chainBacked: false, status: "ready", view: "today", words: [] },
      nav,
      openSheet,
    } as unknown as GameApi;
    const { rerender } = render(<GameCtx.Provider value={api}><GoHost /></GameCtx.Provider>);
    expect(nav).not.toHaveBeenCalled();
    expect(openSheet).not.toHaveBeenCalled();

    hoisted.setsKnown = true;
    hoisted.sets = [{ kind: "revealed", words: [{ word: "BLAZE" }] }];
    rerender(<GameCtx.Provider value={api}><GoHost /></GameCtx.Provider>);
    expect(nav).toHaveBeenCalledWith("dictionary");
    expect(openSheet).toHaveBeenCalledWith({ kind: "lookup", word: "BLAZE" });
  });

  it("promotes an open deep-linked LookupSheet to WordSheet when wallet reconnect or linked wallets later add the word (Bugbot on #697)", () => {
    window.history.replaceState(null, "", "/play?word=CRANE");
    const nav = vi.fn();
    const openSheet = vi.fn();
    const makeApi = (over: Partial<{ status: string; sheet: unknown; words: { word: string }[] }>) =>
      ({
        state: {
          chainBacked: true,
          status: "no-wallet",
          wordsLoading: false,
          view: "today",
          sheet: null,
          words: [],
          ...over,
        },
        nav,
        openSheet,
      }) as unknown as GameApi;

    // 1. Cold start while wagmi is still disconnected: opens LookupSheet immediately
    const { rerender } = render(<GameCtx.Provider value={makeApi({})}><GoHost /></GameCtx.Provider>);
    expect(openSheet).toHaveBeenCalledWith({ kind: "lookup", word: "CRANE" });

    // 2. LookupSheet is now active; primary wallet connects without CRANE yet
    rerender(<GameCtx.Provider value={makeApi({ status: "ready", sheet: { kind: "lookup", word: "CRANE" }, words: [] })}><GoHost /></GameCtx.Provider>);
    expect(openSheet).toHaveBeenCalledTimes(1);

    // 3. Linked wallet joins the union bag with CRANE while LookupSheet is still open -> promotes to WordSheet
    rerender(
      <GameCtx.Provider value={makeApi({ status: "ready", sheet: { kind: "lookup", word: "CRANE" }, words: [{ word: "CRANE" }] })}>
        <GoHost />
      </GameCtx.Provider>,
    );
    expect(openSheet).toHaveBeenLastCalledWith({ kind: "word", word: "CRANE" });
  });

  it("stops watching for ownership promotion once the player closes the deep-linked LookupSheet", () => {
    window.history.replaceState(null, "", "/play?word=CRANE");
    const nav = vi.fn();
    const openSheet = vi.fn();
    const makeApi = (over: Partial<{ status: string; sheet: unknown; words: { word: string }[] }>) =>
      ({
        state: {
          chainBacked: true,
          status: "no-wallet",
          wordsLoading: false,
          view: "today",
          sheet: null,
          words: [],
          ...over,
        },
        nav,
        openSheet,
      }) as unknown as GameApi;

    const { rerender } = render(<GameCtx.Provider value={makeApi({})}><GoHost /></GameCtx.Provider>);
    expect(openSheet).toHaveBeenCalledTimes(1);

    // LookupSheet opens, then user closes it before wallet reconnects
    rerender(<GameCtx.Provider value={makeApi({ sheet: { kind: "lookup", word: "CRANE" } })}><GoHost /></GameCtx.Provider>);
    rerender(<GameCtx.Provider value={makeApi({ sheet: null })}><GoHost /></GameCtx.Provider>);

    // Wallet reconnects later with CRANE -> must NOT reopen WordSheet unprompted
    rerender(<GameCtx.Provider value={makeApi({ status: "ready", sheet: null, words: [{ word: "CRANE" }] })}><GoHost /></GameCtx.Provider>);
    expect(openSheet).toHaveBeenCalledTimes(1);
  });
});

describe("wordAvailability + server availability reader + API held-word guard", () => {
  it("lists deduplicated Grail letters rarest-first and formats short wallets", () => {
    expect(rareLettersIn("QUIZZ")).toEqual([
      { char: "q", supply: LETTER_SUPPLY_CAP.Q },
      { char: "z", supply: LETTER_SUPPLY_CAP.Z },
    ]);
    expect(rareLettersIn("CRANE")).toEqual([]);
    expect(shortWallet("0x1234567890abcdef1234567890abcdef12345678")).toBe("0x1234…5678");
  });

  it("returns null when undeployed or when Words.exists fails (never falsely unclaimed)", async () => {
    hoisted.suiteDeployed = false;
    expect(await readWordAvailability("CRANE")).toBeNull();

    hoisted.suiteDeployed = true;
    hoisted.readContract.mockRejectedValueOnce(new Error("rpc down"));
    expect(await readWordAvailability("CRANE")).toBeNull();
  });

  it("returns unclaimed when Words.exists is false, and owned with canonical collectorSlug + Market price when true", async () => {
    hoisted.readContract.mockResolvedValueOnce(false);
    expect(await readWordAvailability("CRANE")).toEqual({ state: "unclaimed" });

    const rawWallet = "0x00000000000000000000000000000000000000BB";
    const canonical = "0x00000000000000000000000000000000000000aa";
    hoisted.readContract.mockResolvedValueOnce(true);
    hoisted.worldSoon.mockResolvedValueOnce({
      accountOf: () => canonical,
      body: {
        owners: { JAZZY: rawWallet.toLowerCase() },
        numbers: { JAZZY: 9 },
        profiles: { [canonical]: { username: "mabel" } },
      },
    });
    hoisted.readWordBoard.mockResolvedValueOnce({
      listings: [{ word: "JAZZY", maker: rawWallet.toLowerCase(), priceWei: (3_500_000n * 10n ** 18n).toString() }],
    });
    expect(await readWordAvailability("JAZZY")).toEqual({
      state: "owned",
      ownerLabel: "@mabel",
      collectorSlug: canonical,
      number: 9,
      salePriceWord: 3_500_000,
    });
    // readWordBoard receives epoch seconds, not milliseconds
    const passedNow = hoisted.readWordBoard.mock.calls[0][0] as number;
    expect(passedNow).toBeGreaterThan(1_700_000_000);
    expect(passedNow).toBeLessThan(10_000_000_000);
  });

  it("batch reader skips individual failed multicall entries and never guesses", async () => {
    hoisted.multicall.mockResolvedValueOnce([
      { status: "success", result: false },
      { status: "failure", error: new Error("revert") },
    ]);
    const batch = await readWordAvailabilityBatch(["CRANE", "PIXEL"]);
    expect(batch).toEqual({ CRANE: { state: "unclaimed" } });
  });

  it("GET /api/dictionary/word?live=1 never reveals availability for held-back words", async () => {
    const heldWord = WORDS[0];
    const openWord = WORDS[1];
    hoisted.setsServing.mockResolvedValue({
      ok: true,
      held: new Set([heldWord]),
      book: { known: true, sets: [] },
    });

    const heldRes = await lookupWordRoute(new Request(`https://lexigotchi.fun/api/dictionary/word?w=${heldWord}&live=1`));
    const heldJson = await heldRes.json();
    expect(heldJson).toEqual({ ok: true, word: heldWord, status: "held" });
    expect(hoisted.readContract).not.toHaveBeenCalled();

    hoisted.readContract.mockResolvedValueOnce(false);
    const openRes = await lookupWordRoute(new Request(`https://lexigotchi.fun/api/dictionary/word?w=${openWord}&live=1`));
    const openJson = await openRes.json();
    expect(openJson).toMatchObject({ ok: true, word: openWord, status: "offered", availability: { state: "unclaimed" } });
  });
});
