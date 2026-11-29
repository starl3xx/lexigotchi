import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Sound is dark without its files (src/lib/sound.ts, decisions.md #49 part 4): the switch shows
  // only where the mail's cues are in this build, or NEXT_PUBLIC_SOUND_BASE says where they are served.
  env: { NEXT_PUBLIC_SOUND_READY: process.env.NEXT_PUBLIC_SOUND_BASE || existsSync(join(here, "public/sfx/mail/drop.mp3")) ? "1" : "" },
  // tree-shake the Phosphor icon barrel so we don't bundle the whole set
  experimental: { optimizePackageImports: ["@phosphor-icons/react"] },
  // **A link's preview tags are in the page's <head>, for every visitor.** Next streams a page's
  // metadata when it takes time to work out, and then writes the tags at the END of the body, for
  // every visitor but the robots it knows by name (its own list: Twitterbot, Slackbot, Discordbot,
  // and so on). A word's share page reads the chain for its picture's address, so on production a
  // claimed word's page gave `og:image` and `fc:miniapp` at byte 154,000 of 168,000 to every robot
  // NOT on that list (measured 2026-11-28: Bluesky's, Iframely's, a plain fetch), and a robot that
  // reads only the head, or only the first part of a page, found no picture. Telegram was right
  // only because its robot's name contains "TwitterBot". This is Next's documented switch for
  // "never stream metadata": match every user agent. It costs a visitor nothing they can see:
  // only /s and /e work their metadata out per request, and both wait for the chain "only a
  // moment" by their own rule. tests/preview-tags.test.ts holds it.
  htmlLimitedBots: /.*/,
  // Pin the workspace root — a stray parent lockfile otherwise misleads Next's inference.
  outputFileTracingRoot: here,
  // The Showcase card (src/app/s/[text]/card) is the one route that reads the Söhne TTFs at REQUEST
  // time (/embed-image and /icon-image are static, so they read them at build). A serverless
  // function only ships the files the build traced, so name them rather than trust the tracer.
  // The earnings share's picture (src/app/e/[token]/card) reads them the same way, and both read
  // the card's serif (Bugbot on #231: a function ships only the files named or traced). The back's
  // picture (src/app/s/[text]/back) reads the serif and two Söhne files the same way.
  outputFileTracingIncludes: {
    "/s/[text]/card": ["./public/fonts/soehne-*.ttf", "./public/fonts/sourceserif4-bold.ttf"],
    "/s/[text]/back": ["./public/fonts/soehne-*.ttf", "./public/fonts/sourceserif4-bold.ttf"],
    "/e/[token]/card": ["./public/fonts/soehne-*.ttf", "./public/fonts/sourceserif4-bold.ttf"],
  },
  // **The fonts answer a sandboxed frame, and only that.** A marketplace shows an NFT's live card
  // (`animation_url`: /w/{id}, /l/{id}; decisions.md #73, part 3) in a sandboxed iframe, where the
  // page has no origin of its own: its requests say `Origin: null`. A font is the one thing a page
  // may not load from another origin without leave, so Chromium and Firefox drew the card in
  // fallback type (measured in all three engines; scripts, styles, and pictures need no leave).
  // The leave is given to `Origin: null` alone: an ordinary site still cannot use these files from
  // its own pages. `Vary` is on every answer, so a cache never hands one request the other's.
  async headers() {
    return [
      { source: "/fonts/:path*", headers: [{ key: "Vary", value: "Origin" }] },
      {
        source: "/fonts/:path*",
        has: [{ type: "header", key: "origin", value: "null" }],
        headers: [{ key: "Access-Control-Allow-Origin", value: "null" }],
      },
    ];
  },
  // The vendored dictionary lives in /data and is imported by the economy lib.
  webpack: (config) => {
    // `wagmi/connectors` is a barrel: importing ANY connector pulls in `baseAccount`, which reaches
    // @base-org/account → @coinbase/cdp-sdk → the @x402/* packages. Those are declared OPTIONAL peers
    // of cdp-sdk and are absent by design — the SDK guards for them at runtime — but webpack still
    // tries to resolve the static import and fails the build. Lexigotchi never uses Base Account
    // payments (we route every write through sendCallsAttributed), so resolve them to empty modules
    // rather than installing four packages we will never call.
    config.resolve.alias = {
      ...config.resolve.alias,
      "@x402/core": false,
      "@x402/evm": false,
      "@x402/extensions": false,
      "@x402/svm": false,
    };
    return config;
  },
};

export default nextConfig;
