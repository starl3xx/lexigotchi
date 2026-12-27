/**
 * Everything the Players tab shows, gathered on the server: every wallet the game has seen, from
 * the chain (each game action's event), the shared world (what each wallet holds now), and the
 * database (sightings, profiles, reminders, listings). Server-only; the route serves it behind the
 * admin gate (lib/admin/serverAuth.ts). The rows themselves are built by the pure playerRows.ts, and
 * the per-player "Reminders and accounts" by the pure playerReach.ts (each read there has its own
 * known-or-not state: a failed read is "?" in the tab, never "no").
 *
 * Like the world scan (lib/world.ts) this reads every event since deploy, so the route caches it for
 * a minute. Times come from the chain: each block's time is interpolated between the deploy block's
 * and the latest block's real timestamps, which is exact while Base keeps a constant block time and
 * costs two block reads instead of one per wallet.
 */
import { getAbiItem, parseAbiItem } from "viem";
import { lettersAbi, rollsAbi, stakingAbi, wordsAbi } from "@/lib/onchain/abis";
import { getLogsAdaptive } from "@/lib/onchain/logs";
import { getPublicClient } from "@/lib/onchain/reads";
import {
  addressOf,
  allAddresses,
  cosmeticsAddress,
  deployBlock,
  isSuiteDeployed,
  itemFeesAddress,
  roleAddresses,
  shopAdapterAddress,
  shopAddress,
  usdcAddress,
  wordTokenAddress,
} from "@/lib/onchain/addresses";
import { OPENS_AT_MS } from "@/lib/opening";
import { NETWORK } from "@/lib/onchain/network";
import { scanWorld } from "@/lib/world";
import { isCampaignConfigured } from "@/lib/db/client";
import { allSightings } from "@/lib/db/sightings";
import { isMissingTable } from "@/lib/db/profiles";
import { addedMiniAppFids, farcasterUserCounts, gameWalletRows, listingCounts, profileFlags, pushBrowserCounts, reminderPrefRows } from "@/lib/db/adminReads";
import { linkMapFrom, loadLinkMapStrict, type LinkMap } from "@/lib/db/walletLinks";
import { fidsByAddressesDetailed } from "@/lib/neynar";
import { coinbaseVerifiedMany } from "@/lib/onchain/verifications";
import { playerFaces } from "@/lib/profile/faces";
import { chatMemberCount } from "@/lib/telegram";
import { allTelegramLinks } from "@/lib/db/telegramLinks";
import {
  allReferralSightings,
  allVerifiedReferrals,
  type ReferralRecord,
  type ReferralSightingRecord,
} from "@/lib/db/referrals";
import { serverKeys } from "./serverKeys";
import { emailSwitch, farcasterNotifySwitch, telegramRemindersSwitch, webPushSwitch } from "./switches";
import { buildReachRows, reachSummary, type ReachRow, type ReachSummary } from "./playerReach";
import { buildReferrals, type ReferralsPayload } from "./playerReferrals";
import {
  buildPlayerRows,
  emptyActivity,
  funnelOf,
  groupPlayers,
  hasTrace,
  newSince,
  sightingsSince,
  type ChainActivity,
  type Funnel,
  type Holdings,
  type PlayerGroup,
  type ProfileFlags,
  type SightingInput,
} from "./playerRows";

const ZERO = "0x0000000000000000000000000000000000000000";
const DAY_MS = 86_400_000;

/**
 * The events, from the contracts' own ABIs: a hand-written signature that differs by one type is a
 * different topic, and matches nothing. `Claimed` was written with `bool uppercase` (the contract's
 * is `uint8 upperMask`), so no claim was ever counted (tests/admin-players.test.ts).
 */
export const EV = {
  committed: getAbiItem({ abi: lettersAbi, name: "Committed" }),
  revealed: getAbiItem({ abi: lettersAbi, name: "Revealed" }),
  claimed: getAbiItem({ abi: wordsAbi, name: "Claimed" }),
  rollCommitted: getAbiItem({ abi: rollsAbi, name: "RollCommitted" }),
  rollSucceeded: getAbiItem({ abi: rollsAbi, name: "RollSucceeded" }),
  staked: getAbiItem({ abi: stakingAbi, name: "Staked" }),
  fed: getAbiItem({ abi: stakingAbi, name: "Fed" }),
  transfer: parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)"),
};

export type SourceState = "ok" | "not_migrated" | "no_database" | "no_deployment" | "error";

