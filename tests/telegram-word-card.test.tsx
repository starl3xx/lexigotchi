// @vitest-environment jsdom
/**
 * The console's card for the bot's $WORD posts (components/admin/tabs/TelegramWordAlerts): what
 * it shows, that it saves only checked and changed settings, and that it says so when the
 * migration is owed. The route (/api/admin/telegram/word) is faked at the console's API hook.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { TelegramWordState } from "@/app/api/admin/telegram/word/route";

const api = vi.hoisted(() => ({
  data: null as unknown,
  sent: [] as unknown[],
  reloads: 0,
  answer: { ok: true } as { ok: boolean; error?: string },
}));
vi.mock("@/components/admin/useAdminApi", () => ({
  useAdminApi: () => ({
    data: api.data,
    error: null,
    refusal: null,
    send: async (_to: string, body: unknown) => {
      api.sent.push(body);
      return api.answer;
    },
    reload: () => {
      api.reloads++;
    },
  }),
}));

const DEFAULTS = { moves: true, movePct: 10, holdMinutes: 10, perDay: 3, bigBuys: true, bigBuyUsd: 250, buysPerDay: 5 };
const ready = (over: Partial<TelegramWordState> = {}): TelegramWordState => ({
  ok: true,
  ready: true,
  settings: DEFAULTS,
  saved: null,
  watch: { at: "2026-11-29T21:00:00.000Z", change: 0.042, postsToday: 1 },
  buys: { at: "2026-11-29T21:05:00.000Z", postsToday: 2 },
  unread: { watch: false, buys: false },
  ...over,
});

// The card's module is loaded once, before the tests, with time to spare: loaded cold inside the
// first test under the full suite's load it took over 6 s, past the 5 s a test gets, and its late
// render leaked into the next test.
let TelegramWordAlerts: typeof import("@/components/admin/tabs/TelegramWordAlerts").TelegramWordAlerts;
beforeAll(async () => {
  ({ TelegramWordAlerts } = await import("@/components/admin/tabs/TelegramWordAlerts"));
}, 60_000);

beforeEach(() => {
  api.sent = [];
  api.reloads = 0;
  api.answer = { ok: true };
});
afterEach(cleanup);

function show(data: TelegramWordState) {
  api.data = data;
  render(<TelegramWordAlerts />);
}

describe("the $WORD posts card", () => {
  it("shows what the bot watches and the settings it follows", async () => {
    show(ready());
    expect(screen.getByText("+4.2%")).toBeTruthy();
    expect(screen.getByText("1 of 3")).toBeTruthy();
    expect(screen.getByText("2 of 5")).toBeTruthy(); // big-buy posts today
    expect((screen.getByLabelText(/A big buy is at least/) as HTMLInputElement).value).toBe("250");
    expect((screen.getByLabelText(/Move \(percent\)/) as HTMLInputElement).value).toBe("10");
    expect(screen.getByText("Nobody has saved these yet: they are the defaults.")).toBeTruthy();
  });

  it("saves only a change, and only once it checks out", async () => {
    show(ready());
    const save = screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true); // nothing changed
    fireEvent.change(screen.getByLabelText(/Move \(percent\)/), { target: { value: "2" } });
    expect(save.disabled).toBe(true);
    expect(screen.getByText("The move must be a whole number from 3 to 50.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Move \(percent\)/), { target: { value: "15" } });
    expect(save.disabled).toBe(false);
    await act(async () => {
      fireEvent.click(save);
    });
    expect(api.sent).toEqual([{ settings: { ...DEFAULTS, movePct: 15 } }]);
    fireEvent.change(screen.getByLabelText(/A big buy is at least/), { target: { value: "10" } });
    expect(screen.getByText("A big buy must be a whole number from 25 to 100,000.")).toBeTruthy();
    expect(api.reloads).toBe(1);
    expect(screen.getByText(/Saved\. The bot follows it from its next run/)).toBeTruthy();
  });

  it("says a refused save in the route's words", async () => {
    api.answer = { ok: false, error: "The settings couldn’t be saved. Try again." };
    show(ready());
    fireEvent.click(screen.getByRole("button", { name: /Post when \$WORD moves/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(api.sent).toEqual([{ settings: { ...DEFAULTS, moves: false } }]);
    expect(screen.getByText("Not saved: The settings couldn’t be saved. Try again.")).toBeTruthy();
  });

  it("says the migration is owed, and offers no form, before 0026 runs", async () => {
    show(ready({ ready: "no_table", watch: null }));
    expect(screen.getByText(/Migration 0026 \(app_values\) hasn’t run/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("says when $WORD couldn't be read, never a made-up move", async () => {
    show(ready({ watch: { at: "2026-11-29T21:00:00.000Z", change: null, postsToday: 0 } }));
    expect(screen.getByText("couldn’t be read")).toBeTruthy();
  });

  it("says the bot's memory couldn't be read, never that it starts on its next run", async () => {
    show(ready({ watch: null, buys: null, unread: { watch: true, buys: true } }));
    expect(screen.getByText(/Couldn’t read what the bot remembers/)).toBeTruthy();
    expect(screen.getByText(/Couldn’t read where the bot stopped reading big buys/)).toBeTruthy();
    expect(screen.queryByText(/starts watching \$WORD on its next run/)).toBeNull();
  });

  it("says a first run is still to come when the memory is simply empty", async () => {
    show(ready({ watch: null, buys: null }));
    expect(screen.getByText(/starts watching \$WORD on its next run/)).toBeTruthy();
  });
});
