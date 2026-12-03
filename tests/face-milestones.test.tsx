// @vitest-environment jsdom
/**
 * Card-face unlock milestones (decisions.md #117): celebrating 3, 5, and 10 words spelled inline in
 * CelebrateSheet, notifying in the Mailbox without nagging, and letting players try all 3 new faces
 * live on their own words in FaceMilestoneSheet.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FACE_MILESTONES, faceListText, milestoneAt, reachedMilestones } from "@/lib/scenes";
import { spellCountsBy, unionRespelt } from "@/lib/onchain/unionBag";
import { milestoneKey, milestoneTriedKey, newCount, pruneSeen, seenNow } from "@/components/game/inbox/inbox";
import type { Inbox } from "@/components/game/inbox/useInbox";
import type { NoteView } from "@/lib/inbox/notes";

window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
vi.mock("wagmi", () => ({ useAccount: () => ({ address: undefined }) }));
vi.mock("@/components/game/useWorld", () => ({ useWorld: () => ({ data: undefined }) }));
vi.mock("@/components/cards/useCardNumber", () => ({ useCardNumber: () => 42 }));
vi.mock("@/components/game/WordValue", () => ({ useCostToMake: () => null }));
vi.mock("@/components/game/useSets", () => ({ useSets: () => ({ collab: new Map(), setNameOf: () => undefined }) }));

const setSceneMock = vi.fn();
vi.mock("@/components/scenes/useWordScene", () => ({
  useWordScene: () => ({ scene: "stock", set: setSceneMock }),
  useSceneUnlock: () => ({ known: true, count: 3 }),
}));

const { GameCtx, reducer, seedState, useGame } = await import("@/components/game/state");
const { CelebrateSheet } = await import("@/components/game/sheets/CelebrateSheet");
const { FaceMilestoneSheet } = await import("@/components/game/sheets/FaceMilestoneSheet");
const { InboxList } = await import("@/components/game/inbox/InboxList");
type GameApi = ReturnType<typeof useGame>;
type Word = GameApi["state"]["words"][number];

const makeWord = (word: string, over: Partial<Word> = {}): Word =>
  ({
    word,
    tier: "Rare",
    upper: [false, false, false, false, false],
    staked: false,
    daysUnfed: 0,
    prestigeLevel: 0,
    prestigePity: 0,
    mine: true,
    ...over,
  }) as Word;

function fakeGame(over: { words?: Word[]; wordsSpelled?: number; wordsLoading?: boolean; respeltWords?: ReadonlySet<string> } = {}) {
  const openSheet = vi.fn();
  const closeSheet = vi.fn();
  const toast = vi.fn();
  const toggleStake = vi.fn();
  const api = {
    state: {
      chainBacked: false,
      status: "ready",
      words: over.words ?? [makeWord("CRANE"), makeWord("SPARK", { upper: [true, true, true, true, true] })],
      wordsSpelled: over.wordsSpelled ?? 3,
      wordsLoading: over.wordsLoading ?? false,
      respeltWords: over.respeltWords,
    },
    openSheet,
    closeSheet,
    toast,
    toggleStake,
    nav: vi.fn(),
  } as unknown as GameApi;
  return { api, openSheet, closeSheet, toast, toggleStake };
}

function wrap(api: GameApi, ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <GameCtx.Provider value={api}>{ui}</GameCtx.Provider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  setSceneMock.mockClear();
  window.localStorage.clear();
});

describe("card-face unlock milestone rules", () => {
  it("derives the 3, 5, and 10 word tiers directly from SCENE_WORDS", () => {
    expect(FACE_MILESTONES).toEqual([
      { words: 3, faces: ["stage", "bookshelf", "writersdesk"] },
      { words: 5, faces: ["bedtime", "spring", "winterhill"] },
      { words: 10, faces: ["trophy", "marquee", "telephonewire"] },
    ]);
    expect(milestoneAt(2)).toBeNull();
    expect(milestoneAt(3)?.faces).toEqual(["stage", "bookshelf", "writersdesk"]);
    expect(milestoneAt(4)).toBeNull();
    expect(milestoneAt(5)?.faces).toEqual(["bedtime", "spring", "winterhill"]);
    expect(milestoneAt(10)?.faces).toEqual(["trophy", "marquee", "telephonewire"]);
    expect(reachedMilestones(2)).toEqual([]);
    expect(reachedMilestones(5).map((m) => m.words)).toEqual([5, 3]);
    expect(reachedMilestones(12).map((m) => m.words)).toEqual([10, 5, 3]);
    expect(faceListText(["stage", "bookshelf", "writersdesk"])).toBe("Stage, Bookshelf, and Writer’s Desk");
  });

  it("detects dissolved-and-re-spelled words atomically across single and linked wallets and in practice state", () => {
    const W1 = "0x00000000000000000000000000000000000000a1";
    const W2 = "0x00000000000000000000000000000000000000a2";
    const claims = [
      { word: "CRANE", claimer: W1 },
      { word: "CRANE", claimer: W1 }, // dissolved and re-spelled on same wallet
      { word: "SPARK", claimer: W1 },
      { word: "SPARK", claimer: W2 }, // dissolved and re-spelled on linked wallet
      { word: "BLOOM", claimer: W2 }, // first-time spell
    ];
    const respelt = unionRespelt([
      { spellCounts: spellCountsBy(claims, W1) },
      { spellCounts: spellCountsBy(claims, W2) },
    ]);
    expect(respelt.has("CRANE")).toBe(true);
    expect(respelt.has("SPARK")).toBe(true);
    expect(respelt.has("BLOOM")).toBe(false);

    // Practice store marks a word in respeltWords only once re-claimed after dissolve
    const s0 = seedState();
    const s1 = reducer(s0, { t: "claim", word: "LEARN", cases: [false, false, false, false, false], fee: 0 });
    expect(s1.respeltWords?.has("LEARN")).toBeFalsy();
    const s2 = reducer(reducer(s1, { t: "dissolve", word: "LEARN" }), {
      t: "claim",
      word: "LEARN",
      cases: [false, false, false, false, false],
      fee: 0,
    });
    expect(s2.respeltWords?.has("LEARN")).toBe(true);
  });

  it("counts unread milestones on the mailbox badge, clears on open, and preserves seen keys while loading", () => {
    expect(newCount([], {}, [], [3])).toBe(1);
    const seen = seenNow([], [], [3]);
    expect(seen).toEqual({ [milestoneKey(3)]: 1 });
    expect(newCount([], seen, [], [3])).toBe(0);
    // Reaching 5 words adds +1 without re-badging 3
    expect(newCount([], seen, [], [5, 3])).toBe(1);
    // While words are still loading (milestones === null), pruneSeen never forgets seen/tried milestones
    const tried = { [milestoneKey(3)]: 1, [milestoneTriedKey(3)]: 1 };
    expect(pruneSeen(tried, [], () => false, [], null)).toBe(tried);
    expect(pruneSeen(tried, [], () => false, [], [3])).toBe(tried);
    expect(pruneSeen(tried, [], () => false, [], [])).toEqual({});
  });
});

describe("CelebrateSheet inline milestone strip", () => {
  it("shows the 3 newly unlocked faces when a first-time claim lands on 3, 5, or 10 words spelled, and opens FaceMilestoneSheet on click", () => {
    const g = fakeGame({ wordsSpelled: 3 });
    wrap(g.api, <CelebrateSheet word="CRANE" />);
    expect(screen.getByText("3 words spelled: 3 new card faces unlocked")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Stake it" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Bookshelf" }));
    expect(g.openSheet).toHaveBeenCalledWith({ kind: "faceMilestone", words: 3, word: "CRANE", face: "bookshelf" });
    fireEvent.click(screen.getByRole("button", { name: "Try them on CRANE" }));
    expect(g.openSheet).toHaveBeenLastCalledWith({ kind: "faceMilestone", words: 3, word: "CRANE" });
  });

  it("reveals the milestone strip reactively when the bag query settles after CelebrateSheet opens", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const loading = fakeGame({ wordsSpelled: 0, wordsLoading: true });
    const view = render(
      <QueryClientProvider client={qc}>
        <GameCtx.Provider value={loading.api}>
          <CelebrateSheet word="CRANE" />
        </GameCtx.Provider>
      </QueryClientProvider>,
    );
    expect(screen.queryByText(/new card faces unlocked/)).toBeNull();
    const settled = fakeGame({ wordsSpelled: 3, wordsLoading: false });
    view.rerender(
      <QueryClientProvider client={qc}>
        <GameCtx.Provider value={settled.api}>
          <CelebrateSheet word="CRANE" />
        </GameCtx.Provider>
      </QueryClientProvider>,
    );
    expect(screen.getByText("3 words spelled: 3 new card faces unlocked")).toBeTruthy();
  });

  it("stays quiet on re-spells at 3, on non-milestone totals (including after linked wallets load), and on bought words", () => {
    const g1 = fakeGame({ wordsSpelled: 3, respeltWords: new Set(["CRANE"]) });
    wrap(g1.api, <CelebrateSheet word="CRANE" />);
    expect(screen.queryByText(/new card faces unlocked/)).toBeNull();
    cleanup();
    const g2 = fakeGame({ wordsSpelled: 6 });
    wrap(g2.api, <CelebrateSheet word="CRANE" />);
    expect(screen.queryByText(/new card faces unlocked/)).toBeNull();
    cleanup();
    const g3 = fakeGame({ wordsSpelled: 3 });
    wrap(g3.api, <CelebrateSheet word="CRANE" bought={{ price: 5_000_000 }} />);
    expect(screen.queryByText(/new card faces unlocked/)).toBeNull();
  });
});

describe("Mailbox milestone notes (InboxList)", () => {
  const payday: NoteView = {
    id: 99,
    kind: "payday",
    face: null,
    title: "Payday arrived",
    body: "Your staked words earned $WORD.",
    go: null,
    at: "2026-12-02T12:00:00.000Z",
  };

  function makeInbox(over: Partial<Inbox> = {}): Inbox {
    return {
      todos: [],
      notes: [payday],
      milestones: reachedMilestones(3),
      unread: new Set(),
      unreadMilestones: new Set([3]),
      opened: new Set(),
      triedMilestones: new Set(),
      markOpened: vi.fn(),
      markMilestoneTried: vi.fn(),
      count: 1,
      markSeen: vi.fn(),
      reloadNotes: vi.fn(),
      ...over,
    };
  }

  it("places an unread milestone above recent notes with Try them, and settles seen milestones below recent notes", () => {
    const g = fakeGame();
    const inbox = makeInbox();
    const onDone = vi.fn();
    const view = wrap(g.api, <InboxList inbox={inbox} fresh={new Set()} freshMilestones={new Set([3])} onDone={onDone} />);
    const itemsUnread = [...view.container.querySelectorAll("section[aria-label='Notes'] li")].map((li) => li.textContent ?? "");
    expect(itemsUnread[0]).toContain("3 new card faces unlocked");
    expect(itemsUnread[1]).toContain("Payday arrived");
    fireEvent.click(screen.getByRole("button", { name: "Try them" }));
    expect(inbox.markMilestoneTried).toHaveBeenCalledWith(3);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(g.openSheet).toHaveBeenCalledWith({ kind: "faceMilestone", words: 3 });

    cleanup();
    const seenInbox = makeInbox({ unreadMilestones: new Set(), triedMilestones: new Set([3]) });
    const viewSeen = wrap(g.api, <InboxList inbox={seenInbox} fresh={new Set()} freshMilestones={new Set()} onDone={vi.fn()} />);
    const itemsSeen = [...viewSeen.container.querySelectorAll("section[aria-label='Notes'] li")].map((li) => li.textContent ?? "");
    expect(itemsSeen[0]).toContain("Payday arrived");
    expect(itemsSeen[1]).toContain("3 new card faces unlocked");
    expect(screen.getByRole("button", { name: "See them" })).toBeTruthy();
  });
});

describe("FaceMilestoneSheet (3-Face Try-On)", () => {
  it("lets the player flip through all 3 faces, switch words, and equip one in a tap", () => {
    const g = fakeGame({ wordsSpelled: 5 });
    wrap(g.api, <FaceMilestoneSheet words={5} word="CRANE" face="spring" />);
    expect(screen.getByText("5 words spelled!")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Put Spring on CRANE" })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Winter Hill" }));
    fireEvent.click(screen.getByRole("radio", { name: "SPARK" }));
    fireEvent.click(screen.getByRole("button", { name: "Put Winter Hill on SPARK" }));
    expect(setSceneMock).toHaveBeenCalledWith("winterhill");
    expect(g.closeSheet).toHaveBeenCalledTimes(1);
    expect(g.toast).toHaveBeenCalledWith("Winter Hill is now on SPARK.", "good");
  });

  it("still previews all 3 faces gracefully when the player holds no words right now", () => {
    const g = fakeGame({ words: [], wordsSpelled: 3 });
    wrap(g.api, <FaceMilestoneSheet words={3} />);
    expect(screen.getByText("3 words spelled!")).toBeTruthy();
    expect(screen.getByText(/All 3 card faces stay unlocked for good/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
  });
});
