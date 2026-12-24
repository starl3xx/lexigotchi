import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Sound is dark without its files (src/lib/sound.ts, decisions.md #49 part 4, #124): the switch
  // shows only where the sound banks are in this build, or NEXT_PUBLIC_SOUND_BASE names the root
  // URL serving the bank folders (mail/, roll/, ascend/, word/).
  // NEXT_PUBLIC_BUILD_ID pins a deterministic build stamp on Vercel deploys (empty in local dev)
  // so long-lived tabs and Farcaster mini-app sessions can gently prompt players to refresh after
  // a new version ships.
  env: {
    NEXT_PUBLIC_SOUND_READY: process.env.NEXT_PUBLIC_SOUND_BASE || existsSync(join(here, "public/sfx/mail/drop.mp3")) ? "1" : "",
    NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || "",
  },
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
  // picture (src/app/s/[text]/back) reads the serif and two Söhne files the same way, and so does
  // the X job, which draws the daily reveal's picture (src/app/_og/revealPicture).
  outputFileTracingIncludes: {
    "/s/[text]/card": ["./public/fonts/soehne-*.ttf", "./public/fonts/sourceserif4-bold.ttf"],
    "/s/[text]/back": ["./public/fonts/soehne-*.ttf", "./public/fonts/sourceserif4-bold.ttf"],
    "/c/[address]/card": ["./public/fonts/soehne-*.ttf", "./public/fonts/sourceserif4-bold.ttf"],
    "/e/[token]/card": ["./public/fonts/soehne-*.ttf", "./public/fonts/sourceserif4-bold.ttf"],
    // The X job draws the daily reveal's picture itself (app/_og/revealPicture; decisions.md #130).
    "/api/cron/x-posts": ["./public/fonts/soehne-*.ttf", "./public/fonts/sourceserif4-bold.ttf"],
  },
  // **The fonts are the game's own, and other sites may not use them** (the owner, 2026-11-29,
  // of the font files being open to any site: "yeah, make the change"). Söhne is a paid font.
  //
  // A page may not use a font file from another site unless the file's answer gives it leave
  // (`Access-Control-Allow-Origin`). Vercel gives every static file that leave for EVERY site by
  // its own default (`*`; measured on production, 2026-11-29). This rule replaces it, for the
  // font files only, with one fixed answer: `null`.
  // - **The game's own pages need no leave:** a page on lexigotchi.fun loading lexigotchi.fun's
  //   fonts is the same site, and a browser does not ask.
  // - **`null` is a sandboxed frame:** a marketplace shows an NFT's live card (`animation_url`:
  //   /w/{id}, /l/{id}; decisions.md #73, part 3) in a sandboxed iframe, where the page has no
  //   origin of its own and its requests say `Origin: null`. Without leave, Chromium and Firefox
  //   drew the card in fallback type (measured in all three engines).
  // - **Every other site is refused, in Chromium and Firefox:** its origin is never `null`, so
  //   the browser will not use the file (measured: Chrome's engine and Firefox's refuse it).
  // - **Safari asks for no leave at all.** WebKit has never applied this check to fonts, and
  //   calls that deliberate (WebKit bugs 86817 and 230492; measured: its engine used the file for
  //   another site with this rule in place). No answer of ours changes that. A Referer check
  //   could, but a site can send no Referer, and it would cost a function on every font request:
  //   not done. (And nothing stops a person downloading a font a site uses.)
  // One fixed answer, the same for every request: a cache can never hand one site another's.
  async headers() {
    return [{ source: "/fonts/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "null" }] }];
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