export interface PlayersPayload {
  ok: true;
  at: number;
  network: { id: number; name: string; isTestnet: boolean };
  /** On Base: the opening (ms). Only players with a trace since then are here. Null on a testnet: everyone. */
  since: number | null;
  sources: { chain: SourceState; sightings: SourceState; database: SourceState; names: SourceState };
  /** Members of the Telegram group (bots and the operator included), or null. */
  telegram: { members: number | null };
  farcaster: { users: number; added: number } | null;
  /** Counted by player: linked wallets are one player. */
  funnel: Funnel;
  /**
   * Which funnel steps were read whole. False: a read this step counts failed, so its number is a
   * floor at best and the tab shows "?" (unknown is not "no"). For `any`, a lower bound.
   */
  funnelKnown: Record<keyof Funnel, boolean>;
  newPlayers: { day: number; week: number };
  /** Wallets seen, the team's left out. */
  wallets: number;
  /** One per player (lib/admin/playerRows.ts groupPlayers), the most recent first. */
  players: PlayerGroup[];
  /**
   * Every read that finds a player by name came back whole: who they are, what they hold, their linked
   * and game wallets, and all the names. False: a name could be missing, or shared by someone unseen.
   */
  findable: boolean;
  /** Per player: linked accounts, reminder channels, and reminder choices (lib/admin/playerReach.ts). */
  reach: {
    rows: ReachRow[];
    summary: ReachSummary;
    /** What couldn't be read, in words, for the tab's banner: those facts show "?". */
    unread: string[];
    /** Whether each channel is switched on for everyone (lib/admin/switches.ts). */
    channelsOn: { farcaster: boolean; browser: boolean; email: boolean; telegram: boolean };
  };
  /** Referral links used (`?ref=`) and each referred player's in-game activity (lib/admin/playerReferrals.ts). */
  referrals: ReferralsPayload;
}

