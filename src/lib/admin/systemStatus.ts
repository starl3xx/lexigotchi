/**
 * The System tab: what this deployment is and holds, in one read. Which game runs, every server key
 * (as its public address, its gas, and whether the contracts point at it), whether the daily keeper
 * is keeping up, every feature switch, and which database migrations are applied. Server-only, and
 * served behind the admin gate (lib/admin/serverAuth.ts): it names the keys and switches this
 * deployment has, which is a map for anyone probing it.
 *
 * Every chain or database read here is allowed to fail on its own; the tab shows what it got.
 */
import { formatEther } from "viem";
import journal from "../../../drizzle/meta/_journal.json";
import { getPublicClient, readChainTime } from "@/lib/onchain/reads";
import { isSuiteDeployed, maybeAddressOf, registryAnswerPool } from "@/lib/onchain/addresses";
import { fullScheduleDays } from "@/lib/answerChain";
import { NETWORK } from "@/lib/onchain/network";
import { isPrelaunch } from "@/lib/site";
import { isChainBacked, isRealEconomy } from "@/lib/onchain/gameMode";
import { answerChainAbi, bountyAbi, jackpotAbi, lettersAbi, prestigeAbi, rollsAbi, stakingAbi, wordsAbi, yieldDistributorAbi } from "@/lib/onchain/abis";
import { isCampaignConfigured } from "@/lib/db/client";
import { schemaState } from "@/lib/db/adminReads";
import { jobsFrom } from "@/lib/keeper/jobList";
import { serverKeys, type ServerKeyRole } from "./serverKeys";
import { featureSwitches, type Switch } from "./switches";

export interface KeyStatus {
  role: ServerKeyRole;
  env: string;
  configured: boolean;
  address: string | null;
  error: string | null;
  /** What it's for, in one line. */
  job: string;
  /** Sends transactions, so it needs ETH for gas. */
  sends: boolean;
  balanceEth: number | null;
  /** The address the contracts expect for this role (the first that answered), when the role exists onchain. */
  onchain: string | null;
  /**
   * true: every contract that names this role names this key. false: at least one names another
   * (`differs`). null: nothing to compare (no key, no suite, the relayer), or a read failed and none
   * differ (`unread`): unknown, never "ready".
   */
  wired: boolean | null;
  /** Whether the role is named onchain at all (the relayer isn't: anyone may send a signed reveal). */
  checked: boolean;
  /** The contracts that name another address for this role. */
  differs: string[];
  /** The contracts whose read failed. */
  unread: string[];
}

/**
 * Every contract view that names a server key's role. One contract per role hid a second that
 * named an old key (Words' claim signer, a priced contract's price keeper).
 */
const ROLE_VIEWS: Record<ServerKeyRole, { name: string; key: Parameters<typeof maybeAddressOf>[0]; abi: readonly unknown[]; fn: string }[]> = {
  signer: [
    { name: "Letters", key: "letters", abi: lettersAbi, fn: "signer" },
    { name: "Rolls", key: "rolls", abi: rollsAbi, fn: "signer" },
    { name: "Staking", key: "staking", abi: stakingAbi, fn: "signer" },
    { name: "Prestige", key: "prestige", abi: prestigeAbi, fn: "signer" },
    { name: "Words (claim signer)", key: "words", abi: wordsAbi, fn: "claimSigner" },
  ],
  keeper: [
    { name: "Jackpot", key: "jackpot", abi: jackpotAbi, fn: "keeper" },
    { name: "YieldDistributor", key: "yieldDistributor", abi: yieldDistributorAbi, fn: "keeper" },
    { name: "Bounty", key: "bounty", abi: bountyAbi, fn: "keeper" },
  ],
  priceKeeper: [
    { name: "Letters", key: "letters", abi: lettersAbi, fn: "priceKeeper" },
    { name: "Words", key: "words", abi: wordsAbi, fn: "priceKeeper" },
    { name: "Rolls", key: "rolls", abi: rollsAbi, fn: "priceKeeper" },
    { name: "Staking", key: "staking", abi: stakingAbi, fn: "priceKeeper" },
    { name: "Prestige", key: "prestige", abi: prestigeAbi, fn: "priceKeeper" },
  ],
  relayer: [],
};

export interface MigrationStatus {
  tag: string;
  applied: boolean | null;
}

export interface SystemPayload {
  ok: true;
  at: number;
  network: { id: number; name: string; isTestnet: boolean; explorer: string };
  game: { chainBacked: boolean; suiteDeployed: boolean; brake: boolean; realEconomy: boolean; closed: boolean };
  keys: KeyStatus[];
  keeper: {
    jobs: string[] | null;
    jobsError: string | null;
    answerSeed: boolean;
    answerDays: number | null;
    /** The answer pool the registry names for this network's AnswerChain (decisions.md #107), and its size. Null: missing or unreadable. */
    answerPool: { version: string; words: number } | null;
    /**
     * Today's chain day (UTC days since the epoch) and the jackpot's last resolved day (the day of
     * the run; 0 = never). `answerReveals` is AnswerChain.revealedDay, which despite its name counts
     * reveals (1, 2, 3…), one per resolve: it is not a day.
     */
    chainDay: number | null;
    jackpotResolvedDay: number | null;
    answerReveals: number | null;
  };
  switches: Switch[];
  database: {
    configured: boolean;
    reachable: boolean;
    tables: string[];
    migrations: MigrationStatus[];
  };
}

