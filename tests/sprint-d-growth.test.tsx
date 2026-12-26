// @vitest-environment jsdom
/**
 * Sprint D growth loop verification:
 * - Track 1: Pre-wallet collab-drop email waitlist (HMAC tokens, expiry, tamper rejection, RFC 8058
 *   unsubscribe headers, CollabAlertSignup component) & retention email engine (asleep win-back +
 *   activation nudge cooldowns, opt-outs, mark release on failure).
 * - Track 2: Viral referrals (`?ref=` parsing, invite URLs, Town Crier Wordmark tiers & progress),
 *   spoiler-free Daily Wake check-in share copy (X vs Farcaster rules), and LHAW bridge safety.
 * - Track 3: Ecosystem & AEO distribution pack (`docs/distribution-pack.md`) verified contracts and
 *   zero personal/local leaks.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import {
  WAITLIST_CONFIRM_TTL_MS,
  makeWaitlistConfirmToken,
  makeWaitlistUnsubToken,
  parseWaitlistTopic,
  verifyWaitlistConfirmToken,
  verifyWaitlistUnsubToken,
  waitlistKey,
} from "@/lib/waitlist";
import { waitlistConfirmEmail } from "@/lib/notify/email";
import {
  ACTIVATION_DELAY_DAYS,
  WINBACK_ASLEEP_DAYS,
  asleepWordsForWinback,
  sendRetentionEmails,
  type RetentionDeps,
} from "@/lib/notify/retention";
import { nudgeFirstWord, winbackAsleep, withinLimits } from "@/lib/notify/templates";
import {
  REF_STORAGE_KEY,
  inviteCastText,
  inviteUrl,
  inviteXText,
  parseRefSlug,
} from "@/lib/referrals";
import {
  TOWN_CRIER_THRESHOLDS,
  evaluateWordmarks,
  type WordmarkFacts,
} from "@/lib/wordmarks";
import { wakeCheckInPostText, wakeCheckInUrl, wakeCheckInXText } from "@/lib/wakeShare";
import { CollabAlertSignup } from "@/components/landing/CollabAlertSignup";

const SECRET = "s".repeat(40);
const A = "0x00000000000000000000000000000000000000aa";
const B = "0x00000000000000000000000000000000000000bb";
const DAY = 86_400;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Track 1 · Collab drop email waitlist", () => {
  it("mints and verifies stateless HMAC confirmation tokens with 48h expiry and tamper rejection", () => {
    const now = Date.UTC(2026, 11, 26, 12, 0, 0);
    const token = makeWaitlistConfirmToken(SECRET, "collabs", "Player@Example.COM ", now);
    expect(verifyWaitlistConfirmToken(SECRET, token, now + 60_000)).toEqual({
      topic: "collabs",
      email: "player@example.com",
    });
    // Expired past 48 hours
    expect(verifyWaitlistConfirmToken(SECRET, token, now + WAITLIST_CONFIRM_TTL_MS + 1_000)).toBeNull();
    // Wrong secret or tampered signature
    expect(verifyWaitlistConfirmToken("x".repeat(40), token, now + 60_000)).toBeNull();
    expect(verifyWaitlistConfirmToken(SECRET, `${token.slice(0, -1)}0`, now + 60_000)).toBeNull();
  });

  it("mints and verifies permanent RFC 8058 unsubscribe tokens and stable keys", () => {
    const token = makeWaitlistUnsubToken(SECRET, "collabs", "PLAYER@EXAMPLE.COM");
    expect(verifyWaitlistUnsubToken(SECRET, token)).toEqual({
      topic: "collabs",
      email: "player@example.com",
    });
    expect(verifyWaitlistUnsubToken(SECRET, "not-a-token")).toBeNull();
    expect(parseWaitlistTopic(undefined)).toBe("collabs");
    expect(parseWaitlistTopic("collabs")).toBe("collabs");
    expect(parseWaitlistTopic("unknown")).toBeNull();
    expect(waitlistKey("collabs", "A@B.COM")).toBe(waitlistKey("collabs", "a@b.com"));
  });

  it("builds double opt-in confirmation email with RFC 8058 one-click unsubscribe headers", () => {
    const msg = waitlistConfirmEmail(
      "player@example.com",
      "https://lexigotchi.fun/api/waitlist/confirm?t=abc",
      "https://lexigotchi.fun/api/waitlist/unsubscribe?t=xyz",
    );
    expect(msg.to).toBe("player@example.com");
    expect(msg.subject).toContain("collab");
    expect(msg.headers?.["List-Unsubscribe"]).toBe("<https://lexigotchi.fun/api/waitlist/unsubscribe?t=xyz>");
    expect(msg.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(msg.html).toContain("Confirm collab alerts");
    expect(msg.text).toContain("48 hours");
  });

  it("submits email from CollabAlertSignup cleanly with zero wallet imports", async () => {
    const src = readFileSync("src/components/landing/CollabAlertSignup.tsx", "utf8");
    expect(src).not.toMatch(/wagmi|rainbowkit|@farcaster|@neynar/);

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    render(<CollabAlertSignup />);
    fireEvent.change(screen.getByLabelText(/Email address for collab drop alerts/i), {
      target: { value: "player@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Notify me/i }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/Check your inbox/i);
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/waitlist",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "player@example.com", topic: "collabs" }),
      }),
    );
  });
});

describe("Track 1 · Retention email engine", () => {
  it("keeps win-back and activation templates within notification length limits", () => {
    const w1 = winbackAsleep({ word: "CRANE", words: 1, asleepDays: 10 }, 20_800);
    const w2 = winbackAsleep({ word: "JAZZY", words: 4, asleepDays: 14 }, 20_801);
    const n1 = nudgeFirstWord({ letterCount: 5 }, 20_800);
    const n2 = nudgeFirstWord({ letterCount: 0 }, 20_801);
    for (const item of [w1, w2, n1, n2]) {
      expect(withinLimits(item.note)).toBe(true);
    }
    expect(w1.facts).toEqual([
      ["Asleep now", "CRANE"],
      ["First wake today", "Free"],
    ]);
    expect(n1.note.targetUrl).toContain("go=claim");
    expect(n2.facts).toEqual([["Starter pack", "5 free letters"]]);
  });

  it("finds staked words asleep >= 7 days, longest first, ignoring unstaked words", () => {
    const res = asleepWordsForWinback(
      [
        { word: "MOTEL", owner: A, staked: true, secondsUnfed: 2 * DAY },
        { word: "CRANE", owner: A, staked: true, secondsUnfed: 11 * DAY },
        { word: "TEASE", owner: A, staked: true, secondsUnfed: WINBACK_ASLEEP_DAYS * DAY },
        { word: "QUILT", owner: A, staked: false, secondsUnfed: 30 * DAY },
      ],
      [A],
    );
    expect(res).toEqual({ word: "CRANE", words: 2, asleepDays: 11 });
  });

  it("sends win-back and activation emails with send-once marks, respecting opt-outs and releasing on failure", async () => {
    const nowMs = Date.UTC(2026, 11, 26, 12, 0, 0);
    const oldVerified = new Date(nowMs - (ACTIVATION_DELAY_DAYS + 1) * DAY * 1_000);
    const marks = new Set<string>();
    const sent: { to: string; account: string; id: string }[] = [];

    const makeDeps = (over: Partial<RetentionDeps> = {}): RetentionDeps => ({
      recipients: async () => [
        { address: A, email: "a@example.test", emailVerifiedAt: oldVerified },
        { address: B, email: "b@example.test", emailVerifiedAt: oldVerified },
      ],
      walletsOf: (acct) => [acct],
      words: [{ word: "CRANE", owner: A, staked: true, secondsUnfed: 9 * DAY }],
      letterCountOf: async () => 5,
      wants: () => true,
      claimWinback: async (acct) => (marks.has(`wb:${acct}`) ? "taken" : (marks.add(`wb:${acct}`), "claimed")),
      releaseWinback: async (acct) => void marks.delete(`wb:${acct}`),
      claimActivation: async (acct) => (marks.has(`act:${acct}`) ? "taken" : (marks.add(`act:${acct}`), "claimed")),
      releaseActivation: async (acct) => void marks.delete(`act:${acct}`),
      send: async (to, account, _note, _facts, id) => {
        sent.push({ to, account, id });
        return true;
      },
      ...over,
    });

    const first = await sendRetentionEmails(makeDeps(), 20_813, nowMs);
    expect(first).toEqual({ winbackSent: 1, activationSent: 1, skipped: 0 });
    expect(sent.map((s) => s.account)).toEqual([A, B]);

    // Second run skips both because marks are held
    const second = await sendRetentionEmails(makeDeps(), 20_813, nowMs);
    expect(second).toEqual({ winbackSent: 0, activationSent: 0, skipped: 2 });

    // Opt-outs stop emails cleanly
    const optedOut = await sendRetentionEmails(
      makeDeps({ wants: () => false }),
      20_813,
      nowMs,
    );
    expect(optedOut).toEqual({ winbackSent: 0, activationSent: 0, skipped: 0 });

    // Failed send releases the mark so tomorrow can retry
    marks.clear();
    const failed = await sendRetentionEmails(
      makeDeps({ send: async () => false }),
      20_813,
      nowMs,
    );
    expect(failed).toEqual({ winbackSent: 0, activationSent: 0, skipped: 0 });
    expect(marks.size).toBe(0);

    // Throwing letterCountOf during activation also releases the mark cleanly
    marks.clear();
    const threw = await sendRetentionEmails(
      makeDeps({
        words: [],
        letterCountOf: async () => {
          throw new Error("rpc timeout");
        },
      }),
      20_813,
      nowMs,
    );
    expect(threw).toEqual({ winbackSent: 0, activationSent: 0, skipped: 0 });
    expect(marks.size).toBe(0);
  });
});

describe("Track 2 · Referrals, Town Crier Wordmark & Daily Wake check-in share", () => {
  it("parses valid referral slugs and builds clean invite links and platform-specific copy", () => {
    expect(REF_STORAGE_KEY).toBe("lexigotchi:ref:v1");
    expect(parseRefSlug("@Starl3xx")).toBe("starl3xx");
    expect(parseRefSlug(A.toUpperCase())).toBe(A);
    expect(parseRefSlug("bad slug with spaces")).toBeNull();
    expect(parseRefSlug("")).toBeNull();
    expect(inviteUrl("Starl3xx")).toBe("https://lexigotchi.fun/play?ref=starl3xx");
    expect(inviteXText()).toContain("@lexigotchi");
    expect(inviteCastText()).not.toContain("@lexigotchi");
  });

  it("steps Town Crier Wordmark cleanly across tiers I (1), II (5), and III (15)", () => {
    const base: WordmarkFacts = {
      openingNight: false,
      proofreader: false,
      lexiOg: false,
      wordsOwned: 0,
      distinctStartLetters: 0,
      hasClaimedWord: false,
      distinctLettersHeld: 0,
      hasGrailLetter: false,
      raritiesOwned: 0,
      hasMythic: false,
      hasCollabWord: false,
      hasUppercaseLetter: false,
      maxPrestige: 0,
      bestWakeStreak: 0,
      hasCasedWord: false,
      jackpotWins: 0,
      bountyWins: 0,
      marketTrades: 0,
      hasWordUniverseSibling: false,
      friendsInvited: 0,
    };
    const t0 = evaluateWordmarks(base).find((w) => w.id === "town-crier")!;
    expect(t0.tier).toBe(0);
    expect(t0.progress).toEqual({ current: 0, target: TOWN_CRIER_THRESHOLDS[0], label: "0/1" });

    const t1 = evaluateWordmarks({ ...base, friendsInvited: 1 }).find((w) => w.id === "town-crier")!;
    expect(t1.tier).toBe(1);
    expect(t1.progress).toEqual({ current: 1, target: TOWN_CRIER_THRESHOLDS[1], label: "1/5" });

    const t2 = evaluateWordmarks({ ...base, friendsInvited: 5 }).find((w) => w.id === "town-crier")!;
    expect(t2.tier).toBe(2);
    expect(t2.progress).toEqual({ current: 5, target: TOWN_CRIER_THRESHOLDS[2], label: "5/15" });

    const t3 = evaluateWordmarks({ ...base, friendsInvited: 15 }).find((w) => w.id === "town-crier")!;
    expect(t3.tier).toBe(3);
    expect(t3.progress).toBeUndefined();
  });

  it("generates spoiler-free Daily Wake check-in share copy and links", () => {
    const fc1 = wakeCheckInPostText({ awakeCount: 1 });
    expect(fc1).toContain("Woke my Lexigotchi word");
    expect(fc1).not.toContain("@lexigotchi");

    const xMany = wakeCheckInXText({ awakeCount: 4, streak: 7 });
    expect(xMany).toContain("4 @lexigotchi words");
    expect(xMany).toContain("7-day streak");
    expect(xMany).not.toMatch(/\b(fed|feed|snack|hungry|NFT|yield)\b/i);

    expect(wakeCheckInUrl("starl3xx")).toBe("https://lexigotchi.fun/c/starl3xx");
    expect(wakeCheckInUrl(null)).toBe("https://lexigotchi.fun/play");
  });
});

describe("Track 3 · Ecosystem & AEO Distribution Pack", () => {
  it("documents Base mainnet contract addresses cleanly with zero local paths or banned terms", () => {
    const doc = readFileSync("docs/distribution-pack.md", "utf8");
    const deployments = JSON.parse(readFileSync("config/deployments.json", "utf8")) as {
      wordToken: string;
      contracts: Record<string, string>;
    };
    expect(doc).toContain(deployments.wordToken);
    expect(doc).toContain(deployments.contracts.letters);
    expect(doc).toContain(deployments.contracts.words);
    expect(doc).toContain(deployments.contracts.staking);
    expect(doc).not.toMatch(/\/Users\/|file:\/\/|—/);
  });
});
