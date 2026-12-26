// @vitest-environment jsdom
/**
 * Sprint C acquisition tests:
 * 1. Zero-wallet DemoEnvelope (`drawDemoPack`, tear/reveal/reset flow).
 * 2. SEO/AEO builders (`dictionaryJsonLd`, `dailyArchiveJsonLd`, `buildDailyRssXml`, `buildLlmsTxt`).
 * 3. Coinbase CDP Onramp JWT signer (`EdDSA` + `ES256`), URL allowlist, and `/api/onramp/session`.
 * 4. SSR `/dictionary`, `/daily`, `/daily/feed.xml`, and `/sitemap.xml` held-word & unknown-state guards.
 */
import { generateKeyPairSync, verify } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { WORDS } from "@/lib/dictionary";
import { HELD_DAY, HELD_DAY_SHORT } from "@/lib/sets/copy";
import { buildDailyRssXml, buildLlmsTxt, dailyArchiveJsonLd, dictionaryJsonLd } from "@/lib/seo";
import {
  buildCdpJwt,
  COINBASE_FUND_FALLBACK_URL,
  coinbaseFundFallbackUrl,
  isAllowedOnrampUrl,
} from "@/lib/onramp";
import { DemoEnvelope, drawDemoPack } from "@/components/landing/DemoEnvelope";

window.matchMedia = ((q: string) => ({
  matches: q.includes("prefers-reduced-motion"),
  media: q,
  addEventListener() {},
  removeEventListener() {},
})) as unknown as typeof window.matchMedia;

const hoisted = vi.hoisted(() => ({
  offeredKnown: true,
  held: new Set<string>(),
  world: null as {
    body: {
      ok: true;
      live: boolean;
      at?: number;
      owners?: Record<string, string>;
      numbers?: Record<string, number>;
      boards?: Record<string, { address: string }[]>;
      profiles?: Record<string, { username: string; pfpUrl: string | null }>;
      draws?: { day: number; word: string | null; winner?: string; amount?: number; rolled?: number; held?: true; drop?: string }[];
      bounty?: { period: number; theme: number; weights: Record<string, number>; players: number; pot: number | null };
    };
    accountOf: (a: string) => string;
  } | null,
  deployed: true,
  allowRate: true,
}));

vi.mock("@/lib/raritySoon", async (orig) => {
  const real = await orig<typeof import("@/lib/raritySoon")>();
  const { WORDS: ALL } = await import("@/lib/dictionary");
  return {
    ...real,
    offeredSoon: async () => (hoisted.offeredKnown ? new Set(ALL.filter((w) => !hoisted.held.has(w))) : null),
    collabSoon: async () => new Map(),
  };
});

vi.mock("@/lib/worldSnapshot", () => ({
  worldSoon: async () => hoisted.world,
  worldNow: async () => hoisted.world,
}));

vi.mock("@/lib/onchain/addresses", async (orig) => {
  const real = await orig<typeof import("@/lib/onchain/addresses")>();
  return {
    ...real,
    isSuiteDeployed: () => hoisted.deployed,
  };
});

vi.mock("@/lib/onchain/reads", async (orig) => {
  const real = await orig<typeof import("@/lib/onchain/reads")>();
  return {
    ...real,
    readFeeBuckets: async () => ({ jackpot: 12_500_000, bounty: 3_000_000, pool: 50_000_000 }),
  };
});

vi.mock("@/lib/ratelimit", () => ({
  allow: async () => hoisted.allowRate,
}));

const DictionaryPage = (await import("@/app/dictionary/page")).default;
const DailyArchivePage = (await import("@/app/daily/page")).default;
const { GET: dailyFeedGet } = await import("@/app/daily/feed.xml/route");
const sitemap = (await import("@/app/sitemap")).default;
const { GET: onrampGet, POST: onrampPost } = await import("@/app/api/onramp/session/route");

