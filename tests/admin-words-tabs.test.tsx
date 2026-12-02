/**
 * @vitest-environment jsdom
 *
 * The console's tabs take the word list from the gated route (decisions.md #111): the browser
 * carries none. The Supply tab shows the server's lists once they are in, says so while they load,
 * and offers the console's sign-in when the route refuses; it never shows a list of its own.
 * Counts only: no word is named here.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, cleanup } from "@testing-library/react";
import { MYTHICS, DOUBLED_ULTRA_RARES, Q_WORDS } from "@/lib/ranking";
import type { AdminWords } from "@/components/admin/useAdminWords";

const hook = vi.hoisted(() => ({
  words: null as AdminWords | null,
  refusal: null as { error: string; hint: string } | null,
  error: null as string | null,
}));
vi.mock("@/components/admin/useAdminWords", () => ({
  useAdminWords: () => ({
    words: hook.words,
    api: { refusal: hook.refusal, error: hook.error, canSignIn: true, signIn: () => {}, signingIn: false, signInError: null, address: null },
  }),
}));
// jsdom: no live route, and charts measure nothing
vi.stubGlobal("fetch", async () => new Response("{}", { status: 503 }));
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const { SupplyTab } = await import("@/components/admin/tabs/SupplyTab");

afterEach(() => {
  cleanup();
  Object.assign(hook, { words: null, refusal: null, error: null });
});

const loaded = (): AdminWords => ({
  words: [],
  isWord: () => false,
  categories: new Map(),
  mythics: [...MYTHICS],
  qWords: [...Q_WORDS],
  doubledUltraRares: [...DOUBLED_ULTRA_RARES],
});
/** The tab's own copy names a word or two (the apex crown): those aren't from a list. */
const COPY = readFileSync(join(__dirname, "../src/components/admin/tabs/SupplyTab.tsx"), "utf8");
/** How many of the given words, less any the copy names, the page shows as a chip of their own. */
const shown = (list: readonly string[]) =>
  list.filter((w) => !COPY.includes(w)).filter((w) => screen.queryAllByText(w, { exact: true }).length > 0).length;
const fromList = (list: readonly string[]) => list.filter((w) => !COPY.includes(w)).length;

describe("the Supply tab's word lists", () => {
  it("shows the server's lists once they are in", () => {
    hook.words = loaded();
    render(<SupplyTab />);
    expect(shown(MYTHICS)).toBe(fromList(MYTHICS));
    expect(fromList(MYTHICS)).toBeGreaterThan(40);
    expect(shown(DOUBLED_ULTRA_RARES)).toBe(fromList(DOUBLED_ULTRA_RARES));
    expect(screen.getByText(new RegExp(`${Q_WORDS.length} words contain a Q`))).toBeTruthy();
  });

  it("while they load: says so, and shows no word", () => {
    render(<SupplyTab />);
    expect(screen.getAllByText("Loading…").length).toBeGreaterThan(0);
    expect(shown(MYTHICS)).toBe(0);
  });

  it("refused: offers the console's sign-in, and shows no word", () => {
    hook.refusal = { error: "sign_in", hint: "Sign in with an operator wallet." };
    render(<SupplyTab />);
    expect(screen.getByText("Sign in to see this")).toBeTruthy();
    expect(shown(MYTHICS)).toBe(0);
  });
});
