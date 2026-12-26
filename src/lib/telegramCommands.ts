/**
 * What @lexigotchi_bot answers to a command (lib/telegram `commandOf`), in the beta testers' group
 * or in a private chat with the bot: `/help`, `/status`, `/jackpot`, `/bounty`, `/word CRANE`, and
 * `/leaderboard month words` (lib/telegramLeaderboard, which is also the one answer that may TAG a
 * player: in the beta group only, and only one who linked Telegram and left tags on).
 *
 * - **The list is `config/telegram-commands.json`,** in the shape Telegram's `setMyCommands` takes:
 *   the "Telegram webhook" workflow sends that same file, so the "/" menu and `/help` can't
 *   disagree. A command added here without a line there answers, but isn't offered.
 * - **Public game facts only:** what the chain says, and a player's public name. `/status` says
 *   whether the game is up and the daily draw has run, and never what the operator console's System
 *   tab shows (keys, switches: lib/admin/systemStatus is behind the admin gate for a reason).
 * - **A fact that couldn't be read is left out, or said to be unknown,** never shown as zero or
 *   "nobody". Every read has a short wait (`soon`), so one slow read can't hold the answer.
 * - **Answers go out as typed** (lib/telegram `sendMessage` sets no parse mode), so a player's name
 *   can't be read as formatting. A name is never written with an "@": in Telegram that would
 *   mention whoever has that username there, who is someone else.
 * - **House copy rules** (tests/telegram-commands.test.ts holds them): curly apostrophes, no em
 *   dashes, "onchain".
 *
 * The words are pure functions of plain facts (`statusText`, `jackpotText`, `bountyText`,
 * `wordText`), tested without a chain; `answer` reads the facts and picks the words.
 */
import { getAbiItem } from "viem";
import { drawState, drawsOf, type DrawLog } from "./jackpotDraws";
import commands from "../../config/telegram-commands.json";
import { isWord } from "./dictionary";
import { NO_COLLAB, tierCountsIn, tierWith, type CollabWords } from "./rarity";
import { collabSoon, offeredSoon } from "./raritySoon";
import type { Tier } from "./economy";
import { cardNumber } from "./cardFacts";
import { stageName } from "./ascension";
import { fmtWord } from "./wordAmount";
import { DEFAULT_PARAMS } from "./params";
import { THEMES } from "./themes";
import { resolveThemeForPeriod, type BountyThemeOverrides } from "./bountyThemes";
import { readBountyThemeOverridesStrict } from "./db/bountyThemes";
import { bountyFieldText, currentField, type BountyField } from "./bountyField";
import { worldSoon } from "./worldSnapshot";
import { showcaseCardUrl, showcaseWordText } from "./showcase";
import { NETWORK } from "./onchain/network";
import { isChainBacked } from "./onchain/gameMode";
import { addressOf, deployBlock } from "./onchain/addresses";
import { getPublicClient, readChainTime, readFeeBuckets, toWholeWord } from "./onchain/reads";
import { answerChainAbi, jackpotAbi, stakingAbi, wordsAbi } from "./onchain/abis";
import { tokenIdOf } from "./onchain/tokenId";
import { cardNumberSoon } from "./onchain/cardNumbers";
import { playerFaces } from "./profile/faces";
import { isSecretWord } from "./sets/server";
import { heldLine } from "./sets/copy";

/** A held day's word in the bot's words: "part of an upcoming themed set". */
const HELD_DAY_SHORT_BOT = "part of an upcoming themed set";
import { shortAddress, type TgMention } from "./telegram";
import { WORLD_WAIT_MS, answerLeaderboard } from "./telegramLeaderboard";

/**
 * An answer: its words, and for a word that is held, its card's picture to send them under. A
 * leaderboard in the beta group also carries its tags (`mentions`) and its heading (`bold`).
 */
export interface BotReply {
  text: string;
  photoUrl?: string;
  mentions?: TgMention[];
  bold?: { offset: number; length: number }[];
}

const DAY = 86_400;
const ZERO = "0x0000000000000000000000000000000000000000";
/** How long any one read may take before the answer goes without it. */
const READ_WAIT_MS = 8_000;

/** A read that answers within `ms`, or null: nothing here throws, and nothing holds the answer up. */
function soon<T>(read: Promise<T>, ms = READ_WAIT_MS): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([read.catch(() => null), late]).finally(() => clearTimeout(timer));
}