beforeEach(() => {
  hoisted.offeredKnown = true;
  hoisted.held = new Set();
  hoisted.world = null;
  hoisted.deployed = true;
  hoisted.allowRate = true;
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("DemoEnvelope zero-wallet pack trial", () => {
  it("draws 5 lowercase letters sorted common-to-rarest", () => {
    const seq = [0.01, 0.99, 0.5, 0.2, 0.8];
    let i = 0;
    const pulls = drawDemoPack(() => seq[i++ % seq.length]);
    expect(pulls).toHaveLength(5);
    for (let k = 1; k < pulls.length; k++) {
      expect(pulls[k].odds).toBeLessThanOrEqual(pulls[k - 1].odds);
    }
    expect(pulls.every((p) => /^[a-z]$/.test(p.char))).toBe(true);
  });

  it("starts sealed, stays sealed on a short cancelled drag, tears past threshold, and resets cleanly", () => {
    render(<DemoEnvelope />);
    const stripBtn = screen.getByRole("button", { name: "Pull red strip to tear open sample pack" });
    const tearBtn = screen.getByRole("button", { name: "Tear open sample pack" });
    expect(tearBtn).toBeTruthy();

    // Short cancelled drag (20px < 45% threshold) followed by browser click MUST stay sealed
    fireEvent.pointerDown(stripBtn, { pointerId: 1, clientX: 0 });
    fireEvent.pointerMove(stripBtn, { pointerId: 1, clientX: 20 });
    fireEvent.pointerUp(stripBtn, { pointerId: 1, clientX: 20 });
    fireEvent.click(stripBtn);
    expect(screen.queryByText(/Rarest pull:/)).toBeNull();

    // Drag past 72% tears immediately; after reset, a plain keyboard/assistive click still works
    fireEvent.pointerDown(stripBtn, { pointerId: 2, clientX: 0 });
    fireEvent.pointerMove(stripBtn, { pointerId: 2, clientX: 160 });
    expect(screen.getByText(/Rarest pull:/)).toBeTruthy();
    expect(screen.getByText(/Now pull your real five free letters/)).toBeTruthy();
    const againBtn = screen.getByRole("button", { name: "Tear another sample" });
    fireEvent.click(againBtn);
    const resealedStrip = screen.getByRole("button", { name: "Pull red strip to tear open sample pack" });
    fireEvent.click(resealedStrip);
    expect(screen.getByText(/Rarest pull:/)).toBeTruthy();
  });
});

describe("SEO, JSON-LD, RSS, and /llms.txt", () => {
  it("updates /llms.txt with /dictionary, /daily, RSS, and gasless onboarding without banned vocab", () => {
    const body = buildLlmsTxt();
    expect(body).toContain("/dictionary");
    expect(body).toContain("/daily");
    expect(body).toContain("/daily/feed.xml");
    expect(body).toContain("Smart wallets get gas covered on Base");
    expect(body).not.toContain("—");
    expect(body).not.toMatch(/\b(NFT|yield|fed|snack)\b/i);
  });

  it("builds valid CollectionPage JSON-LD for /dictionary and /daily without fabricating zero counts when unknown", () => {
    const dictKnown = dictionaryJsonLd({ totalOffered: 4060, totalOwned: 120 });
    expect(dictKnown["@graph"][0]["@type"]).toBe("CollectionPage");
    expect((dictKnown["@graph"][0] as { description: string }).description).toContain("120 currently owned");
    const dictUnknown = dictionaryJsonLd({ totalOffered: 4060, totalOwned: null });
    expect((dictUnknown["@graph"][0] as { description: string }).description).not.toContain("0 currently owned");

    const dailyKnown = dailyArchiveJsonLd({ drawCount: 14 });
    expect(dailyKnown["@graph"][0]["@type"]).toBe("CollectionPage");
    expect((dailyKnown["@graph"][0] as { description: string }).description).toContain("Archive of 14");
    const dailyUnknown = dailyArchiveJsonLd({ drawCount: null });
    expect((dailyUnknown["@graph"][0] as { description: string }).description).not.toContain("Archive of 0");
  });

  it("builds valid RSS 2.0 XML, escapes special chars, and never leaks held words", () => {
    const xml = buildDailyRssXml([
      {
        day: 20810,
        word: "CRANE",
        tier: "Common",
        winnerLabel: "A & B <player>",
        amountText: "10M",
        unit: "$WORD",
      },
      {
        day: 20809,
        word: "SECRET",
        held: true,
        rolledText: "8M",
        unit: "$WORD",
      },
      {
        day: 20808,
        word: null,
        rolledText: "6M",
        unit: "$WORD",
      },
    ]);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain("<rss version=\"2.0\"");
    expect(xml).toContain("A &amp; B &lt;player&gt;");
    expect(xml).toContain("https://lexigotchi.fun/s/CRANE");
    expect(xml).not.toContain("SECRET");
    expect(xml).not.toContain("Today’s secret word");
    expect(xml).toContain("The secret word for 2026-12-22 is part of an upcoming themed set.");
    expect(xml).toContain("That day’s secret word couldn’t be read.");
  });
});

describe("Coinbase CDP Onramp JWT & API route", () => {
  it("signs verifiable EdDSA and ES256 CDP JWTs with uris claim", () => {
    // Ed25519 (base64 32-byte raw seed)
    const ed = generateKeyPairSync("ed25519");
    const pkcs8 = ed.privateKey.export({ type: "pkcs8", format: "der" }) as Buffer;
    const rawSeedB64 = pkcs8.subarray(-32).toString("base64");
    const edJwt = buildCdpJwt({ keyId: "key-ed", keySecret: rawSeedB64, nowSec: 1_700_000_000 });
    const [h1, p1, s1] = edJwt.split(".");
    expect(JSON.parse(Buffer.from(h1, "base64url").toString())).toMatchObject({ alg: "EdDSA", kid: "key-ed" });
    expect(JSON.parse(Buffer.from(p1, "base64url").toString())).toMatchObject({
      iss: "cdp",
      sub: "key-ed",
      nbf: 1_700_000_000,
      exp: 1_700_000_120,
      uris: ["POST api.cdp.coinbase.com/platform/v2/onramp/sessions"],
    });
    expect(verify(null, Buffer.from(`${h1}.${p1}`), ed.publicKey, Buffer.from(s1, "base64url"))).toBe(true);

    // ECDSA P-256 (PEM)
    const ec = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const ecPem = ec.privateKey.export({ type: "sec1", format: "pem" }) as string;
    const ecJwt = buildCdpJwt({ keyId: "key-ec", keySecret: ecPem, nowSec: 1_700_000_000 });
    const [h2, p2, s2] = ecJwt.split(".");
    expect(JSON.parse(Buffer.from(h2, "base64url").toString())).toMatchObject({ alg: "ES256", kid: "key-ec" });
    expect(
      verify("sha256", Buffer.from(`${h2}.${p2}`), { key: ec.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s2, "base64url")),
    ).toBe(true);
  });

  it("allows only https://pay.coinbase.com onramp session URLs", () => {
    expect(isAllowedOnrampUrl("https://pay.coinbase.com/buy/select-asset?sessionToken=abc")).toBe(true);
    expect(isAllowedOnrampUrl("http://pay.coinbase.com/buy")).toBe(false);
    expect(isAllowedOnrampUrl("https://evil.example/pay.coinbase.com")).toBe(false);
    expect(isAllowedOnrampUrl("javascript:alert(1)")).toBe(false);
  });

  it("validates addresses, degrades cleanly when unconfigured, and mints sessions when configured", async () => {
    vi.stubEnv("CDP_API_KEY_ID", "");
    vi.stubEnv("CDP_API_KEY_SECRET", "");

    const capRes = await onrampGet();
    expect(await capRes.json()).toEqual({
      ok: true,
      configured: false,
      fallbackUrl: COINBASE_FUND_FALLBACK_URL,
    });

    const badAddr = await onrampPost(
      new Request("http://localhost/api/onramp/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: "not-an-address" }),
      }),
    );
    expect(badAddr.status).toBe(400);

    const unconfEth = await onrampPost(
      new Request("http://localhost/api/onramp/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: "0x00000000000000000000000000000000000000aa", asset: "ETH" }),
      }),
    );
    expect(unconfEth.status).toBe(503);
    expect((await unconfEth.json()).fallbackUrl).toBe(coinbaseFundFallbackUrl("ETH"));
    expect(coinbaseFundFallbackUrl("ETH")).not.toBe(coinbaseFundFallbackUrl("USDC"));

    // Configured happy path with mocked CDP response
    const ed = generateKeyPairSync("ed25519");
    const rawSeedB64 = (ed.privateKey.export({ type: "pkcs8", format: "der" }) as Buffer).subarray(-32).toString("base64");
    vi.stubEnv("CDP_API_KEY_ID", "test-key");
    vi.stubEnv("CDP_API_KEY_SECRET", rawSeedB64);

    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ session: { onrampUrl: "https://pay.coinbase.com/buy?sessionToken=tok123" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;
    try {
      const okRes = await onrampPost(
        new Request("http://localhost/api/onramp/session", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ address: "0x00000000000000000000000000000000000000aa", asset: "ETH", presetUsd: 25 }),
        }),
      );
      expect(okRes.status).toBe(200);
      expect(await okRes.json()).toEqual({
        ok: true,
        url: "https://pay.coinbase.com/buy?sessionToken=tok123",
      });
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe("SSR /dictionary, /daily, /daily/feed.xml, and /sitemap.xml", () => {
  it("/dictionary hides held words, refuses to guess when offered list is unread, and never marks unknown as Unclaimed", async () => {
    const heldWord = WORDS[0];
    hoisted.held = new Set([heldWord]);
    hoisted.world = null; // live ownership unread

    const htmlSearch = renderToStaticMarkup(await DictionaryPage({ searchParams: Promise.resolve({ q: heldWord }) }));
    expect(htmlSearch).toContain("No offered words match those filters.");
    expect(htmlSearch).not.toContain(`/s/${heldWord}`);
    expect(htmlSearch).not.toContain("Unclaimed right now");
    expect(htmlSearch).not.toContain("0 currently owned");

    const htmlLetter = renderToStaticMarkup(
      await DictionaryPage({ searchParams: Promise.resolve({ letter: heldWord[0] }) }),
    );
    expect(htmlLetter).not.toContain(heldWord);

    hoisted.offeredKnown = false;
    const htmlUnread = renderToStaticMarkup(await DictionaryPage({ searchParams: Promise.resolve({}) }));
    expect(htmlUnread).toContain("couldn’t be loaded just now");
  });

  it("/daily and /daily/feed.xml show revealed draws while redacting held-back days", async () => {
    const acct = "0x00000000000000000000000000000000000000aa";
    hoisted.world = {
      body: {
        ok: true,
        live: true,
        at: 1_700_000_000_000,
        owners: { CRANE: acct },
        profiles: { [acct]: { username: "alice", pfpUrl: null } },
        draws: [
          { day: 20810, word: "CRANE", winner: acct, amount: 5_000_000 },
          { day: 20809, word: null, held: true, rolled: 2_000_000 },
        ],
      },
      accountOf: (a) => a.toLowerCase(),
    };

    const html = renderToStaticMarkup(await DailyArchivePage());
    expect(html).toContain("CRANE");
    expect(html).toContain("alice");
    expect(html).toContain("/daily/feed.xml");
    expect(html).toContain(HELD_DAY_SHORT);

    const feedRes = await dailyFeedGet();
    expect(feedRes.status).toBe(200);
    expect(feedRes.headers.get("content-type")).toContain("application/rss+xml");
    const xml = await feedRes.text();
    expect(xml).toContain("CRANE");
    expect(xml).toContain("part of an upcoming themed set");
    expect(HELD_DAY.length).toBeGreaterThan(0);

    // Failed world read returns 503 with Cache-Control: no-store instead of caching an empty RSS feed
    hoisted.world = null;
    const failedFeed = await dailyFeedGet();
    expect(failedFeed.status).toBe(503);
    expect(failedFeed.headers.get("cache-control")).toBe("no-store");
  });

  it("/sitemap.xml lists /dictionary, /daily, claimed /s/ words, and active /c/ collector accounts", async () => {
    const acct = "0x00000000000000000000000000000000000000bb";
    hoisted.world = {
      body: {
        ok: true,
        live: true,
        at: 1_700_000_000_000,
        owners: { PIXEL: acct },
        boards: { words: [{ address: acct }] },
      },
      accountOf: (a) => a.toLowerCase(),
    };

    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls).toContain("https://lexigotchi.fun/dictionary");
    expect(urls).toContain("https://lexigotchi.fun/daily");
    expect(urls).toContain("https://lexigotchi.fun/s/PIXEL");
    expect(urls).toContain(`https://lexigotchi.fun/c/${acct}`);
  });
});
