import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { HOW_IT_WORKS, pct } from "@/lib/howItWorks";
import { DEFAULT_PARAMS } from "@/lib/params";
import { WORD_COUNT } from "@/lib/dictionary";
import { LAUNCH_HELD } from "@/lib/launchCounts";
import { metadata } from "@/app/page";

/**
 * The landing page at `/` and the copy it shares with the in-game onboarding.
 *
 * Two silent failures are guarded here. Copy that types a number goes stale the day a param moves,
 * and nothing looks broken. And a wallet import on the landing page would put the whole wagmi /
 * RainbowKit stack on the first load of every visitor who only came to read.
 */

const ROOT = resolve(__dirname, "..");

describe("how-it-works copy", () => {
  it("states the roll odds the economy uses, and the words claimable at launch (decisions.md #97)", () => {
    const text = HOW_IT_WORKS.map((s) => s.body).join(" ");
    expect(text).toContain(`odds start at ${pct(DEFAULT_PARAMS.roll.baseSuccess)}`);
    expect(text).toContain(`launches with ${(WORD_COUNT - LAUNCH_HELD).toLocaleString("en-US")} claimable words`);
  });

  it("is four numbered steps, in order", () => {
    expect(HOW_IT_WORKS.map((s) => s.n)).toEqual([1, 2, 3, 4]);
  });
});

describe("landing page", () => {
  const files = [
    resolve(ROOT, "src/app/page.tsx"),
    ...readdirSync(resolve(ROOT, "src/components/landing")).map((f) => resolve(ROOT, "src/components/landing", f)),
  ];

  it("imports no wallet code", () => {
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/from ["'](wagmi|@rainbow-me\/|@neynar\/react|@farcaster\/miniapp)/);
      expect(src, f).not.toMatch(/components\/game\/Providers/);
    }
  });

  it("shows the rarest word as a live turning card: engraved Stage with watch, one render at every width, and a face switcher", () => {
    const src = readFileSync(resolve(ROOT, "src/components/landing/LandingPage.tsx"), "utf8");
    const heroCard = readFileSync(resolve(ROOT, "src/components/landing/LandingHeroCard.tsx"), "utf8");
    const hero = src.slice(src.indexOf("function Stage("), src.indexOf("const stepVisuals"));
    // `watch`: its letters look at a mouse over them, as on every large card outside the game. The
    // word is the rarest the game offers (decisions.md #111), picked on the server.
    expect(hero).toContain('<SceneFrame scene="stage" word={examples.rarest} upper={HERO_UPPER} tier={tierWith(examples.rarest, NO_COLLAB)} watch />');
    expect(hero).toContain("<LandingHeroCard");
    expect(heroCard).toContain("<CardTurn");
    // a card sizes its letters to itself: the word is not drawn once for each screen width
    expect(hero).not.toContain("TileWord");
    expect(hero).not.toMatch(/sm:hidden|lg:hidden|xl:flex/);
    expect(heroCard).toContain("card-stand w-full");
    expect(heroCard).toContain("The rarest word:");
    // the flat stage is gone
    expect(src).not.toMatch(/bg-curtain|radial-gradient\(circle at 50% 0, #7b1e26/);
  });

  it("includes social proof quotes linking to X, the live playground, and the Built on Base specs block", () => {
    const src = readFileSync(resolve(ROOT, "src/components/landing/LandingPage.tsx"), "utf8");
    expect(src).toContain("What players are saying.");
    expect(src).toContain("https://x.com/toady_hawk/status/2135581725757460862");
    expect(src).toContain("https://x.com/Based_Buddy/status/2126122151929655660");
    expect(src).toContain("https://x.com/Council_of_LP/status/2127084782257426499");
    expect(src).toContain("<LandingCardPlayground");
    expect(src).toContain("<OnchainSpecs");
  });

  it("shows Clanker and Doodles as Founding Partners without revealing any reserved set words", () => {
    const src = readFileSync(resolve(ROOT, "src/components/landing/LandingPage.tsx"), "utf8");
    expect(src).toContain("Founding Partner");
    expect(src).toContain("https://clanker.world");
    expect(src).toContain("/partners/clanker-mark.png");
    expect(readFileSync(resolve(ROOT, "public/partners/clanker-mark.png")).length).toBeGreaterThan(100);
    expect(src).toContain("https://doodles.app");
    expect(src).toContain("/partners/doodles-mark.png");
    expect(readFileSync(resolve(ROOT, "public/partners/doodles-mark.png")).length).toBeGreaterThan(100);
  });

  it("keeps the mini-app launch card on shared root links, launching the game at /play", () => {
    const other = metadata.other as Record<string, string>;
    const embed = JSON.parse(other["fc:miniapp"]);
    expect(embed.button.action.url).toMatch(/\/play$/);
    expect(other["base:app_id"]).toBeTruthy();
  });
});