const KEY_JOBS: Record<ServerKeyRole, { job: string; sends: boolean }> = {
  signer: { job: "Signs letter draws, roll and prestige outcomes, and daily vouchers. Sends nothing.", sends: false },
  relayer: { job: "Finishes every roll, every ascension attempt, and every pack on the server (Rolls.reveal, Prestige.reveal, Letters.reveal), so the player confirms once and no wallet prompt lands mid-result.", sends: true },
  keeper: { job: "The daily cron: resolves the jackpot, opens yield and bounty epochs, and pays every share out.", sends: true },
  priceKeeper: { job: "Moves the onchain prices toward their USD targets (repeg).", sends: true },
};

async function keyStatuses(): Promise<KeyStatus[]> {
  const keys = serverKeys();
  const client = isSuiteDeployed() ? getPublicClient() : null;
  /** Each contract's answer for the role: an address, or null when the read failed. */
  const readRole = async (role: ServerKeyRole): Promise<{ name: string; at: string | null }[]> => {
    if (!client) return [];
    const views = ROLE_VIEWS[role].filter((v) => maybeAddressOf(v.key));
    if (views.length === 0) return [];
    const r = await client
      .multicall({
        allowFailure: true,
        contracts: views.map((v) => ({ address: maybeAddressOf(v.key)!, abi: v.abi as never, functionName: v.fn as never })),
      })
      .catch(() => null);
    return views.map((v, i) => ({ name: v.name, at: r && r[i].status === "success" ? String(r[i].result).toLowerCase() : null }));
  };
  return Promise.all(
    keys.map(async (k) => {
      const { job, sends } = KEY_JOBS[k.role];
      const me = k.address?.toLowerCase() ?? null;
      const [reads, balance] = await Promise.all([
        readRole(k.role),
        sends && k.address && client
          ? client.getBalance({ address: k.address }).then((b) => Number(formatEther(b))).catch(() => null)
          : Promise.resolve(null),
      ]);
      const differs = me ? reads.filter((r) => r.at !== null && r.at !== me).map((r) => r.name) : [];
      const unread = reads.filter((r) => r.at === null).map((r) => r.name);
      return {
        role: k.role,
        env: k.env,
        configured: k.configured,
        address: k.address,
        error: k.error,
        job,
        sends,
        balanceEth: balance,
        onchain: reads.find((r) => r.at)?.at ?? null,
        wired: !k.address || reads.length === 0 ? null : differs.length > 0 ? false : unread.length > 0 ? null : true,
        checked: ROLE_VIEWS[k.role].length > 0,
        differs,
        unread,
      };
    }),
  );
}

async function keeperProgress(): Promise<Pick<SystemPayload["keeper"], "chainDay" | "jackpotResolvedDay" | "answerReveals">> {
  const none = { chainDay: null, jackpotResolvedDay: null, answerReveals: null };
  if (!isSuiteDeployed()) return none;
  const client = getPublicClient();
  const jackpot = maybeAddressOf("jackpot");
  const answer = maybeAddressOf("answerChain");
  const [now, resolved, revealed] = await Promise.all([
    readChainTime().catch(() => null),
    jackpot ? client.readContract({ address: jackpot, abi: jackpotAbi, functionName: "lastResolvedDay" }).catch(() => null) : null,
    answer ? client.readContract({ address: answer, abi: answerChainAbi, functionName: "revealedDay" }).catch(() => null) : null,
  ]);
  return {
    chainDay: now == null ? null : Math.floor(now / 86_400),
    jackpotResolvedDay: resolved == null ? null : Number(resolved),
    answerReveals: revealed == null ? null : Number(revealed),
  };
}

async function databaseStatus(): Promise<SystemPayload["database"]> {
  const entries = (journal as { entries: { tag: string; when: number }[] }).entries;
  if (!isCampaignConfigured()) {
    return { configured: false, reachable: false, tables: [], migrations: entries.map((e) => ({ tag: e.tag, applied: null })) };
  }
  try {
    const { tables, appliedThrough } = await schemaState();
    return {
      configured: true,
      reachable: true,
      tables,
      migrations: entries.map((e) => ({ tag: e.tag, applied: appliedThrough == null ? null : e.when <= appliedThrough })),
    };
  } catch {
    return { configured: true, reachable: false, tables: [], migrations: entries.map((e) => ({ tag: e.tag, applied: null })) };
  }
}

export async function loadSystem(): Promise<SystemPayload> {
  let jobs: string[] | null = null;
  let jobsError: string | null = null;
  try {
    jobs = jobsFrom(process.env.KEEPER_JOBS);
  } catch (err) {
    jobsError = (err as Error).message.slice(0, 160);
  }
  const days = Number(process.env.ANSWER_CHAIN_DAYS);
  const [keys, progress, database] = await Promise.all([keyStatuses(), keeperProgress(), databaseStatus()]);
  return {
    ok: true,
    at: Date.now(),
    network: { id: NETWORK.id, name: NETWORK.name, isTestnet: NETWORK.isTestnet, explorer: NETWORK.explorer },
    game: {
      chainBacked: isChainBacked(),
      suiteDeployed: isSuiteDeployed(),
      brake: process.env.NEXT_PUBLIC_CHAIN_GAME === "0",
      realEconomy: isRealEconomy(),
      closed: isPrelaunch(),
    },
    keys,
    keeper: {
      jobs,
      jobsError,
      answerSeed: Boolean(process.env.ANSWER_CHAIN_SEED?.trim()),
      answerDays: Number.isFinite(days) && days > 0 ? days : null,
      answerPool: (() => {
        try {
          const version = registryAnswerPool();
          return { version, words: fullScheduleDays(version) };
        } catch {
          return null;
        }
      })(),
      ...progress,
    },
    switches: featureSwitches(),
    database,
  };
}
