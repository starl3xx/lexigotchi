/**
 * A link's preview tags (`og:image`, `twitter:image`, `fc:miniapp`) are in the page's <head>, for
 * every visitor.
 *
 * Found by the share-picture audit of 2026-11-28. Next streams a page's metadata when it takes time
 * to work out, and writes the tags at the end of the BODY for every visitor except the robots it
 * knows by name. A word's share page reads the chain for its picture's address, so a claimed word's
 * page on production gave its tags at byte 154,000 of 168,000 to any robot not on Next's list. A
 * robot that reads only the head, or only the start of a page, then shows no picture.
 *
 * The switch is Next's own (`htmlLimitedBots`, the user agents that get their metadata in the
 * head): match every one. This file holds the switch. What it does is checked on a built site,
 * since no test here runs Next's server: a claimed word's page, fetched with a user agent Next
 * does not know, has `og:image` before `</head>`.
 */
import { describe, it, expect } from "vitest";
import config from "../next.config.mjs";

const AGENTS = [
  "Twitterbot/1.0",
  "TelegramBot (like TwitterBot)",
  "Mozilla/5.0 (compatible; Bluesky Cardyb/1.1; +mailto:support@bsky.app)",
  "Iframely/1.3.1 (+https://iframely.com/docs/about)",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
  "curl/8.7.1",
  "a robot nobody has heard of yet",
  "",
];

describe("preview tags are never streamed", () => {
  it("every user agent gets its metadata in the head, the empty one too", () => {
    const bots = (config as { htmlLimitedBots?: RegExp }).htmlLimitedBots;
    expect(bots).toBeInstanceOf(RegExp);
    for (const ua of AGENTS) expect(bots!.test(ua), JSON.stringify(ua)).toBe(true);
    // not a list of names: a list is what left every robot off it with no picture
    expect(bots!.source).toBe(".*");
    // a global or sticky pattern remembers where it stopped, and would answer "no" every second time
    expect(bots!.flags).not.toMatch(/[gy]/);
  });
});
