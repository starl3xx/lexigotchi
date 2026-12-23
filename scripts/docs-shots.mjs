/**
 * Screenshots of the real game for the player docs (docs-site/images/screen-*.jpg).
 *
 *   NEXT_PUBLIC_CHAIN_GAME=0 NEXT_PUBLIC_CHAIN_ID=8453 NEXT_PUBLIC_SHOP_ENABLED=true NEXT_PUBLIC_DOCS_SHOTS=1 npm run dev  # practice (mock) mode with mainnet rail (Shop + Letterpress)
 *   npm run docs:shots [-- http://localhost:3000/play] [today bag cards share market bounty word earnings mail profile]
 *
 * Names after the URL remake only those shots; with none, it remakes them all. Always practice
 * mode, so no real address or balance is ever pictured. The Next dev badge and the practice-only
 * "Skip a day" button are hidden. The $WORD shot is cropped below the price header, which changes
 * with the swap.
 *
 * The profile shot mocks `/api/profile/config` and `/api/profile/public` locally so it renders the
 * full new-player profile (Accounts, Wallets, Email + Telegram reminders, all reminder choices,
 * and Sound) without needing a local database or secrets.
 *
 * It connects a pretend wallet with a made-up address (DOCS_WALLET), which answers only the
 * account and chain questions, so it can't sign or send anything.
 *
 * **The words and sets on offer are the live game's** (decisions.md #111): a local server with no
 * sets offers every word, so the page's `GET /api/dictionary/words` and `GET /api/dictionary/sets`
 * are answered with the live game's public lists (`DOCS_OFFERED_FROM`, the deployed site by
 * default), and the practice Market's stall and past days pick only words the game offers. No
 * list, no pictures: it stops.
 */
import { chromium } from "playwright";
import { join } from "node:path";

const args = process.argv.slice(2);
const url = args.find((a) => /^https?:\/\//.test(a)) ?? "http://localhost:3000/play";
const only = args.filter((a) => !/^https?:\/\//.test(a));
const want = (file) => only.length === 0 || only.includes(file);
const DOCS_WALLET = "0x1234567890AbcdEF1234567890aBcdef12345678";
const out = join(process.cwd(), "docs-site", "images");
const W = 1200, H = 780;

const OFFERED_FROM = (process.env.DOCS_OFFERED_FROM ?? "https://lexigotchi.fun").replace(/\/$/, "");
const offeredRes = await fetch(`${OFFERED_FROM}/api/dictionary/words`);
const offeredBody = offeredRes.ok ? await offeredRes.text() : "";
const offeredCount = offeredBody ? JSON.parse(offeredBody).words?.length : 0;
if (!offeredCount) throw new Error(`the words on offer couldn't be read from ${OFFERED_FROM} (${offeredRes.status}): no pictures`);
const setsRes = await fetch(`${OFFERED_FROM}/api/dictionary/sets`).catch(() => null);
const setsBody = setsRes?.ok ? await setsRes.text() : JSON.stringify({ sets: [] });
console.log(`words on offer: ${offeredCount}, from ${OFFERED_FROM}`);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5, reducedMotion: "reduce" });
await page.addInitScript(() => {
  localStorage.setItem("lexigotchi:onboarded:v2", "1");
});
await page.route(/\/api\/dictionary\/words(\?|$)/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: offeredBody }));
await page.route(/\/api\/dictionary\/sets(\?|$)/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: setsBody }));
await page.route(/\/api\/profile\/config(\?|$)/, (route) =>
  route.fulfill({ json: { ok: true, profiles: true, x: true, email: true, telegram: true } }),
);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url, { waitUntil: "load" });
await page.waitForSelector("header", { timeout: 60_000 });
await page.waitForTimeout(1500);
const skip = page.getByRole("button", { name: "Skip", exact: true }); // the intro, lazy-loaded on a fresh profile
await skip.first().waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
if (await skip.count()) {
  await skip.first().click();
  await page.locator("dialog.onboarding-dialog").waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
}
await page.addStyleTag({ content: 'nextjs-portal,[aria-label="Skip a day"],[data-practice-only]{display:none!important}' });
// Give live $WORD price a beat to settle so Today's header matches every other screenshot.
await page.locator("header").getByText(/USD\)/).first().waitFor({ timeout: 6000 }).catch(() => {});

const shot = (file, clip) => page.screenshot({ path: join(out, `screen-${file}.jpg`), type: "jpeg", quality: 82, clip });

