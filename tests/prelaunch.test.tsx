import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { OPENS_AT_MS, OPENS_LABEL } from "@/lib/opening";

/**
 * The closed game (decisions.md #138): one setting, `NEXT_PUBLIC_PRELAUNCH=1`, says "Coming soon" on
 * every page and stops everything the game sends by itself. The two halves must move together: a
 * reminder that goes out while the game is closed sends its player to a page that can't be played.
 */
const read = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

const live = {
  NODE_ENV: "production",
  VERCEL_ENV: "production",
  NOTIFICATIONS_ENABLED: "true",
  NEYNAR_API_KEY: "test",
  WEB_PUSH_ENABLED: "true",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "test",
  VAPID_PRIVATE_KEY: "test",
  EMAIL_ENABLED: "true",
  RESEND_API_KEY: "test",
  EMAIL_FROM: "test@example.com",
  PROFILES_ENABLED: "true",
  PROFILE_SESSION_SECRET: "x".repeat(40),
  DATABASE_URL: "postgres://test",
  TELEGRAM_BOT_TOKEN: "test",
};

beforeEach(() => {
  vi.resetModules();
  for (const [k, v] of Object.entries(live)) vi.stubEnv(k, v);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("while the game is closed, nothing goes out by itself", () => {
  const note = { title: "Your free daily letter is ready", body: "Tear it open.", notificationId: "t-1" };

  it("sends no Farcaster, browser, or email reminder, and arms no Telegram", async () => {
    vi.stubEnv("NEXT_PUBLIC_PRELAUNCH", "1");
    const net = vi.fn();
    vi.stubGlobal("fetch", net);
    const { sendNotification } = await import("@/lib/notify/send");
    const { sendWebPush } = await import("@/lib/notify/webPush");
    const { sendEmails } = await import("@/lib/notify/email");
    const { telegramRemindersOn } = await import("@/lib/notify/telegram");
    const { mayPostUnasked } = await import("@/lib/telegram");
    const push = vi.fn();

    expect(await sendNotification({ ...note, targetFids: [1] })).toEqual({ ok: false, skipped: "muted" });
    expect(await sendWebPush([{ endpoint: "https://fcm.googleapis.com/x", p256dh: "a", auth: "b" }], note, { send: push })).toEqual({ ok: false, skipped: "muted" });
    expect(await sendEmails([{ to: "a@example.com", subject: "s", html: "h", text: "t" }])).toEqual({ sent: 0, failed: 0 });
    expect(telegramRemindersOn()).toBe(false);
    expect(mayPostUnasked()).toBe(false);
    expect(net).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("is the closed game that stops them: open, the same settings send", async () => {
    vi.stubEnv("NEXT_PUBLIC_PRELAUNCH", "");
    const net = vi.fn(async () => new Response(JSON.stringify({ notification_deliveries: [] }), { status: 200 }));
    vi.stubGlobal("fetch", net);
    const { sendNotification } = await import("@/lib/notify/send");
    const { sendEmails } = await import("@/lib/notify/email");
    const { telegramRemindersOn } = await import("@/lib/notify/telegram");
    const { mayPostUnasked } = await import("@/lib/telegram");
    await sendNotification({ ...note, targetFids: [1] });
    expect(net).toHaveBeenCalledTimes(1);
    expect(await sendEmails([{ to: "a@example.com", subject: "s", html: "h", text: "t" }])).toEqual({ sent: 1, failed: 0 });
    expect(telegramRemindersOn()).toBe(true);
    expect(mayPostUnasked()).toBe(true);
  });

  it("has every cron that posts to X or the group ask the shared guard", () => {
    for (const cron of ["x-posts", "telegram-alerts", "telegram-recap", "telegram-sales", "telegram-word", "reveal-ping"]) {
      expect(read(`src/app/api/cron/${cron}/route.ts`), cron).toContain("if (!mayPostUnasked()) return skip(");
    }
  });
});

describe("while the game is closed, the landing page says so", () => {
  const landing = async () => {
    const { LandingPage } = await import("@/components/landing/LandingPage");
    return renderToStaticMarkup(<LandingPage />);
  };

  it("says Coming soon, counts down to the hour, and offers no game to play", async () => {
    vi.stubEnv("NEXT_PUBLIC_PRELAUNCH", "1");
    const html = await landing();
    expect(html).toContain("Coming soon");
    expect(html).toContain("The beta is closed");
    expect(html).toContain("Opens on Base in");
    expect(html).toContain(OPENS_LABEL);
    expect(html).not.toMatch(/Dec 21|Play now|Get your free letters|Open Lexigotchi|Testnet beta/);
  });

  it("offers the game again once the setting is gone", async () => {
    vi.stubEnv("NEXT_PUBLIC_PRELAUNCH", "");
    const html = await landing();
    expect(html).toContain("Play now");
    expect(html).toContain("Get your free letters");
    expect(html).not.toMatch(/Coming soon|Opens on Base in|Opening any minute/);
  });
});

describe("the opening hour", () => {
  it("is written as the moment the clock counts to, in both time zones", () => {
    const at = (timeZone: string) =>
      new Intl.DateTimeFormat("en-US", { timeZone, month: "long", day: "numeric", hour: "numeric", minute: "2-digit", hourCycle: "h23" }).format(OPENS_AT_MS);
    expect(at("America/Chicago")).toBe("December 22 at 21:00");
    expect(at("UTC")).toBe("December 23 at 03:00");
    expect(OPENS_LABEL).toBe("December 22 at 9:00pm CST (03:00 UTC on December 23)");
  });
});

describe("while the game is closed, a shared link says so", () => {
  const titles = async () => {
    const site = await import("@/lib/site");
    const { metadata } = await import("@/app/play/layout");
    const { miniapp, frame } = site.embedsWithImage("https://lexigotchi.fun/x.png");
    return [miniapp.button.title, frame.button.title, site.farcasterManifest().miniapp.buttonTitle, metadata.title, metadata.openGraph?.title].map(String);
  };

  it("in the embed's button, the manifest, and the game page's title", async () => {
    vi.stubEnv("NEXT_PUBLIC_PRELAUNCH", "1");
    for (const t of await titles()) expect(t).toContain("Coming soon");
  });

  it("and offers the game again once the setting is gone", async () => {
    vi.stubEnv("NEXT_PUBLIC_PRELAUNCH", "");
    for (const t of await titles()) expect(t).toBe("Play Lexigotchi");
  });
});

describe("while the game is closed, /play is a page for everyone", () => {
  const play = async (environment: "web" | "farcaster" | "loading") => {
    vi.stubEnv("NEXT_PUBLIC_PRELAUNCH", "1");
    vi.doMock("@/components/game/useViewer", () => ({ useViewer: () => ({ environment, fid: null }) }));
    const { PreLaunchScreen } = await import("@/components/game/screens/PreLaunchScreen");
    return renderToStaticMarkup(<PreLaunchScreen />);
  };
  afterEach(() => vi.doUnmock("@/components/game/useViewer"));

  it("on the web asks for nothing that needs Farcaster, and has nothing a visitor can't press", async () => {
    const html = await play("web");
    expect(html).toContain("Coming soon");
    expect(html).toContain("any wallet can play");
    expect(html).toContain(OPENS_LABEL);
    expect(html).toContain("x.com/intent/follow");
    expect(html).toContain("x.com/intent/post");
    expect(html).not.toMatch(/Add Lexigotchi|Farcaster account|Open Lexigotchi inside|disabled/);
  });

  it("inside Farcaster keeps the checklist", async () => {
    const html = await play("farcaster");
    expect(html).toContain("Coming soon");
    expect(html).toContain("Add Lexigotchi");
    expect(html).toContain("Share a cast");
    expect(html).toContain(OPENS_LABEL);
  });

  it("shows neither while the host is still being asked", async () => {
    expect(await play("loading")).not.toMatch(/Coming soon|Add Lexigotchi/);
  });

  it("shares a post that never leads with the jackpot", async () => {
    const { SHARE_TEXT } = await import("@/components/game/screens/prelaunchShare");
    expect(SHARE_TEXT).not.toMatch(/jackpot|\$WORD|—/);
    expect(SHARE_TEXT.length).toBeLessThan(230); // room for the link and the handle in one post on X
  });
});
