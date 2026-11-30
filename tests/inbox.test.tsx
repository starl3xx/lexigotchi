// @vitest-environment jsdom
/**
 * The mailbox (decisions.md #77): what waits for the player, what counts as new (C-A), and the
 * button's count (B-A, M-B). The owner, 2026-11-28: "a mailbox, where users can receive
 * notifications, like in-game actions that they need to do ... with an alert and a number badge".
 */
import { describe, expect, it, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { cleanup, render } from "@testing-library/react";
import type { OwnedWord } from "@/components/game/state";
import { countLabel, heldBy, newCount, newIn, parseSeen, pruneSeen, seenKey, seenNow, todoText, todosOf, utcDay, type TodoInput } from "@/components/game/inbox/inbox";
import { InboxButton } from "@/components/game/inbox/InboxButton";

afterEach(cleanup);

const w = (word: string, over: Partial<OwnedWord> = {}): OwnedWord =>
  ({ word, tier: "Common", upper: 0, staked: true, daysUnfed: 0, prestigeLevel: 0, prestigePity: 0, mine: true, ...over }) as OwnedWord;

const base: TodoInput = { known: true, mail: 0, daily: false, day: "2026-11-28", words: [], unfinished: new Set(), shares: 0 };

describe("what waits", () => {
  it("is nothing known while the game is loading: no list, no count, never 0", () => {
    expect(todosOf({ ...base, known: false, mail: 3 })).toBeNull();
    expect(newCount(null, {})).toBeNull();
    // and nothing is counted until this browser's record has been read
    expect(newCount(todosOf({ ...base, mail: 3 }), null)).toBeNull();
  });

  it("is an empty list when nothing waits", () => {
    expect(todosOf(base)).toEqual([]);
    expect(newCount([], {})).toBe(0);
  });

  it("lists mail, today's letter, words to wake, an unfinished try, and shares, in that order", () => {
    const todos = todosOf({
      ...base,
      mail: 2,
      daily: true,
      words: [w("CRANE", { daysUnfed: 1 }), w("VIVID", { daysUnfed: 4 }), w("TEASE")],
      unfinished: new Set(["VIVID"]),
      shares: 3,
    })!;
    expect(todos.map((t) => t.kind)).toEqual(["mail", "daily", "wake", "ascend", "collect"]);
    const wake = todos[2];
    // asleep first; an awake word is not in it
    expect(wake.words).toEqual(["VIVID", "CRANE"]);
    expect(wake.asleep).toEqual(["VIVID"]);
    expect(wake.sleepy).toEqual(["CRANE"]);
  });

  it("wakes exactly the words Wake all wakes: never an unstaked word, an awake one, or another wallet's", () => {
    const todos = todosOf({ ...base, words: [w("CRANE", { daysUnfed: 1, staked: false }), w("SPOON", { daysUnfed: 4, mine: false }), w("MOTEL", { daysUnfed: 4, mine: false, care: true })] })!;
    expect(todos.map((t) => t.words)).toEqual([["MOTEL"]]);
  });

  it("leaves today's letter out while that isn't known (null), and says it once it is", () => {
    expect(todosOf({ ...base, daily: null })).toEqual([]);
    expect(todosOf({ ...base, daily: true })![0].key).toBe("daily:2026-11-28");
  });
});

describe("what is new (C-A: only what came since the mailbox was last opened)", () => {
  const now = todosOf({ ...base, mail: 1, daily: true, words: [w("VIVID", { daysUnfed: 4 })] })!;

  it("everything is new the first time", () => {
    expect(newCount(now, {})).toBe(3);
  });

  it("opening the mailbox clears the count, and the list stays", () => {
    const seen = seenNow(now);
    expect(newCount(now, seen)).toBe(0);
    expect(now).toHaveLength(3);
  });

  it("more mail is new by how many pieces came", () => {
    const seen = seenNow(now);
    expect(newCount(todosOf({ ...base, mail: 3, daily: true, words: [w("VIVID", { daysUnfed: 4 })] }), seen)).toBe(2);
  });

  it("a mail opened since is not new (the count never goes negative)", () => {
    const seen = seenNow(todosOf({ ...base, mail: 3 })!);
    expect(newCount(todosOf({ ...base, mail: 1 }), seen)).toBe(0);
  });

  it("tomorrow's letter is new", () => {
    const seen = seenNow(now);
    expect(newCount(todosOf({ ...base, mail: 1, daily: true, day: "2026-11-29", words: [w("VIVID", { daysUnfed: 4 })] }), seen)).toBe(1);
  });

  it("multiple sleepy or asleep words count as a single notification, even as the number climbs", () => {
    const five = ["ABODE", "ACORN", "BLAZE", "CRANE", "TEASE"].map((x) => w(x, { daysUnfed: 1 }));
    const todos = todosOf({ ...base, words: five })!;
    expect(newIn(todos[0], {})).toBe(1);
    expect(newCount(todos, {})).toBe(1);

    // climbing from 5 to 7 tired words before opening is still 1 notification
    const seven = [...five, w("VIVID", { daysUnfed: 1 }), w("MOTEL", { daysUnfed: 4 })];
    expect(newCount(todosOf({ ...base, words: seven }), {})).toBe(1);

    // opening clears the badge; another word getting sleepy or falling asleep brings back 1 (not 2)
    const sleepy = todosOf({ ...base, words: [w("CRANE", { daysUnfed: 1 }), w("VIVID", { daysUnfed: 4 })] })!;
    const seen = seenNow(sleepy);
    expect(newCount(sleepy, seen)).toBe(0);
    const later = todosOf({ ...base, words: [w("CRANE", { daysUnfed: 4 }), w("VIVID", { daysUnfed: 4 }), w("TEASE", { daysUnfed: 1 })] })!;
    expect(newIn(later[0], seen)).toBe(1); // CRANE now asleep + TEASE now sleepy -> still one wake notification
  });

  it("mail opened elsewhere is forgotten, so the next piece is new (the record follows the list, not only the opening)", () => {
    let seen = seenNow(todosOf({ ...base, mail: 2 })!);
    seen = pruneSeen(seen, todosOf({ ...base, mail: 0 })!); // both opened from Today
    expect(newCount(todosOf({ ...base, mail: 1 }), seen)).toBe(1);
    // and one of two opened elsewhere: the third that comes is new by one
    seen = pruneSeen(seenNow(todosOf({ ...base, mail: 2 })!), todosOf({ ...base, mail: 1 })!);
    expect(newCount(todosOf({ ...base, mail: 2 }), seen)).toBe(1);
  });

  it("a word woken elsewhere and asleep again days later is new again", () => {
    let seen = seenNow(todosOf({ ...base, words: [w("VIVID", { daysUnfed: 4 })] })!);
    seen = pruneSeen(seen, todosOf({ ...base, words: [w("VIVID", { daysUnfed: 0 })] })!); // woken on its card
    expect(newCount(todosOf({ ...base, words: [w("VIVID", { daysUnfed: 4 })] }), seen)).toBe(1);
  });

  it("a source still loading is left alone: read as none, it would be new again on every load (Bugbot on #371)", () => {
    const loaded = { ...base, mail: 1, shares: 2, daily: true };
    const seen = seenNow(todosOf(loaded)!);
    // the page loads again: the words are known, but the waiting packs, the shares, and the letter aren't yet
    const loading = { ...base, mail: null, shares: null, daily: null };
    expect(todosOf(loading)).toEqual([]);
    const held = pruneSeen(seen, todosOf(loading)!, heldBy(loading));
    expect(held).toBe(seen);
    // and once they arrive as they were, nothing is new
    expect(newCount(todosOf(loaded), held)).toBe(0);
    // without holding them, they would have counted again
    expect(newCount(todosOf(loaded), pruneSeen(seen, todosOf(loading)!))).toBe(4);
  });

  it("holds only the keys of the sources still loading", () => {
    const held = heldBy({ mail: null, shares: 3, daily: true });
    expect(held("mail")).toBe(true);
    expect(held("collect")).toBe(false);
    expect(held("daily:2026-11-28")).toBe(false);
    expect(heldBy({ mail: 0, shares: null, daily: null })("daily:2026-11-28")).toBe(true);
  });

  it("pruning changes nothing (the same record) while the list still holds everything seen", () => {
    const todos = todosOf({ ...base, mail: 2, words: [w("VIVID", { daysUnfed: 4 })] })!;
    const seen = seenNow(todos);
    expect(pruneSeen(seen, todos)).toBe(seen);
    expect(pruneSeen(seen, todosOf({ ...base, mail: 3, words: [w("VIVID", { daysUnfed: 4 })] })!)).toBe(seen);
  });

  it("the record holds only what is in the list now, so it stays small", () => {
    const seen = seenNow(todosOf({ ...base, mail: 2, words: [w("VIVID", { daysUnfed: 4 })] })!);
    expect(seen).toEqual({ mail: 2, "wake:asleep:VIVID": 1 });
  });

  it("a stored record that isn't a map of whole counts is nothing seen", () => {
    expect(parseSeen(null)).toEqual({});
    expect(parseSeen("not json")).toEqual({});
    expect(parseSeen("[1,2]")).toEqual({});
    expect(parseSeen('{"mail":2,"bad":-1,"x":"y","half":1.5}')).toEqual({ mail: 2 });
  });

  it("is kept by network and by wallet, and the practice game has its own", () => {
    expect(seenKey(84532, "0xABC")).toBe("lexi-inbox-seen:84532:0xabc");
    expect(seenKey(8453, null)).toBe("lexi-inbox-seen:8453:practice");
    expect(utcDay(Date.UTC(2026, 10, 28, 23, 59))).toBe("2026-11-28");
  });
});

describe("what each one says (the house words: asleep, sleepy, wake; never fed or post)", () => {
  const text = (input: Partial<TodoInput>) => todosOf({ ...base, ...input })!.map(todoText);

  it("mail, one piece or more", () => {
    expect(text({ mail: 1 })[0].title).toBe("Your mail is waiting");
    expect(text({ mail: 3 })[0].title).toBe("3 pieces of mail are waiting");
  });

  it("words to wake, asleep and sleepy", () => {
    expect(text({ words: [w("VIVID", { daysUnfed: 4 })] })[0].title).toBe("VIVID is asleep");
    expect(text({ words: [w("VIVID", { daysUnfed: 4 }), w("MOTEL", { daysUnfed: 5 })] })[0].title).toBe("VIVID and MOTEL are asleep");
    expect(text({ words: [w("CRANE", { daysUnfed: 1 })] })[0].title).toBe("CRANE is sleepy");
    expect(text({ words: [w("VIVID", { daysUnfed: 4 }), w("CRANE", { daysUnfed: 1 })] })[0].title).toBe("VIVID is asleep, and CRANE is sleepy");
    const many = ["ABODE", "ACORN", "BLAZE", "CRANE"].map((x) => w(x, { daysUnfed: 4 }));
    expect(text({ words: many })[0].title).toBe("4 words are asleep");
  });

  it("an unfinished try and shares", () => {
    expect(text({ unfinished: new Set(["VIVID"]) })[0].title).toBe("VIVID’s ascension try isn’t finished");
    expect(text({ shares: 2 })[0].title).toBe("2 shares of your earnings are waiting");
  });

  it("uses none of the old care words", () => {
    const all = text({ mail: 2, daily: true, words: [w("VIVID", { daysUnfed: 4 }), w("CRANE", { daysUnfed: 1 })], unfinished: new Set(["VIVID"]), shares: 1 });
    for (const t of all) expect(`${t.title} ${t.sub}`).not.toMatch(/\b(feed|fed|snack|hungry|peckish|post)\b/i);
  });
});

describe("the button", () => {
  it("shows no count while it isn't known, and none for nothing new", () => {
    const unknown = render(<InboxButton count={null} open={false} onClick={() => {}} />);
    expect(unknown.getByRole("button").getAttribute("aria-label")).toBe("Your mail");
    expect(unknown.container.textContent).toBe("");
    cleanup();
    const none = render(<InboxButton count={0} open={false} onClick={() => {}} />);
    expect(none.container.textContent).toBe("");
    expect(none.container.querySelector(".ib-flag.is-up")).toBeNull();
  });

  it("counts what is new in ink with a paper figure, and its flag stands up", () => {
    const r = render(<InboxButton count={3} open={false} onClick={() => {}} />);
    expect(r.getByRole("button").getAttribute("aria-label")).toBe("Your mail: 3 new");
    const badge = r.container.querySelector("span.fig")!;
    expect(badge.textContent).toBe("3");
    expect(badge.className).toContain("bg-ink");
    expect(badge.className).toContain("text-paper");
    expect(badge.className).not.toMatch(/candy/);
    expect(r.container.querySelector(".ib-flag.is-up")).not.toBeNull();
  });

  it("says 9+ past nine", () => {
    expect(countLabel(9)).toBe("9");
    expect(countLabel(12)).toBe("9+");
  });

  it("moves only when something arrives, only where motion is welcome, and never loops", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const at = css.indexOf("@media (prefers-reduced-motion: no-preference) {\n  /* the mailbox's flag");
    expect(at).toBeGreaterThan(0);
    // the flag's movement is inside the no-preference block
    const block = css.slice(at, css.indexOf("\n}", at));
    expect(block).toContain(".ib-flag {\n    transition: transform 420ms var(--ease-hop);");
    expect(block).toContain(".ib-arrive .ib-flag.is-up {\n    animation: ib-wave 560ms var(--ease-hop);");
    // and nowhere else
    expect(css.match(/\.ib-[\w-]+[^{]*\{[^}]*(transition|animation)/g)?.length).toBe(2);
    expect(css).not.toMatch(/ib-wave[^;]*infinite/);
  });
});
