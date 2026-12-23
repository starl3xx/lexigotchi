/**
 * Canonical site URL + Farcaster Mini App embed/manifest config, in one place so the `/play`
 * page meta and `/.well-known/farcaster.json` stay in sync.
 *
 * Set `NEXT_PUBLIC_URL` to the deployed origin (no trailing slash). The `accountAssociation` proof
 * is domain-specific (signed for lexigotchi.fun) and baked into `farcasterManifest()` below; the
 * FARCASTER_HEADER / FARCASTER_PAYLOAD / FARCASTER_SIGNATURE env vars override it if needed.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_URL ?? "https://lexigotchi.vercel.app").replace(/\/$/, "");
export const SPLASH_BG = "#f4ead2"; // game's aged-paper cream
/** The game's own X account. Posts go out through Typefully (social set 372033), not the X API. */
export const X_HANDLE = "lexigotchi";
export const X_URL = `https://x.com/${X_HANDLE}`;
/**
 * The players' Telegram group invite link, kept inside `/play` (never on public landing/docs) so
 * players who connect a wallet can find the group. Override via `NEXT_PUBLIC_TELEGRAM_GROUP_URL`
 * to rotate or clear the invite without a code change.
 */
export const TELEGRAM_GROUP_URL = (
  process.env.NEXT_PUBLIC_TELEGRAM_GROUP_URL ?? "https://t.me/+4wcJ7YNwIUY3NjIx"
).trim();
/** The player docs (docs-site/, Mintlify), proxied at /docs by the rewrites in vercel.json. Absolute,
 *  because a mini-app host opens links with sdk.actions.openUrl, and `next dev` has no rewrites. */
export const DOCS_URL = "https://lexigotchi.fun/docs";
/** The Terms of Service and the Privacy Policy (decisions.md #96). Absolute, as DOCS_URL is, so a host opens them with openUrl. */
export const TERMS_URL = "https://lexigotchi.fun/terms";
export const PRIVACY_URL = "https://lexigotchi.fun/privacy";
/** Base's list of Base Sepolia ETH faucets (testnet gas). The same page docs-site/contracts.mdx links. */
export const BASE_SEPOLIA_FAUCETS_URL = "https://docs.base.org/base-chain/network-information/network-faucets";

/**
 * The game is closed, and says "Coming soon" (`NEXT_PUBLIC_PRELAUNCH === "1"`):
 * - `/play` shows the `PreLaunchScreen` INSTEAD of the game: a page for everyone on the web, and a
 *   checklist (add the app, share a cast) inside Farcaster.
 * - The landing page and every other page's play link say "Coming soon". The landing page and `/play`
 *   count down to the opening hour (lib/opening).
 * - Nothing goes out by itself: no X post, no Telegram group post, and no player reminder on any
 *   channel (`isPrelaunch` in the senders). A reminder would send a player to a closed game.
 * Unset/empty (or anything other than "1") = the game is open, the failure-open default. `/admin`,
 * the keeper's chain jobs, and the contracts are unaffected. It is read at build time, so a change
 * takes effect in the next build. Remove it to open the game.
 */
export const PRELAUNCH = process.env.NEXT_PUBLIC_PRELAUNCH === "1";

/** The same switch, asked at call time: for the server's senders (and so a test can set it). */
export function isPrelaunch(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NEXT_PUBLIC_PRELAUNCH === "1";
}

/**
 * Base App mini-app identifier, emitted as `<meta name="base:app_id">` in the `/play` head so the
 * Base App associates the rendered page with its registered mini app (the Base-app analogue of the
 * Farcaster `accountAssociation` below). Baked in so it works without env config; `BASE_APP_ID`
 * overrides it for other environments.
 */
export const BASE_APP_ID = process.env.BASE_APP_ID ?? "6a42a441852494bd76e6a47d";

/**
 * The game's own link picture (`/embed-image`: the lockup on paper, and the line under it), by the
 * address every page, embed, and manifest names it by. It is the picture of every link that has no
 * picture of its own: the landing page, the game, the collab pitch page, a 404.
 *
 * **Raise `SITE_CARD_LOOK` whenever that picture's look changes.** X, Farcaster, Telegram, and the
 * rest keep a picture by its ADDRESS, and they keep it for good (the route itself answers
 * "immutable" for a year, which is right for an address that names its look). The picture became
 * the lockup on 2026-11-27 (decisions.md #56, part 2) at the address it had since June, and a link
 * to a page that was made a day LATER (the collab pitch) still drew June's four letters in Telegram: the
 * page was new to Telegram and the picture's address was not. Only a new address reaches those
 * copies. lib/showcase CARD_LOOK is the same rule for a word's card.
 *
 * tests/site-card.test.ts fails when the picture's source changes and this number does not, and
 * when anything names the picture by another address.
 *
 * 2 = the lockup alone (#56, part 2). 1, with no number in the address, was the four letters.
 */
export const SITE_CARD_LOOK = 3;
/** The picture's address on this site: for a page's metadata, which resolves it against the site. */
export const SITE_CARD_PATH = `/embed-image?v=${SITE_CARD_LOOK}`;
/** The same, whole: for an embed or a manifest, which must carry a full address. */
export const SITE_CARD_URL = `${SITE_URL}${SITE_CARD_PATH}`;
/** The picture as a page's `openGraph.images` entry (X's picture is taken from it too). */
export const SITE_CARD_IMAGE = { url: SITE_CARD_PATH, width: 1200, height: 800, alt: "Lexigotchi" } as const;

