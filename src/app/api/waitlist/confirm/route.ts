import { NextResponse } from "next/server";
import { lockupTag } from "@/lib/cardArt/logo";
import { profileSecret } from "@/lib/profile/session";
import { verifyWaitlistConfirmToken } from "@/lib/waitlist";
import { confirmWaitlistEmail } from "@/lib/db/waitlist";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MARK = lockupTag(34);

const page = (title: string, body: string, action = "", status = 200) =>
  new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · Lexigotchi</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eae0c7;color:#1b1714;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:16px}
main{max-width:400px;background:#fffcf4;border:3px solid #1b1714;border-radius:20px;box-shadow:4px 4px 0 #1b1714;padding:24px;text-align:center}main>svg{display:block;margin:0 auto 16px}h1{margin:0 0 8px;font-size:22px}p{margin:0 0 18px;color:#1b1714b3}
.actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
button,a{display:inline-block;background:#bd3d35;color:#fffcf4;font:800 15px inherit;text-decoration:none;border:3px solid #1b1714;border-radius:14px;box-shadow:3px 3px 0 #1b1714;padding:10px 18px;cursor:pointer}
a.ghost{background:#fffcf4;color:#1b1714}</style></head>
<body><main>${MARK}<h1>${title}</h1><p>${body}</p>${action}</main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );

function verifiedToken(req: Request) {
  const secret = profileSecret();
  if (!secret) return null;
  const u = new URL(req.url);
  return verifyWaitlistConfirmToken(secret, u.searchParams.get("t"));
}

/**
 * Scanner-safe double opt-in confirmation: GET renders a button that POSTs, so mail security
 * scanners prefetching links never auto-subscribe anyone.
 */
export async function GET(req: Request) {
  const match = verifiedToken(req);
  if (!match) {
    return page(
      "Link expired or invalid",
      "This confirmation link has expired or isn’t valid. Enter your email again on lexigotchi.fun to get a fresh one.",
      `<div class="actions"><a href="/">Back to Lexigotchi</a></div>`,
      400,
    );
  }
  const u = new URL(req.url);
  return page(
    "Confirm collab drop alerts?",
    "We’ll email you when the Clanker and Doodles collab word sets unlock on Base. One click unsubscribes you anytime.",
    `<form method="post" action="${u.pathname}${u.search}"><button type="submit">Confirm my email</button></form>`,
  );
}

export async function POST(req: Request) {
  const match = verifiedToken(req);
  if (!match) {
    return page(
      "Link expired or invalid",
      "This confirmation link has expired or isn’t valid. Enter your email again on lexigotchi.fun to get a fresh one.",
      `<div class="actions"><a href="/">Back to Lexigotchi</a></div>`,
      400,
    );
  }
  const ok = await confirmWaitlistEmail(match.topic, match.email);
  if (!ok) {
    return page(
      "Couldn’t save just now",
      "Please try clicking the button again in a moment.",
      `<div class="actions"><a href="/">Back to Lexigotchi</a></div>`,
      503,
    );
  }
  return page(
    "You’re on the list",
    "Confirmed. We’ll write when the Clanker and Doodles collab word sets unlock on Base.",
    `<div class="actions"><a href="/play">Open Lexigotchi</a><a href="/dictionary" class="ghost">Browse dictionary</a></div>`,
  );
}