/** A slow outside read (Neynar, a mainnet RPC) must not hold the tab: past `ms` it counts as unread. */
function within<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer in ${ms} ms`)), ms);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}
const OUTSIDE_READ_MS = 8_000;

/** Each wallet's game actions since deploy, from the contracts' events. */
async function scanActivity(): Promise<Map<string, ChainActivity>> {
  const client = getPublicClient();
  const fromBlock = deployBlock();
  const toBlock = await client.getBlockNumber();
  // getLogsAdaptive: one event a read, and a span the RPC refuses is halved, so a public RPC works too.
  const logs = <E extends (typeof EV)[keyof typeof EV]>(address: `0x${string}`, event: E, args?: Record<string, unknown>) =>
    getLogsAdaptive(client, { address, event, fromBlock, toBlock, args });
  const [first, last, committed, revealed, claimed, rollCommitted, rollSucceeded, staked, fed, faucet] = await Promise.all([
    client.getBlock({ blockNumber: fromBlock }),
    client.getBlock({ blockNumber: toBlock }),
    logs(addressOf("letters"), EV.committed),
    logs(addressOf("letters"), EV.revealed),
    logs(addressOf("words"), EV.claimed),
    logs(addressOf("rolls"), EV.rollCommitted),
    logs(addressOf("rolls"), EV.rollSucceeded),
    logs(addressOf("staking"), EV.staked),
    logs(addressOf("staking"), EV.fed),
    // The faucet exists only on testnet ($WORD there is a mock anyone can mint). On mainnet the token
    // is the real one, and scanning its every transfer since deploy would time out.
    NETWORK.isTestnet ? logs(wordTokenAddress(), EV.transfer, { from: ZERO }) : Promise.resolve([]),
  ]);

  const b0 = Number(fromBlock);
  const t0 = Number(first.timestamp) * 1000;
  const span = Number(toBlock) > b0 ? (Number(last.timestamp) * 1000 - t0) / (Number(toBlock) - b0) : 0;
  const timeOf = (bn: bigint | null) => Math.round(t0 + (Number(bn ?? fromBlock) - b0) * span);

  const out = new Map<string, ChainActivity>();
  const touch = (who: unknown, bn: bigint | null): ChainActivity | null => {
    if (typeof who !== "string") return null;
    const a = who.toLowerCase();
    const t = timeOf(bn);
    const cur = out.get(a) ?? emptyActivity(t);
    cur.first = Math.min(cur.first, t);
    cur.last = Math.max(cur.last, t);
    out.set(a, cur);
    return cur;
  };

  for (const l of committed) {
    const c = touch(l.args.buyer, l.blockNumber);
    if (c) {
      if (Number(l.args.count ?? 0) > 1) c.packs += 1;
      else c.dailies += 1;
    }
  }
  for (const l of revealed) {
    const c = touch(l.args.buyer, l.blockNumber);
    if (c) c.reveals += 1;
  }
  for (const l of claimed) {
    const c = touch(l.args.owner, l.blockNumber);
    if (c) c.claims += 1;
  }
  for (const l of rollCommitted) {
    const c = touch(l.args.owner, l.blockNumber);
    if (c) c.rolls += 1;
  }
  for (const l of rollSucceeded) {
    const c = touch(l.args.owner, l.blockNumber);
    if (c) c.rollWins += 1;
  }
  for (const l of staked) {
    const c = touch(l.args.staker, l.blockNumber);
    if (c) c.stakes += 1;
  }
  for (const l of fed) {
    const c = touch(l.args.staker, l.blockNumber);
    if (c) c.feeds += 1;
  }
  for (const l of faucet) {
    const c = touch(l.args.to, l.blockNumber);
    if (c) c.faucet += 1;
  }
  return out;
}

/**
 * The team's own wallets: the console's allowlist, TEAM_WALLETS (the team's other wallets, marked
 * without being let in), the registry's roles, and the server's keys.
 */
export function operatorWallets(): Set<string> {
  const out = new Set<string>();
  for (const list of [process.env.NEXT_PUBLIC_ADMIN_WALLETS, process.env.TEAM_WALLETS])
    for (const a of (list ?? "").split(",")) if (a.trim()) out.add(a.trim().toLowerCase());
  for (const a of Object.values(roleAddresses())) out.add(a);
  for (const k of serverKeys()) if (k.address) out.add(k.address);
  return out;
}

/**
 * Is this wallet the team's: one of theirs, or linked into an account with one of theirs (the same
 * line `groupPlayers` draws)? Give it the link table read strictly, or a linked wallet is missed.
 */
export function teamWallet(links: LinkMap, team: ReadonlySet<string> = operatorWallets()): (address: string) => boolean {
  const accounts = new Set([...team].map((w) => links.accountOf(w)));
  return (address) => team.has(address.toLowerCase()) || accounts.has(links.accountOf(address));
}

export async function loadPlayers(): Promise<PlayersPayload> {
  const live = isSuiteDeployed();
  const db = isCampaignConfigured();
  const since = NETWORK.isTestnet ? null : OPENS_AT_MS;
  const sources: PlayersPayload["sources"] = {
    chain: live ? "ok" : "no_deployment",
    sightings: db ? "ok" : "no_database",
    database: db ? "ok" : "no_database",
    names: "ok",
  };

  const chainP: Promise<[Map<string, ChainActivity>, Holdings]> = live
    ? Promise.all([scanActivity(), scanWorld()]).then(([a, w]) => [a, { letters: w.letters, words: w.words }] as [Map<string, ChainActivity>, Holdings])
    : Promise.resolve([new Map(), { letters: {}, words: [] }]);
  const chain = await chainP.catch((err) => {
    console.error("[admin/players] chain scan failed:", (err as Error).message?.slice(0, 200));
    sources.chain = "error";
    return [new Map(), { letters: {}, words: [] }] as [Map<string, ChainActivity>, Holdings];
  });

  let sightings: SightingInput[] = [];
  let profiles: ProfileFlags[] = [];
  let pushBrowsers = new Map<string, number>();
  let listings = new Map<string, number>();
  let farcaster: PlayersPayload["farcaster"] = null;
  let telegram = new Set<string>();
  // For the per-player section: which of these reads came back whole (a missing table counts: it's empty).
  let telegramKnown = false;
  let profilesKnown = false;
  let pushKnown = false;
  let links: LinkMap | null = null;
  let prefs: { account: string; kinds: unknown; emailCadence: unknown }[] | null = null;
  let addedFids: Set<number> | null = null;
  let chosen: Map<string, string> | null = null;
  let verifiedRefs: ReferralRecord[] | null = null;
  let seenRefs: ReferralSightingRecord[] | null = null;
  if (db) {
    // Who linked Telegram for reminders: whether, never which account. Empty before migration 0020.
    try {
      telegram = new Set((await allTelegramLinks()).map((l) => l.account.toLowerCase()));
      telegramKnown = true;
    } catch (err) {
      console.error("[admin/players] Telegram links unread:", (err as Error).message?.slice(0, 200));
    }
    // Linked wallets, reminder choices, mini app adds, game wallets, and referrals: each may fail alone.
    const [l, pr, ad, gw, vr, sr] = await Promise.allSettled([
      (async () => {
        try {
          return await loadLinkMapStrict();
        } catch (err) {
          if (isMissingTable(err)) return linkMapFrom([]); // before migration 0008: nobody linked a wallet
          throw err;
        }
      })(),
      reminderPrefRows(),
      addedMiniAppFids(),
      gameWalletRows(),
      allVerifiedReferrals(),
      allReferralSightings(),
    ]);
    if (l.status === "fulfilled") links = l.value;
    if (pr.status === "fulfilled") prefs = pr.value.value;
    if (ad.status === "fulfilled") addedFids = new Set(ad.value.value);
    if (gw.status === "fulfilled") chosen = gw.value.value;
    if (vr.status === "fulfilled") verifiedRefs = vr.value;
    if (sr.status === "fulfilled") seenRefs = sr.value;
    for (const [what, r] of [
      ["wallet links", l],
      ["reminder choices", pr],
      ["mini app adds", ad],
      ["game wallets", gw],
      ["verified referrals", vr],
      ["referral sightings", sr],
    ] as const)
      if (r.status === "rejected") console.error(`[admin/players] ${what} unread:`, String((r.reason as Error)?.message ?? r.reason).slice(0, 200));
    try {
      sightings = (await allSightings()).map((s) => ({
        address: s.address,
        firstSeenAt: s.firstSeenAt.getTime(),
        lastSeenAt: s.lastSeenAt.getTime(),
        daysSeen: s.daysSeen,
        firstVia: s.firstVia,
        lastVia: s.lastVia,
        fid: s.fid,
      }));
      if (since !== null) sightings = sightingsSince(sightings, since);
    } catch (err) {
      sources.sightings = isMissingTable(err) ? "not_migrated" : "error";
    }
    try {
      const [p, push, lst, fc] = await Promise.all([profileFlags(), pushBrowserCounts(), listingCounts(), farcasterUserCounts()]);
      profiles = p.value;
      pushBrowsers = push.value;
      profilesKnown = true;
      pushKnown = true;
      listings = lst.value;
      farcaster = fc.missing ? null : fc.value;
      if (p.missing || push.missing || lst.missing) sources.database = "not_migrated";
    } catch (err) {
      console.error("[admin/players] database read failed:", (err as Error).message?.slice(0, 200));
      sources.database = "error";
    }
  }

  const [activity, holdings] = chain;
  // Every contract the game deploys is left out of the rows, the Shop's included: the Shop, its
  // Cosmetics, ItemFees, the swap adapter, and USDC each move tokens, so each was showing as a player.
  const shopSide = [shopAddress(), cosmeticsAddress(), itemFeesAddress(), shopAdapterAddress(), usdcAddress()].filter((a): a is `0x${string}` => !!a);
  const contracts = new Set<string>(live ? [...Object.values(allAddresses()), wordTokenAddress(), ...shopSide].map((a) => a.toLowerCase()) : []);
  contracts.add(ZERO);

  // Everyone who might be a row, for the account and name lookups.
  const addresses = [
    ...new Set([
      ...sightings.map((s) => s.address),
      ...activity.keys(),
      ...profiles.map((p) => p.address),
      ...pushBrowsers.keys(),
      ...listings.keys(),
      ...Object.keys(holdings.letters),
      ...holdings.words.map((w) => w.owner),
    ].map((a) => a.toLowerCase())),
  ].filter((a) => !contracts.has(a));

  // Also resolve names for referral accounts (raw and canonical, e.g. a referrer not yet on mainnet).
  const referralAddresses = [
    ...(verifiedRefs ?? []).flatMap((r) => [r.referrer, r.invitee]),
    ...(seenRefs ?? []).flatMap((r) => [r.referrer, r.invitee]),
  ]
    .flatMap((a) => {
      const low = a.toLowerCase();
      return links ? [low, links.accountOf(low).toLowerCase()] : [low];
    })
    .filter((a) => !contracts.has(a));
  const faceAddresses = [...new Set([...addresses, ...referralAddresses])];

  // Linked wallets (migration 0008) and public names, resolved the way the game resolves them
  // (lib/profile/faces.ts). Neither may fail the tab.
  let accountFor = new Map<string, string>();
  let faces: Record<string, { username: string; pfpUrl: string | null; source?: string }> = {};
  // Every wallet of every player (their linked wallets too), for Farcaster ids and Coinbase checks.
  const everyWallet = [...new Set(addresses.flatMap((a) => (links ? links.walletsOf(links.accountOf(a)) : [a])).map((a) => a.toLowerCase()))].filter(
    (a) => !contracts.has(a),
  );
  const [facesRead, fidsRead, coinbaseRead] = await Promise.allSettled([
    playerFaces(faceAddresses),
    within(fidsByAddressesDetailed(everyWallet), OUTSIDE_READ_MS),
    within(coinbaseVerifiedMany(everyWallet), OUTSIDE_READ_MS),
  ]);
  if (facesRead.status === "fulfilled") {
    accountFor = facesRead.value.accountFor;
    faces = facesRead.value.profiles;
  } else {
    sources.names = "error";
  }
  const fids = fidsRead.status === "fulfilled" ? fidsRead.value : { fids: new Map<string, number[]>(), answered: false };
  if (coinbaseRead.status === "rejected") console.error("[admin/players] Coinbase checks unread:", String((coinbaseRead.reason as Error)?.message ?? coinbaseRead.reason).slice(0, 200));

  const operators = operatorWallets();
  const accountOf = (a: string) => (links ? links.accountOf(a) : (accountFor.get(a.toLowerCase()) ?? a.toLowerCase()));
  const rows = buildPlayerRows({
    operators,
    contracts,
    sightings,
    chain: activity,
    holdings,
    profiles,
    pushBrowsers,
    listings,
    telegram,
    // The link table read strictly, when it could be read: the same answer groupPlayers lists wallets
    // by. The names' lookup is only the fallback, since it reads a failure as "no links" silently.
    accountOf,
    faces,
  });
  // One grouping for both tables (lib/admin/playerRows.ts groupPlayers): the reminders are built from it.
  const grouped = groupPlayers(rows, links ? (account) => links!.walletsOf(account) : undefined, chosen ?? undefined);
  // On Base, a profile or a reminder from the beta is not a player until they turn up here.
  const players = since === null ? grouped : grouped.filter(hasTrace);
  const referrals = buildReferrals({
    players,
    verified: verifiedRefs,
    sightings: seenRefs,
    accountOf,
    faces,
    operators,
    since,
  });
  const reachRows = buildReachRows({
    players,
    profiles: profilesKnown ? profiles : null,
    pushBrowsers: pushKnown ? pushBrowsers : null,
    telegram: telegramKnown ? telegram : null,
    prefs,
    farcaster: { fidsOf: fids.fids, answered: fids.answered },
    addedFids,
    coinbase: coinbaseRead.status === "fulfilled" ? coinbaseRead.value : null,
  });
  const unread = [
    !db && "the database (DATABASE_URL unset)",
    db && !profilesKnown && "X and email",
    db && !pushKnown && "browser push",
    db && !telegramKnown && "Telegram",
    db && !links && "linked wallets",
    db && !prefs && "reminder choices",
    db && !addedFids && "who added the mini app",
    !fids.answered && "Farcaster ids (Neynar)",
    coinbaseRead.status === "rejected" && "Coinbase verification",
  ].filter((x): x is string => typeof x === "string");

  const now = Date.now();
  return {
    ok: true,
    at: now,
    network: { id: NETWORK.id, name: NETWORK.name, isTestnet: NETWORK.isTestnet },
    since,
    sources,
    telegram: { members: await chatMemberCount() },
    farcaster,
    funnel: funnelOf(players),
    funnelKnown: (() => {
      // No deployment is a fact (nobody did anything onchain), not an unread chain.
      const chainOk = sources.chain === "ok" || sources.chain === "no_deployment";
      // Without a database there are no profiles, sightings, or links to count: those steps are unread.
      const profilesOk = db && profilesKnown;
      const reachOk = profilesOk && pushKnown && telegramKnown;
      return {
        any: chainOk && profilesOk && sources.sightings === "ok" && telegramKnown,
        seen: sources.sightings === "ok",
        faucet: chainOk,
        letters: chainOk,
        words: chainOk,
        rolls: chainOk,
        staked: chainOk,
        linkedX: profilesOk,
        email: profilesOk,
        reminders: reachOk,
        telegram: db && telegramKnown,
        listings: profilesOk, // read in the same call as the profiles
      };
    })(),
    newPlayers: { day: newSince(players, now, DAY_MS), week: newSince(players, now, 7 * DAY_MS) },
    wallets: rows.filter((r) => !r.operator && (since === null || hasTrace(r))).length,
    players,
    findable:
      sources.chain === "ok" &&
      sources.sightings === "ok" &&
      profilesKnown &&
      links !== null &&
      chosen !== null &&
      facesRead.status === "fulfilled" &&
      facesRead.value.complete,
    reach: {
      rows: reachRows,
      summary: reachSummary(reachRows),
      unread,
      channelsOn: {
        farcaster: farcasterNotifySwitch().on,
        browser: webPushSwitch().on,
        email: emailSwitch().on,
        telegram: telegramRemindersSwitch().on,
      },
    },
    referrals,
  };
}