/** The button under a shared link in a Farcaster client. A client keeps a cast's card, so a link shared while the game is closed may go on saying so. */
const LAUNCH_BUTTON = PRELAUNCH ? "Coming soon" : "Play Lexigotchi";

const launchAction = (type: "launch_miniapp" | "launch_frame") => ({
  type,
  name: "Lexigotchi",
  url: `${SITE_URL}/play`,
  splashImageUrl: `${SITE_URL}/icon-image`,
  splashBackgroundColor: SPLASH_BG,
});

/** The `fc:miniapp` share-embed (current spec). `frameEmbed` is the legacy `fc:frame` alias. */
export const miniAppEmbed = {
  version: "1",
  imageUrl: SITE_CARD_URL,
  button: { title: LAUNCH_BUTTON, action: launchAction("launch_miniapp") },
};
export const frameEmbed = {
  version: "1",
  imageUrl: SITE_CARD_URL,
  button: { title: LAUNCH_BUTTON, action: launchAction("launch_frame") },
};

/** The same launch card with another picture: a Showcase share's word in its scene (lib/showcase). */
export function embedsWithImage(imageUrl: string) {
  return {
    miniapp: { ...miniAppEmbed, imageUrl },
    frame: { ...frameEmbed, imageUrl },
  };
}

/**
 * Neynar's hosted mini-app webhook. Pointing `webhookUrl` here hands Neynar the whole notification
 * token lifecycle — JFS verification, the per-(client, app, FID) token store, Warpcast/Base App
 * fan-out, and invalidation on remove/disable — so we never store a token ourselves and send by FID
 * instead (`src/lib/notify/send.ts`).
 *
 * DERIVED, NOT PASTED. The UUID in this URL *is* the Neynar app's client ID — the same one SIWN
 * already uses. Building it from `NEXT_PUBLIC_NEYNAR_CLIENT_ID` means the manifest cannot drift
 * from the app it authenticates against, and there is no second copy to update. The fallback is
 * Lexigotchi's own client ID (public by design — it ships in the browser bundle).
 */
export const NEYNAR_CLIENT_ID =
  process.env.NEXT_PUBLIC_NEYNAR_CLIENT_ID ?? "9c8a6797-250e-4b54-ad22-039930877e8c";
export const NOTIFICATION_WEBHOOK_URL = `https://api.neynar.com/f/app/${NEYNAR_CLIENT_ID}/event`;

const miniappConfig = {
  version: "1",
  name: "Lexigotchi",
  iconUrl: `${SITE_URL}/icon-image`,
  homeUrl: `${SITE_URL}/play`,
  webhookUrl: NOTIFICATION_WEBHOOK_URL,
  imageUrl: SITE_CARD_URL,
  buttonTitle: LAUNCH_BUTTON,
  splashImageUrl: `${SITE_URL}/icon-image`,
  splashBackgroundColor: SPLASH_BG,
  subtitle: "Raise letters. Own words.",
  // NB: the Farcaster manifest validator rejects special chars (incl. `$` and `—`) in `description`.
  // Keep this to plain text — letters, spaces, commas, periods, hyphens only.
  // The messaging guide's line (docs/messaging.md): a word-pet game, never a comparison to another
  // game (decisions.md #24), in the description or the tags.
  description: "A word-pet game on Base. Collect letters, raise them, and spell words only you can own.",
  primaryCategory: "games",
  tags: ["game", "word", "collection", "base", "pets"],
};

/**
 * The signed domain-manifest association for `lexigotchi.fun` — PUBLIC (it's served in the manifest),
 * generated with the Farcaster manifest tool and signed by the app's custody key (FID 6500). Baked in
 * so the manifest works without env config and stays version-controlled; env vars override it.
 * Regenerate + replace all three if the canonical domain ever changes (the payload encodes the domain).
 */
const ACCOUNT_ASSOCIATION = {
  header: "eyJmaWQiOjY1MDAsInR5cGUiOiJhdXRoIiwia2V5IjoiMHgzQ2VlNjMwMDc1REM1ODZENUJGZEZBODFGM2EyZDc3OTgwRjBkMjIzIn0",
  payload: "eyJkb21haW4iOiJsZXhpZ290Y2hpLmZ1biJ9",
  signature: "7QYqefY/k4mcO6xOzIXXnLc2n23S2DeB6xdx8C3ZXcMoxduL/7zEwJQDka+fc2q/UfoNOg7Ax+K3kFKDSrn5gBw=",
};

/** The full `/.well-known/farcaster.json` body. accountAssociation is baked in (env overrides). */
export function farcasterManifest() {
  return {
    accountAssociation: {
      header: process.env.FARCASTER_HEADER ?? ACCOUNT_ASSOCIATION.header,
      payload: process.env.FARCASTER_PAYLOAD ?? ACCOUNT_ASSOCIATION.payload,
      signature: process.env.FARCASTER_SIGNATURE ?? ACCOUNT_ASSOCIATION.signature,
    },
    miniapp: miniappConfig,
    frame: miniappConfig, // legacy alias for clients that still read `frame`
  };
}