const navItem = (name) => {
  const rx = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s+\\d+)?$`);
  return page.locator("nav").getByRole("button", { name: rx }).or(page.locator("nav").getByRole("link", { name: rx }));
};

for (const [name, file] of [["Today", "today"], ["Collection", "cards"], ["Collection", "bag"], ["Jackpot", "bounty"], ["$WORD", "word"]]) {
  if (!want(file)) continue;
  const item = navItem(name);
  if (!(await item.count())) throw new Error(`no rail item "${name}"`);
  await item.first().click();
  await page.waitForTimeout(name === "$WORD" ? 4000 : 1500);
  if (file === "bag") {
    // Collection opens on Words (screen-cards); the letters page pictures its Letters side.
    await page.getByRole("radio", { name: /^Letters/ }).or(page.getByRole("button", { name: /^Letters/ })).first().click();
    await page.waitForTimeout(800);
  }
  if (file === "word") {
    // Wait for /api/word supply numbers and crop from Supply & burns down through Let's Have A Word!.
    await page.setViewportSize({ width: W, height: 1080 });
    await page.getByText("Total supply now", { exact: true }).first().waitFor({ timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(600);
    const supply = await page.getByText("Supply & burns", { exact: true }).first().boundingBox();
    const lhaw = await page.getByText("Its burn count includes", { exact: false }).first().boundingBox().catch(() => null);
    const main = await page.locator("main").first().boundingBox();
    const top = Math.max(0, supply.y - 24);
    const bottom = lhaw ? Math.min(1080, lhaw.y + lhaw.height + 24) : 1080;
    await shot(file, { x: main.x, y: top, width: main.width, height: bottom - top });
    await page.setViewportSize({ width: W, height: H });
  } else {
    await shot(file);
  }
  console.log(`wrote docs-site/images/screen-${file}.jpg`);
}
// Sharing a word: CRANE, three letters raised, opened from Collection, its card face set to the
// Bookshelf, with Share open under its card. (Picking the face from the opened word comes back to
// it on Done.) The face must be one the practice player HAS: the practice game starts with 4 words
// spelled, so the Stage, the Bookshelf, and the Writer's Desk are open (3 words) and Bedtime,
// Spring, and Winter Hill are not (5: lib/scenes SCENE_WORDS). A locked face's radio is disabled,
// and the click would wait for it until it timed out.
if (want("share")) {
  await navItem("Collection").first().click();
  await page.waitForTimeout(800);
  await page.getByRole("radio", { name: /^Words/ }).or(page.getByRole("button", { name: /^Words/ })).first().click(); // the bag shot left it on Letters
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Open CRANE", exact: true }).click();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Face", exact: true }).click();
  await page.waitForTimeout(600);
  await page.getByRole("radio", { name: "Bookshelf", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.waitForTimeout(1200);
  // the whole share panel in view, down to the video's background and its button (decisions.md #83)
  await page.getByRole("button", { name: /Make a video of the card/ }).evaluate((el) => el.scrollIntoView({ block: "end" }));
  await page.waitForTimeout(400);
  await shot("share");
  console.log("wrote docs-site/images/screen-share.jpg");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
}

// The Market's letters shelf, with the picks above it. Before the earnings shot, which changes the
// practice game.
if (want("market")) {
  await navItem("Market").first().click();
  await page.waitForTimeout(1000);
  await page.locator("main").getByRole("radio", { name: "Letters", exact: true }).or(page.locator("main").getByRole("button", { name: "Letters", exact: true })).first().click();
  await page.waitForTimeout(1000);
  await shot("market");
  console.log("wrote docs-site/images/screen-market.jpg");
}

// Your earnings: wake VIVID (it is asleep), let a practice day pass so it earns, and open the sheet from
// the line under the stage. Last of the practice shots, because it changes the practice game.
if (want("earnings")) {
  await navItem("Today").first().click();
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: /Wake VIVID/ }).first().click();
  await page.waitForTimeout(800);
  // The skip button is hidden from the pictures above, so press it without showing it.
  await page.locator('[aria-label="Skip a day"]').first().dispatchEvent("click");
  // The new day's toasts hold for up to 6 s (primitives.tsx toastMs); let them go before the picture.
  await page.waitForTimeout(6500);
  const earningsBtn = page.getByRole("button", { name: /Your words earned/ }).first();
  await earningsBtn.scrollIntoViewIfNeeded();
  await earningsBtn.click();
  await page.getByRole("dialog", { name: "Your earnings" }).waitFor({ timeout: 10_000 });
  // Swap the practice-only footnote for the real daily payout line in the docs shot.
  await page.getByRole("dialog", { name: "Your earnings" }).evaluate((el) => {
    for (const p of el.querySelectorAll("p")) {
      if (p.textContent?.includes("In practice, your words are paid")) {
        p.textContent = "Paid every day at 00:05 UTC, straight to the wallet that holds each word. Nothing to collect.";
      }
    }
  });
  await page.waitForTimeout(800);
  await shot("earnings");
  console.log("wrote docs-site/images/screen-earnings.jpg");
}

// A pack in the mail (decisions.md #49): the envelope, stamped and postmarked, with the letters at
// its window, waiting to be torn open. After the earnings shot: it buys a practice pack.
if (want("mail")) {
  await page.keyboard.press("Escape"); // the earnings sheet, if that shot left it open
  await page.waitForTimeout(600);
  await navItem("Mint").first().click();
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: /Rip a pack open/ }).click();
  // its stamp, its number, then its letters: practice gives each a beat (mailFlow PRACTICE_MAIL_MS)
  await page.getByRole("dialog").getByText("Tear along the top", { exact: false }).waitFor({ timeout: 10_000 });
  await page.waitForTimeout(600);
  await shot("mail");
  console.log("wrote docs-site/images/screen-mail.jpg");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
}

// Your profile, with a wallet connected and nothing linked: the state a new player sees.
if (want("profile")) {
  const PROFILE_H = 1480;
  const p = await browser.newPage({ viewport: { width: W, height: PROFILE_H }, deviceScaleFactor: 1.5, reducedMotion: "reduce" });
  await p.addInitScript(() => {
    localStorage.setItem("lexigotchi:onboarded:v2", "1");
  });
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.route(/\/api\/dictionary\/words(\?|$)/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: offeredBody }));
  await p.route(/\/api\/dictionary\/sets(\?|$)/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: setsBody }));
  // Answer profile endpoints locally so the full new-player profile (Accounts, Email, Telegram, and
  // all reminder choices) renders cleanly in practice mode without needing a local database.
  await p.route(/\/api\/profile\/config(\?|$)/, (route) =>
    route.fulfill({ json: { ok: true, profiles: true, x: true, email: true, telegram: true } }),
  );
  await p.route(/\/api\/profile\/public(\?|$)/, (route) => route.fulfill({ json: { ok: true, profile: null } }));
  // The pretend docs wallet is never Coinbase-verified; answer locally so the shot stays offline-safe.
  await p.route("**/api/verify/status*", (route) => route.fulfill({ json: { ok: true, verified: false } }));
  // An EIP-6963 wallet that knows only its address and Base, so the game connects to it on load.
  await p.addInitScript((addr) => {
    const provider = {
      request: async ({ method }) => {
        if (method === "eth_requestAccounts" || method === "eth_accounts") return [addr];
        if (method === "eth_chainId") return "0x2105";
        if (method === "net_version") return "8453";
        if (method === "wallet_switchEthereumChain") return null;
        throw Object.assign(new Error("Unsupported"), { code: 4200 });
      },
      on: () => {},
      removeListener: () => {},
    };
    const info = { uuid: "0d0c5000-0000-4000-8000-000000000000", name: "Docs Wallet", rdns: "docs.wallet", icon: "data:," };
    const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info, provider }) }));
    window.addEventListener("eip6963:requestProvider", announce);
    announce();
  }, DOCS_WALLET);
  await p.goto(url, { waitUntil: "load" });
  await p.waitForSelector("header", { timeout: 60_000 });
  await p.waitForTimeout(1500);
  const skipIntro = p.getByRole("button", { name: "Skip", exact: true });
  await skipIntro.first().waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
  if (await skipIntro.count()) {
    await skipIntro.first().click();
    await p.locator("dialog.onboarding-dialog").waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
  }
  await p.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await p.getByRole("button", { name: "Your profile and linked accounts" }).first().click();
  const sheet = p.getByRole("dialog").filter({ hasText: "Your profile" }).first();
  await sheet.getByText("Check again").waitFor({ timeout: 20_000 }); // the Coinbase check has answered
  await sheet.getByText("Your X account will show publicly", { exact: false }).waitFor({ timeout: 20_000 });
  await sheet.getByText("Weekend Letterpress opens", { exact: true }).waitFor({ timeout: 20_000 });
  await p.waitForTimeout(600);
  const box = await sheet.locator(".sheet-panel").boundingBox(); // the dialog itself covers the screen
  if (process.env.DEBUG_SHOTS) console.log("profile sheet box", box);
  const pad = 16;
  await p.screenshot({
    path: join(out, "screen-profile.jpg"),
    type: "jpeg",
    quality: 82,
    clip: { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: Math.min(box.height + pad * 2, PROFILE_H - box.y + pad) },
  });
  console.log("wrote docs-site/images/screen-profile.jpg");
}

await browser.close();
if (errors.length) {
  console.error("page errors:", errors);
  process.exit(1);
}
