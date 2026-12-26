import { NextResponse } from "next/server";
import { lockupTag } from "@/lib/cardArt/logo";
import { profileSecret } from "@/lib/profile/session";
import { verifyWaitlistUnsubToken } from "@/lib/waitlist";
import { removeWaitlistEmail } from "@/lib/db/waitlist";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MARK = lockupTag(34);

const page = (title: string, body: string, action = "", status = 200) =>
  new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · Lexigotchi</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eae0c7;color:#1b1714;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:16px}
main{max-width:400px;background:#fffcf4;border:3px solid #1b1714;border-radius:20px;box-shadow:4px 4px 0 #1b1714;padding:24px;text-align:center}main>svg{display:block;margin:0 auto 16px}h1{margin:0 0 8px;font-size:22px}p{margin:0 0 18px;color:#1b1714b3}
button,a{display:inline-block;background:#bd3d35;color:#fffcf4;font:800 15px inherit;text-decoration:none;border:3px solid #1b1714;border-radius:14px;box-shadow:3px 3px 0 #1b1714;padding:10px 18px;cursor:pointer}</style></head>
<body><main>${MARK}<h1>${title}</h1><p>${body}</p>${action}</main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );

function verifiedToken(req: Request) {
  const secret = profileSecret();
  if (!secret) return null;
  const u = new URL(req.url);
  return verifyWaitlistUnsubToken(secret, u.searchParams.get("t"));
}

/**
 * RFC 8058 one-click unsubscribe for collab drop alerts.
 * GET renders a form button (scanner-safe); POST deletes the stored address immediately.
 */
export async function GET(req: Request) {
  const match = verifiedToken(req);
  if (!match) {
    return page(
      "Link not recognized",
      "This unsubscribe link isn’t valid.",
      `<a href="/">Back to Lexigotchi</a>`,
      400,
    );
  }
  const u = new URL(req.url);
  return page(
    "Unsubscribe from collab alerts?",
    "We’ll delete your email from the collab drop list right away.",
    `<form method="post" action="${u.pathname}${u.search}"><button type="submit">Unsubscribe</button></form>`,
  );
}

export async function POST(req: Request) {
  const match = verifiedToken(req);
  if (!match) return new NextResponse(null, { status: 400 });
  const ok = await removeWaitlistEmail(match.topic, match.email);
  if (!ok) return new NextResponse(null, { status: 503 });
  const accept = req.headers.get("accept") ?? "";
  if (!accept.includes("text/html")) return new NextResponse(null, { status: 200 });
  return page(
    "You’re unsubscribed",
    "Your email has been removed from Lexigotchi collab drop alerts.",
    `<a href="/">Back to Lexigotchi</a>`,
  );
}
