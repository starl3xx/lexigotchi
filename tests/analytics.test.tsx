// @vitest-environment jsdom
/**
 * Visit counts (lib/analytics, decisions.md #140): what is sent, what never is, and that a count can
 * never get in the way of the game. The exact fields are held here because /privacy lists them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { COUNTED_HOST, countedReferrer, countedUrl, TELEMETRYDECK_ENDPOINT } from "@/lib/analytics";

const WALLET = "0x00000000000000000000000000000000000000aA";
/** Has a Farcaster host answered? It can happen after the first count. */
const inHost = { now: false };
const src = (p: string) => readFileSync(p, "utf8");

/** A fresh copy of the module (it remembers which pages it counted), on a site of our choosing. */
async function on(host: string, search = "", referrer = "") {
  vi.resetModules();
  vi.stubGlobal("location", { hostname: host, search });
  vi.spyOn(document, "referrer", "get").mockReturnValue(referrer);
  vi.doMock("@/lib/miniAppHost", () => ({ hostAnswered: () => inHost.now }));
  return import("@/lib/analytics");
}

let posted: Array<{ url: string; init: RequestInit; body: Record<string, unknown> }>;
beforeEach(() => {
  inHost.now = false;
  posted = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init: RequestInit) => {
      posted.push({ url, init, body: JSON.parse(String(init.body)) });
      return Promise.resolve(new Response("OK"));
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("what a visit says", () => {
  it("sends exactly these fields, once a page", async () => {
    const a = await on(COUNTED_HOST, "?utm_source=x&scene=space", "https://t.co/abc?d=1");
    a.countPage("/s");
    a.countPage("/s");
    expect(posted).toHaveLength(1);
    expect(posted[0].url).toBe(TELEMETRYDECK_ENDPOINT);
    expect(posted[0].body).toEqual({
      appID: a.TELEMETRYDECK_APP_ID,
      url: "https://lexigotchi.fun/s?utm_source=x",
      referrer: "https://t.co/",
      locale: navigator.language,
      "Lexigotchi.surface": "web",
    });
    expect(posted[0].init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
  });

  it("drops every other part of the address, and any tag that could name a person", () => {
    const bad = `?link=SECRET&wallet=${WALLET}&utm_source=${WALLET}&utm_medium=me@example.com&utm_campaign=launch-1`;
    expect(countedUrl("/play", bad)).toBe("https://lexigotchi.fun/play?utm_campaign=launch-1");
  });

  it("names the linking site alone, and never our own pages", () => {
    expect(countedReferrer("https://example.com/u/someone?q=1")).toBe("https://example.com/");
    expect(countedReferrer("https://lexigotchi.fun/collab/a-partner")).toBe("");
    expect(countedReferrer("")).toBe("");
    expect(countedReferrer("android-app://com.example/")).toBe("");
  });
});

describe("what a step says", () => {
  it("sends the step, its one fixed value, and where the game runs", async () => {
    const a = await on(COUNTED_HOST);
    a.countPage("/play");
    inHost.now = true; // a slow host, after the first count
    a.countStep("packBought", { pack: "paid" });
    expect(posted[1].body).toEqual({
      appID: a.TELEMETRYDECK_APP_ID,
      type: "Lexigotchi.packBought",
      url: "https://lexigotchi.fun/play",
      "Lexigotchi.surface": "farcaster",
      "Lexigotchi.pack": "paid",
    });
  });
});

describe("it never gets in the way", () => {
  it("sends nothing from a preview, a local server, or a look-alike", async () => {
    for (const host of ["localhost", "lexigotchi-git-x.vercel.app", "lexigotchi.fun.example.com"]) {
      const a = await on(host);
      a.countPage("/play");
      a.countStep("packStarted", { pack: "free" });
    }
    expect(posted).toEqual([]);
  });

  it("swallows a refused request and a browser that throws", async () => {
    const a = await on(COUNTED_HOST);
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("blocked"))));
    expect(() => a.countStep("packBought", { pack: "paid" })).not.toThrow();
    vi.stubGlobal("fetch", () => {
      throw new Error("no fetch");
    });
    expect(() => a.countStep("packBought", { pack: "paid" })).not.toThrow();
    await Promise.resolve();
  });

  it("counts a later step only where it has succeeded", () => {
    const game = src("src/components/game/ChainGameProvider.tsx");
    expect(game).toContain('if (staking && landed) countStep("wordStaked", { others });');
    expect(game).toMatch(/if \(landed\) \{\s+countStep\("wordSpelled", \{ first \}\);/);
    // A read that hasn't come back is "unknown", never a first word.
    expect(game).toContain('const first = wordsQ.data ? (wordsQ.data.spelled === 0 ? "yes" : "no") : "unknown";');
    expect(src("src/components/game/GameApp.tsx")).toMatch(/if \(x === "linked"\) \{[\s\S]{0,500}countStep\("accountProved", \{ account: "x" \}\)/);
    expect(src("src/components/game/useProfile.ts")).toContain('if (!r.error) countStep("remindersOn", { by: "email" });');
  });

  it("is never awaited", () => {
    expect(src("src/components/game/ChainGameProvider.tsx")).not.toMatch(/await countStep/);
  });
});

describe("the promises around it", () => {
  it("loads no script of TelemetryDeck's, and writes nothing in the browser", () => {
    const file = src("src/lib/analytics.ts");
    expect(file).not.toMatch(/createElement|setItem|document\.cookie/);
    expect(src("package.json")).not.toContain("telemetrydeck");
  });

  it("/privacy names TelemetryDeck and each step", () => {
    const page = src("src/app/privacy/page.tsx").replace(/\s+/g, " ");
    for (const said of [
      "<Lead>TelemetryDeck</Lead>",
      "opening the list of wallets, connecting a wallet (and whether this browser has connected it before), starting a pack, getting one, signing in with Farcaster, linking X, spelling a word (and whether it was your first), staking one (and whether you had others staked), and turning on reminders (and which kind)",
      "never includes your wallet address, your Farcaster ID, your name, or your email",
    ])
      expect(page).toContain(said);
  });
});
