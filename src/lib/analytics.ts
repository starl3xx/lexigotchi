/**
 * Visit counts (decisions.md #140): how many people open the site, where they came from, and how far
 * they get: to their first pack, a linked account, a first word, a first stake, and reminders. Sent from the browser to TelemetryDeck, which counts them.
 *
 * **Our own request, never TelemetryDeck's script.** Their script loads from their server with no
 * fixed version, and a page where people sign transactions runs no code that somebody else can
 * change. It also sends the page's whole address. This sends one small JSON object that names
 * exactly what is below, to the endpoint their script uses
 * (https://docs.telemetrydeck.com/ingest/v3/).
 *
 * **What never leaves:** a wallet address, a Farcaster ID, a name, an email, a word, or a collab
 * page's name. The type of `count` allows only fixed values, a page is sent by its kind ("/s", never
 * "/s/zippy"), only the campaign tags are read from the address, and the page that linked here is
 * sent as its site alone. It writes no cookie and no browser storage.
 *
 * **It never gets in the way:** nothing waits for it and it never throws. That matters in
 * `buyPack`, where a throw after the wallet's send would tell the player their pack is stuck.
 *
 * **Only the real site counts.** A preview build, a local server, and a test send nothing.
 *
 * /privacy says all of this. A new event or a new field changes that page in the same PR
 * (.claude/rules/legal.md).
 */
import { hostAnswered } from "./miniAppHost";

/** Public, as every web app's ID is: it is in each request the browser sends. */
export const TELEMETRYDECK_APP_ID = "6B86C962-8CA7-4D5C-85EB-49A1066FE616";
export const TELEMETRYDECK_ENDPOINT = "https://nom.telemetrydeck.com/v3/w/";
/** The one host that counts. */
export const COUNTED_HOST = "lexigotchi.fun";

/** The kinds of page that are counted: the landing page, the game, and a shared word's page. */
export type CountedPage = "/" | "/play" | "/s";

/** The steps to a first pack and on to a player who comes back, and the only things that can be said about each. */
export interface CountedSteps {
  /** The list of wallets opened, or a wallet's own button was pressed. */
  connectOpened: { via: "modal" | "coinbase" | "farcaster" };
  /** A wallet is connected. `before`: this browser has played with it on an earlier visit. */
  walletConnected: { before: "yes" | "no" };
  /** The pack's button was pressed, and the wallet is about to ask. */
  packStarted: { pack: "paid" | "free" };
  /** The pack is on the chain. */
  packBought: { pack: "paid" | "free" };
  /**
   * Somebody signed in with Farcaster on the web, or linked X. A Farcaster sign-in lasts as long as
   * the tab, so a returning player's counts again: who is linked is the database's to say.
   */
  accountProved: { account: "farcaster" | "x" };
  /** A claimed word is on the chain. `first`: the account had spelled none before. */
  wordSpelled: { first: "yes" | "no" | "unknown" };
  /** A word is staked. `others`: another of the player's words was staked already. */
  wordStaked: { others: "yes" | "no" };
  /** A way to be reminded was switched on (for Farcaster, the app was added). */
  remindersOn: { by: "browser" | "email" | "telegram" | "farcaster" };
}

const CAMPAIGN_TAGS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;

/** A campaign tag's value, or null for anything that isn't a plain short label (an address, an email). */
function plainTag(value: string | null): string | null {
  if (!value || !/^[\w.-]{1,40}$/.test(value)) return null;
  return /0x[0-9a-f]{6,}/i.test(value) ? null : value;
}

/** The page's address as it is sent: its kind, and its campaign tags. */
export function countedUrl(page: CountedPage, search: string): string {
  const from = new URLSearchParams(search);
  const url = new URL(page, `https://${COUNTED_HOST}`);
  for (const tag of CAMPAIGN_TAGS) {
    const value = plainTag(from.get(tag));
    if (value) url.searchParams.set(tag, value);
  }
  return url.href;
}

/** The site that linked here, without the page on it. Empty for a link from Lexigotchi itself. */
export function countedReferrer(referrer: string): string {
  try {
    const { origin, hostname, protocol } = new URL(referrer);
    return hostname === COUNTED_HOST || !/^https?:$/.test(protocol) ? "" : `${origin}/`;
  } catch {
    return "";
  }
}

/**
 * Our own fields, under our own scope. TelemetryDeck fills in plain names itself and its value wins:
 * `host` is the site's name there, so a `host` of ours would be lost (Bugbot on #636).
 *
 * `surface` is asked as each count is sent, because a slow host can answer after the game has
 * started as the web (lib/miniAppHost). Farcaster includes Base App, as in `useViewer`.
 */
function ours(about: Record<string, string> = {}): Record<string, string> {
  const fields = { surface: hostAnswered() ? "farcaster" : "web", ...about };
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [`Lexigotchi.${k}`, v]));
}

function send(event: Record<string, string>) {
  try {
    if (typeof window === "undefined" || window.location.hostname !== COUNTED_HOST) return;
    // A string body goes as text/plain, which needs no preflight; `keepalive` lets it finish when
    // the page is being left.
    void fetch(TELEMETRYDECK_ENDPOINT, {
      method: "POST",
      body: JSON.stringify({ appID: TELEMETRYDECK_APP_ID, ...event }),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* a count is never worth an error */
  }
}

const seen = new Set<CountedPage>();

/** Count a page once for each time the site is loaded. */
export function countPage(page: CountedPage) {
  if (seen.has(page)) return;
  seen.add(page);
  if (typeof window === "undefined") return;
  send({
    url: countedUrl(page, window.location.search),
    referrer: countedReferrer(document.referrer),
    locale: navigator.language,
    ...ours(),
  });
}

/** Count one step in the game. Safe to call anywhere: it returns at once and never throws. */
export function countStep<S extends keyof CountedSteps>(step: S, about: CountedSteps[S]) {
  send({ type: `Lexigotchi.${step}`, url: countedUrl("/play", ""), ...ours(about) });
}