/** A length of time in words, largest two units: "2 days 4 h", "3 h 12 min", "12 min". */
export function spanText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / DAY);
  const h = Math.floor((s % DAY) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} ${d === 1 ? "day" : "days"}${h > 0 ? ` ${h} h` : ""}`;
  if (h > 0) return `${h} h${m > 0 ? ` ${m} min` : ""}`;
  return m > 0 ? `${m} min` : "less than a minute";
}

// Kept in lib/telegram (the leaderboard names wallets too); exported here for its older callers.
export { shortAddress };

// ── /help ────────────────────────────────────────────────────────────────────────────────────────

export const COMMANDS: readonly { command: string; description: string }[] = commands;

export function helpText(opts: { external?: boolean } = {}): string {
  const list = COMMANDS.filter((c) => c.command !== "help" && (!opts.external || c.command !== "bug"));
  const lines = ["Here’s what I can do:", ...list.map((c) => `/${c.command}: ${c.description}`)];
  if (opts.external) lines.push("", "Play Lexigotchi on Base: lexigotchi.fun/play");
  return lines.join("\n");
}

// ── /status ──────────────────────────────────────────────────────────────────────────────────────

export interface StatusFacts {
  network: string;
  testnet: boolean;
  /** False in practice mode: no contracts on this network, or the brake is on. */
  chainBacked: boolean;
  /** The chain's clock in seconds, or null when the chain didn't answer. */
  chainTime: number | null;
  /** The UTC day of the last jackpot draw (0: there has never been one), or null when unread. */
  lastDrawDay: number | null;
}

// The day's reveal, and how a result is paired with its word, are one rule with the Jackpot page's
// (lib/jackpotDraws): re-exported here, where the bot's callers and tests have always found them.
export { drawState, type DrawLog } from "./jackpotDraws";

export function statusText(f: StatusFacts): string {
  if (!f.chainBacked) return "Lexigotchi is in practice mode here: nothing is onchain yet.";
  const lines = [`Lexigotchi is running on ${f.network}${f.testnet ? " (a test network)" : ""}.`];
  if (f.chainTime === null) {
    lines.push("I can’t reach the chain right now, so the game may be slow or stuck.");
    return lines.join("\n");
  }
  lines.push("The chain is answering.");
  if (f.lastDrawDay === null) return lines.join("\n");
  const { state, behind } = drawState(f.chainTime, f.lastDrawDay);
  if (state === "never") lines.push("The first secret word hasn’t been revealed yet.");
  else if (state === "done") lines.push("Today’s secret word is out.");
  else if (state === "due") lines.push("Today’s secret word is due any minute.");
  else lines.push(`The daily run is behind: the last secret word was revealed ${behind} ${behind === 1 ? "day" : "days"} ago.`);
  return lines.join("\n");
}

// ── /jackpot ─────────────────────────────────────────────────────────────────────────────────────

/** The last day's draw. The word is null when its reveal couldn't be matched to the draw. */
export interface LastDraw {
  word: string | null;
  /** Null when nobody held the word staked and fed: the pot rolled over. `address`: the winner's wallet, lowercase (never shown). */
  winner: { name: string; amount: number; address?: string } | null;
  /** The word is held back in a set (or that can't be told), so it isn't named: decisions.md #97. */
  held?: true;
}

export interface JackpotFacts {
  /** Whole $WORD, or null when unread. */
  pot: number | null;
  /** Null: there has never been a draw. Undefined: unread. */
  last: LastDraw | null | undefined;
  /** The UTC day of the last draw, as /status reads it (0: never), or null when unread. */
  lastDrawDay: number | null;
}

/** `nowSeconds` is the chain's clock where it could be read, else this server's. */
export function jackpotText(f: JackpotFacts, nowSeconds: number): string {
  const lines = [f.pot === null ? "I can’t read the pot right now." : `The jackpot is ${fmtWord(f.pot)} $WORD.`];
  // After midnight and before the day's draw, the next word is today's, not tomorrow's.
  const draw = f.lastDrawDay === null ? null : drawState(nowSeconds, f.lastDrawDay).state;
  if (draw === "due") lines.push("Today’s secret word is due any minute.");
  else if (draw === "behind") lines.push("Today’s reveal is late: the daily run is behind.");
  else lines.push(`The next secret word is revealed just after midnight UTC, in about ${spanText(DAY - (nowSeconds % DAY))}.`);
  if (f.last === null) lines.push("No secret word has been revealed yet.");
  else if (f.last) {
    const word = f.last.word ? `Last reveal: ${f.last.word}. ` : "Last reveal: ";
    if (f.last.held) lines.push(`Last reveal: the word is ${HELD_DAY_SHORT_BOT}, so nobody could hold it and the pot rolled over.`);
    else if (f.last.winner) lines.push(`${word}${f.last.winner.name} held ${f.last.word ? "it" : "the word"} and won ${fmtWord(f.last.winner.amount)} $WORD.`);
    else lines.push(`${word}${f.last.word ? "Nobody held it" : "nobody held the word"} staked and awake, so the pot rolled over.`);
  }
  lines.push("Every word that is staked and awake is in the running.");
  return lines.join("\n");
}

// ── /bounty ──────────────────────────────────────────────────────────────────────────────────────

/**
 * `field`: the words in this week's bounty now (lib/bountyField), or null when it couldn't be read:
 * then nothing is said of who is in, never "nobody". It is left out too when the theme is unread,
 * or when the kept world it came from is about another week or theme.
 */
export function bountyText(
  pot: number | null,
  nowSeconds: number,
  overrides?: Readonly<BountyThemeOverrides> | null,
  field: BountyField | null = null,
): string {
  const periodDays = DEFAULT_PARAMS.bounty.periodDays;
  const period = Math.floor(Math.floor(nowSeconds / DAY) / periodDays);
  const ends = (period + 1) * periodDays * DAY;
  const lines = [
    overrides === null
      ? "This week’s bounty theme couldn’t be read right now."
      : `This week’s bounty theme: ${THEMES[resolveThemeForPeriod(period, overrides)].name}.`,
  ];
  if (pot !== null) lines.push(`The pool is ${fmtWord(pot)} $WORD.`);
  lines.push(`The week ends in ${spanText(ends - nowSeconds)}. Every matching word that is staked and not asleep then shares the pool.`);
  const now = overrides === null ? null : currentField(field, period, resolveThemeForPeriod(period, overrides));
  if (now) lines.push(...bountyFieldText(now));
  return lines.join("\n");
}

// ── /word ────────────────────────────────────────────────────────────────────────────────────────

export interface HeldWord {
  /** The beneficial owner (the staker of a staked word), as shown: a public name or a short address. */
  holder: string;
  staked: boolean;
  /** Each letter's case, by position, or null when unread. */
  upper: boolean[] | null;
  /** Its ascension stage (0: not ascended), or null when unread. */
  level: number | null;
  /** Whole days since it was last fed, or null when unread. Only a staked word gets hungry. */
  daysUnfed: number | null;
  /** Its card number, or null when unknown. */
  number: number | null;
}

/** The word a `/word` names: "ok" with the dictionary word, or why not. */
export function parseWordArg(args: string): { kind: "none" } | { kind: "unknown"; shown: string | null } | { kind: "ok"; word: string } {
  const first = args.trim().split(/\s+/)[0] ?? "";
  if (!first) return { kind: "none" };
  const letters = /^[A-Za-z]{1,12}$/.test(first);
  const word = first.toUpperCase();
  // Only plain letters are ever written back: nothing else a person typed is repeated to the group.
  if (!letters || !isWord(word)) return { kind: "unknown", shown: letters ? word : null };
  return { kind: "ok", word };
}

/** What the bot says while the words on offer can't be read: no rarity, nothing of the word. */
export const OFFER_UNREAD = "I can’t read the game’s words right now. Try again in a minute.";

/**
 * Its rarity, counted among the words the game OFFERS (decisions.md #111: a held word is never
 * counted where a player reads it): "CRANE is one of 2,077 Common words." `offered` null (couldn't
 * be read): no number, never the whole dictionary's. A word somebody holds that is held back in a
 * set (it was theirs before the set) counts itself in.
 */
function tierLine(word: string, collab: CollabWords, offered: { words: ReadonlySet<string>; counts: Readonly<Record<Tier, number>> } | null): string {
  const tier = tierWith(word, collab);
  if (!offered) return `${word} is ${/^[AEIOU]/.test(tier) ? "an" : "a"} ${tier} word.`;
  const n = offered.counts[tier] + (offered.words.has(word) ? 0 : 1);
  return `${word} is one of ${n.toLocaleString("en-US")} ${tier} words.`;
}

/**
 * `held`: the word's holder and state; null when nobody holds it; undefined when the chain couldn't
 * be read (or in practice mode, where there is no chain to read: `chainBacked` false). `offered`:
 * the words the game offers now (`offeredSoon`), or null when they couldn't be read.
 *
 * **A held word nobody holds is ONE line** (decisions.md #111; `heldLine`: "X joins the game in an
 * upcoming themed set."), with no rarity and never a set or a date, as the game's own word view.
 * While the words on offer can't be read, nobody's word is shown at all (unknown is not "no").
 */
export function wordText(word: string, held: HeldWord | null | undefined, chainBacked = true, offered: ReadonlySet<string> | null = null, collab: CollabWords = NO_COLLAB): string {
  if (!held) {
    if (offered === null) return OFFER_UNREAD;
    if (!offered.has(word)) return heldLine(word);
  }
  const lines = [tierLine(word, collab, offered && { words: offered, counts: tierCountsIn(offered, collab) })];
  if (!chainBacked) return lines[0];
  if (held === undefined) return [...lines, "I can’t read the chain right now, so I don’t know who holds it."].join("\n");
  if (held === null) return [...lines, "Nobody holds it right now."].join("\n");
  lines.push(`${held.holder} holds it, ${held.staked ? "staked" : "not staked"}.`);
  if (held.upper) {
    const raised = held.upper.filter(Boolean).length;
    if (raised === 0) lines.push("Its letters are all lowercase.");
    else if (raised === held.upper.length) lines.push("All of its letters are UPPERCASE.");
    else lines.push(`${raised} of its ${held.upper.length} letters are UPPERCASE.`);
  }
  if (held.level) lines.push(`It has ascended to ${stageName(held.level)}.`);
  if (held.staked && held.daysUnfed !== null) {
    const care = DEFAULT_PARAMS.care;
    // Only a word whose every letter is UPPERCASE earns, so only that one is told what hunger does
    // to its earnings. Any staked word is in the jackpot until it is hungry.
    const earns = held.upper !== null && held.upper.every(Boolean);
    if (held.daysUnfed >= care.hungryAfterDays) lines.push(`It is asleep: it ${earns ? "earns nothing and " : ""}sits out the jackpot until it is woken.`);
    else if (held.daysUnfed >= care.peckishAfterDays) lines.push(earns ? "It is sleepy: it earns half until it is woken." : "It is sleepy: wake it before it falls asleep.");
  }
  if (held.number) lines.push(`Card ${cardNumber(held.number)}.`);
  return lines.join("\n");
}

// ── The reads ────────────────────────────────────────────────────────────────────────────────────

// From the generated ABIs, never a hand copy: a log filter on a stale signature silently matches nothing.
const JACKPOT_WON = getAbiItem({ abi: jackpotAbi, name: "JackpotWon" });
const JACKPOT_ROLLED_OVER = getAbiItem({ abi: jackpotAbi, name: "JackpotRolledOver" });
const WORD_REVEALED = getAbiItem({ abi: answerChainAbi, name: "WordRevealed" });

/** A wallet's public name (its profile's X or Farcaster name), else its short address. Never throws. */
export async function nameOf(address: string): Promise<string> {
  const a = address.toLowerCase();
  const faces = await soon(playerFaces([a]), 3_000);
  return faces?.profiles[a]?.username || shortAddress(a);
}

async function readStatus(): Promise<StatusFacts> {
  const base = { network: NETWORK.name, testnet: NETWORK.isTestnet, chainBacked: isChainBacked() };
  if (!base.chainBacked) return { ...base, chainTime: null, lastDrawDay: null };
  const [chainTime, lastDraw] = await Promise.all([soon(readChainTime()), soon(readLastDrawDay())]);
  return { ...base, chainTime, lastDrawDay: lastDraw === null ? null : Number(lastDraw) };
}

/**
 * The latest draw and its word, or null when there has never been one: the first of
 * lib/jackpotDraws `drawsOf`, which says how a result is paired with its word (the reveal in the
 * result's OWN transaction, and only if it hashes to the result's tokenId).
 */
export function lastDrawOf(
  draws: readonly DrawLog[],
  reveals: readonly { transactionHash: string; word: string }[],
): { word: string | null; winner: string | null; amount: bigint | null } | null {
  const last = drawsOf(draws, reveals)[0];
  return last ? { word: last.word, winner: last.winner, amount: last.amount } : null;
}

/** The last draw, from the jackpot's own events: null when there has never been one. Throws when unread. */
async function readLastDraw(): Promise<LastDraw | null> {
  const client = getPublicClient();
  const jackpot = addressOf("jackpot");
  const range = { fromBlock: deployBlock(), toBlock: "latest" as const };
  const [won, rolled, revealed] = await Promise.all([
    client.getLogs({ address: jackpot, event: JACKPOT_WON, ...range }),
    client.getLogs({ address: jackpot, event: JACKPOT_ROLLED_OVER, ...range }),
    client.getLogs({ address: addressOf("answerChain"), event: WORD_REVEALED, ...range }),
  ]);
  const at = (l: { blockNumber: bigint; logIndex: number; transactionHash: string }) => ({ blockNumber: l.blockNumber, logIndex: l.logIndex, transactionHash: l.transactionHash });
  const last = lastDrawOf(
    [
      ...won.map((l) => ({ ...at(l), tokenId: l.args.tokenId ?? 0n, winner: String(l.args.winner), amount: l.args.amount ?? 0n })),
      ...rolled.map((l) => ({ ...at(l), tokenId: l.args.tokenId ?? 0n })),
    ],
    revealed.map((l) => ({ transactionHash: l.transactionHash, word: String(l.args.word ?? "") })),
  );
  if (!last) return null;
  // A rolled-over word that is still a secret is never named (decisions.md #97): held back now, or
  // can't tell, and owned by nobody. The game's rule, lib/sets/sealed `isSecret` (Bugbot on #488).
  if (!last.winner && last.word && (await isSecretWord(last.word))) return { word: null, winner: null, held: true };
  if (!last.winner) return { word: last.word, winner: null };
  return { word: last.word, winner: { name: await nameOf(last.winner), amount: toWholeWord(last.amount ?? 0n), address: last.winner.toLowerCase() } };
}

const readLastDrawDay = () => getPublicClient().readContract({ address: addressOf("jackpot"), abi: jackpotAbi, functionName: "lastResolvedDay" });

/** The jackpot's facts, and the clock to say them by: the chain's, else this server's. (The daily recap reads them too: lib/telegramRecap.) */
export async function readJackpot(): Promise<{ facts: JackpotFacts; now: number }> {
  const [buckets, last, chainTime, lastDrawDay] = await Promise.all([
    soon(readFeeBuckets()),
    soon(readLastDraw().then((d) => ({ d }))),
    soon(readChainTime()),
    soon(readLastDrawDay()),
  ]);
  return {
    facts: { pot: buckets?.jackpot ?? null, last: last === null ? undefined : last.d, lastDrawDay: lastDrawDay === null ? null : Number(lastDrawDay) },
    now: chainTime ?? Math.floor(Date.now() / 1000),
  };
}

/** Who holds `word` and in what state: null when nobody does. Throws when the chain can't be read. */
async function readHeld(word: string): Promise<HeldWord | null> {
  const id = tokenIdOf(word);
  const words = addressOf("words");
  const staking = addressOf("staking");
  const client = getPublicClient();
  // allowFailure: ownerOf REVERTS for a word nobody holds (never made, or dissolved). A chain that
  // can't be reached throws instead, and the caller says so.
  const [r, letters, now, number] = await Promise.all([
    client.multicall({
      allowFailure: true,
      contracts: [
        { address: staking, abi: stakingAbi, functionName: "stakerOf", args: [id] },
        { address: words, abi: wordsAbi, functionName: "ownerOf", args: [id] },
        { address: words, abi: wordsAbi, functionName: "prestigeLevel", args: [id] },
        { address: staking, abi: stakingAbi, functionName: "lastFed", args: [id] },
      ],
    }),
    client.multicall({
      allowFailure: true,
      contracts: Array.from({ length: word.length }, (_, pos) => ({ address: words, abi: wordsAbi, functionName: "escrowLetter" as const, args: [id, pos] as const })),
    }),
    readChainTime().catch(() => Math.floor(Date.now() / 1000)),
    cardNumberSoon(word).catch(() => null),
  ]);
  const [stakerOf, ownerOf, level, lastFed] = r;
  // The same rule as the keeper's scan: the staker of a staked word, else the holder.
  const staker = stakerOf.status === "success" ? String(stakerOf.result) : ZERO;
  const owner = staker !== ZERO ? staker : ownerOf.status === "success" ? String(ownerOf.result) : ZERO;
  if (owner === ZERO) return null;
  const fed = lastFed.status === "success" ? Number(lastFed.result) : null;
  return {
    holder: await nameOf(owner),
    staked: staker !== ZERO,
    upper: letters.every((l) => l.status === "success") ? letters.map((l) => Boolean((l.result as unknown as readonly [number, boolean])[1])) : null,
    level: level.status === "success" ? Number(level.result) : null,
    // lastFed 0 is a word that has never needed feeding yet, not one starving since 1970 (keeper/scan).
    daysUnfed: fed === null ? null : fed === 0 ? 0 : Math.floor(Math.max(0, now - fed) / DAY),
    number,
  };
}

async function answerWord(args: string): Promise<BotReply> {
  const arg = parseWordArg(args);
  if (arg.kind === "none") return { text: "Name a word, like this: /word CRANE" };
  if (arg.kind === "unknown") return { text: arg.shown ? `${arg.shown} isn’t in the game’s dictionary.` : "That isn’t in the game’s dictionary." };
  // The words on offer, and the game's tiers, asked at once: what the answer may show and count.
  const [offered, collab] = await Promise.all([offeredSoon(READ_WAIT_MS), collabSoon()]);
  if (!isChainBacked()) return { text: wordText(arg.word, undefined, false, offered, collab) };
  const read = await soon(readHeld(arg.word).then((h) => ({ h })));
  const held = read === null ? undefined : read.h;
  // The picture's address names the word's collab look too, as it names its stage (lib/showcase, markQuery).
  return { text: wordText(arg.word, held, true, offered, collab), photoUrl: held ? cardUrlOf(arg.word, held, collab.get(arg.word.toUpperCase())?.mark) : undefined };
}

/**
 * The picture to send a held word's facts under: its card in its real case, the picture that
 * travels alone (it carries the game's name), or undefined when its case couldn't be read.
 *
 * The address names the word's stage, as the game's own share links do: a word's picture is kept
 * for a week under an address, so without the stage in it a word that has since ascended would be
 * sent in its old, ungilded picture under words that say it is gilded (Bugbot on #258).
 */
export function cardUrlOf(word: string, held: Pick<HeldWord, "upper" | "level">, mark?: string | null): string | undefined {
  return held.upper ? showcaseCardUrl(showcaseWordText(word, held.upper), "x", undefined, true, held.level, mark) : undefined;
}

/**
 * The answer to a command, or null for one that isn't ours to answer. In a group an unknown
 * command is left alone (it may be another bot's), and so is `/start`; in a private chat `/start`
 * is the greeting and an unknown command gets the list. `inGroup` is true ONLY for the home
 * Lexigotchi group (`TELEGRAM_CHAT_ID`): the one place a leaderboard may tag anyone. `external`
 * is true for any other group where someone added the bot.
 */
export async function answer(
  cmd: { name: string; args: string },
  where: { private: boolean; inGroup?: boolean; external?: boolean },
): Promise<BotReply | null> {
  const now = Math.floor(Date.now() / 1000);
  switch (cmd.name) {
    case "help":
      return { text: helpText({ external: where.external }) };
    case "start":
      return where.private ? { text: `HEYOO! I’m the Lexigotchi bot.\n\n${helpText()}` } : null;
    case "status":
      return { text: statusText(await readStatus()) };
    case "jackpot": {
      if (!isChainBacked()) return { text: "The jackpot starts when the game is onchain. This is practice mode." };
      const jackpot = await readJackpot();
      return { text: jackpotText(jackpot.facts, jackpot.now) };
    }
    case "bounty": {
      const [buckets, overrides, world] = await Promise.all([
        isChainBacked() ? soon(readFeeBuckets()) : Promise.resolve(null),
        isChainBacked() ? soon(readBountyThemeOverridesStrict(NETWORK.id)) : Promise.resolve(undefined),
        // a kept world comes at once; a cold one is waited for, as the leaderboard waits
        isChainBacked() ? worldSoon(WORLD_WAIT_MS).catch(() => null) : Promise.resolve(null),
      ]);
      return { text: bountyText(buckets?.bounty ?? null, now, overrides, world?.body.bounty ?? null) };
    }
    case "word":
      return answerWord(cmd.args);
    case "leaderboard":
      return answerLeaderboard(cmd.args, { inGroup: where.inGroup === true });
    default:
      return where.private ? { text: `I don’t know that one.\n\n${helpText()}` } : null;
  }
}
