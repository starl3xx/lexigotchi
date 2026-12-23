/**
 * Sensible onchain milestone posts for @lexigotchi on X (through Typefully, `/api/cron/x-posts`).
 *
 * Pure threshold logic + copy + picture spec so tests and `/api/cron/x-posts` share one source of
 * truth. Keeps every Lexigotchi house copy rule:
 * - No dollar figures or price talk (whole `$WORD` only)
 * - No player names or wallet addresses (Typefully receives zero player data)
 * - Curly apostrophes (`’`), zero em dashes (`—`), no banned vocab (`yield`, `fed`, `NFT`, `scene`, `draw` as noun)
 * - Every post fits X's weighted 280-character cap (`xLength`)
 */
import { fmtWord } from "./wordAmount";
import { TESTNET_LINE, X_MAX, xLength } from "./xPosts";

export type MilestoneTrack = "packs" | "words" | "burned" | "jackpot" | "firstGilded" | "firstHolo";

export interface MilestoneSnapshot {
  /** Total 5-letter packs opened (`Letters.Revealed` with >= 5 letters). */
  packsOpened: number;
  /** Total lowercase letters minted from packs and dailies. */
  lettersMinted: number;
  /** Total words claimed (`Words.Claimed` count). */
  wordsClaimed: number;
  /** Open words currently offered in the dictionary (e.g. 3,341). Optional. */
  openWords?: number | null;
  /** Total $WORD burned via Lexigotchi's FeeRouter (`Routed.toBurn`), whole $WORD. Optional. */
  wordBurned?: number | null;
  /** Live daily jackpot pot (`FeeRouter.jackpotBalance`), whole $WORD. Optional. */
  jackpotPot?: number | null;
  /** First word ever ascended to Gilded ★1+, if any (UPPERCASE word). */
  firstGildedWord?: string | null;
  /** First word ever ascended to Holographic ★5, if any (UPPERCASE word). */
  firstHoloWord?: string | null;
}

export interface MilestoneCandidate {
  track: MilestoneTrack;
  /** Stable idempotency key stored in `reminder_marks` under kind `"milestone"` (e.g. `"packs:250"`). */
  mark: string;
  /** Numeric threshold crossed (e.g. 250, 100_000_000, 1 for first-ever). */
  threshold: number;
  /** Any lower unposted marks on the same track superseded by a burst, so they never backfill later. */
  supersedes: string[];
  /** Optional word featured on the card (for `firstGilded` / `firstHolo`). */
  word?: string;
}

export const MILESTONE_THRESHOLDS: Record<"packs" | "words" | "burned" | "jackpot", readonly number[]> = {
  packs: [250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000],
  words: [50, 100, 250, 500, 1_000, 2_000, 3_000],
  burned: [100_000_000, 250_000_000, 500_000_000, 1_000_000_000, 2_500_000_000, 5_000_000_000],
  jackpot: [100_000_000, 250_000_000, 500_000_000, 1_000_000_000],
};

/**
 * Priority order when multiple tracks cross on the same run: live jackpot pot goes first because
 * a daily payout can reset it, while collector firsts and cumulative counters stay monotonic for
 * the next 5-minute run.
 */
const TRACK_PRIORITY: readonly MilestoneTrack[] = ["jackpot", "firstHolo", "firstGilded", "packs", "words", "burned"];

export function milestoneMark(track: MilestoneTrack, threshold: number): string {
  if (track === "firstGilded") return "first:gilded";
  if (track === "firstHolo") return "first:holo";
  return `${track}:${threshold}`;
}

/**
 * Given live chain counts and the set of marks already recorded, return every track's highest
 * newly-crossed milestone (with any superseded lower marks on that track), ordered by priority.
 */
export function findCrossedMilestones(
  snap: MilestoneSnapshot,
  posted: ReadonlySet<string>,
): MilestoneCandidate[] {
  const found: MilestoneCandidate[] = [];

  const checkNumeric = (track: "packs" | "words" | "burned" | "jackpot", value: number | null | undefined) => {
    if (value == null || !Number.isFinite(value) || value <= 0) return;
    const crossed = MILESTONE_THRESHOLDS[track].filter((t) => value >= t);
    if (crossed.length === 0) return;
    const highest = crossed[crossed.length - 1];
    const highestMark = milestoneMark(track, highest);
    if (posted.has(highestMark)) return;
    // Never backfill an older lower threshold once a higher one on this track was already posted.
    const higherAlreadyPosted = MILESTONE_THRESHOLDS[track].some((t) => t > highest && posted.has(milestoneMark(track, t)));
    if (higherAlreadyPosted) return;
    const supersedes = crossed
      .slice(0, -1)
      .map((t) => milestoneMark(track, t))
      .filter((m) => !posted.has(m));
    found.push({ track, mark: highestMark, threshold: highest, supersedes });
  };

  if (snap.firstHoloWord && !posted.has("first:holo")) {
    found.push({ track: "firstHolo", mark: "first:holo", threshold: 5, supersedes: [], word: snap.firstHoloWord.toUpperCase() });
  }
  if (snap.firstGildedWord && !posted.has("first:gilded")) {
    found.push({ track: "firstGilded", mark: "first:gilded", threshold: 1, supersedes: [], word: snap.firstGildedWord.toUpperCase() });
  }
  checkNumeric("packs", snap.packsOpened);
  checkNumeric("words", snap.wordsClaimed);
  checkNumeric("burned", snap.wordBurned);
  checkNumeric("jackpot", snap.jackpotPot);

  found.sort((a, b) => TRACK_PRIORITY.indexOf(a.track) - TRACK_PRIORITY.indexOf(b.track));
  return found;
}

/** Format large $WORD thresholds crisply for broadside headlines ("100M", "2.5B"). */
export function fmtMilestoneWord(whole: number): string {
  if (whole >= 1_000_000_000) {
    const b = whole / 1_000_000_000;
    return `${Number.isInteger(b) ? b : b.toFixed(1)}B`;
  }
  if (whole >= 1_000_000) {
    const m = whole / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  return fmtWord(whole);
}

export interface MilestoneLedgerStat {
  value: string;
  label: string;
}

export interface MilestonePictureSpec {
  track: MilestoneTrack;
  /** True on a test network (e.g. Base Sepolia), false on Base mainnet. */
  testnet: boolean;
  /** Short kicker at top-left of the broadside ("BASE MAINNET · MILESTONE"). */
  kicker: string;
  /** Stamp text inside the circular postmark ring (e.g. "No. 250", "100M", "★5"). */
  stampTop: string;
  stampMain: string;
  /** Hero monumental display figure ("250", "50", "100M", "★5"). */
  figure: string;
  /** Optional unit badge next to/under the figure ("$WORD"). */
  figureUnit?: string;
  /** Bold title under the figure ("PACKS RIPPED", "WORDS CLAIMED", ...). */
  headline: string;
  /** Single crisp subtitle line. */
  subline: string;
  /** Progress bar for dictionary claims (0..1), when applicable. */
  progress?: { ratio: number; label: string };
  /** 2–3 live companion stats along the foot ledger. */
  ledger: MilestoneLedgerStat[];
  /** Featured uppercase word (for `firstGilded` / `firstHolo`). */
  word?: string;
  /** Accessible alt text for X media upload. */
  alt: string;
  /** Upload filename. */
  filename: string;
}

function buildLedger(snap: MilestoneSnapshot, track: MilestoneTrack, testnet: boolean): MilestoneLedgerStat[] {
  const u = testnet ? "test $WORD" : "$WORD";
  const items: MilestoneLedgerStat[] = [];
  if (snap.packsOpened > 0 && track !== "packs") {
    items.push({ value: snap.packsOpened.toLocaleString("en-US"), label: "packs ripped" });
  }
  if (snap.lettersMinted > 0) {
    items.push({ value: snap.lettersMinted.toLocaleString("en-US"), label: "letters minted" });
  }
  if (snap.wordsClaimed > 0 && track !== "words") {
    items.push({ value: snap.wordsClaimed.toLocaleString("en-US"), label: "words claimed" });
  }
  if (snap.wordBurned && snap.wordBurned >= 1_000_000 && track !== "burned") {
    items.push({ value: fmtWord(snap.wordBurned), label: `${u} burned` });
  }
  if (snap.jackpotPot && snap.jackpotPot >= 1_000_000 && track !== "jackpot") {
    items.push({ value: fmtWord(snap.jackpotPot), label: `${u} jackpot` });
  }
  return items.slice(0, 3);
}

export function milestonePictureSpec(
  m: MilestoneCandidate,
  snap: MilestoneSnapshot,
  testnet: boolean,
): MilestonePictureSpec {
  const kicker = testnet ? "BASE SEPOLIA · BETA MILESTONE" : "BASE MAINNET · MILESTONE";
  const net = testnet ? "Base Sepolia" : "Base";
  const u = testnet ? "test $WORD" : "$WORD";
  const ledger = buildLedger(snap, m.track, testnet);

  switch (m.track) {
    case "packs": {
      const fig = m.threshold.toLocaleString("en-US");
      const letters = snap.lettersMinted > 0 ? `${snap.lettersMinted.toLocaleString("en-US")} living letters minted on ${net}` : "Living letters minted from the Lexigotchi Mint";
      return {
        track: m.track,
        testnet,
        kicker,
        stampTop: "PACK",
        stampMain: fig,
        figure: `${fig}+`,
        headline: "PACKS RIPPED",
        subline: letters,
        ledger,
        alt: `Lexigotchi milestone card: ${fig}+ packs ripped on ${net}, with ${snap.lettersMinted.toLocaleString("en-US")} living letters minted.`,
        filename: `milestone-packs-${m.threshold}.png`,
      };
    }
    case "words": {
      const fig = m.threshold.toLocaleString("en-US");
      const open = snap.openWords && snap.openWords > 0 ? snap.openWords : null;
      const subline = open
        ? `${snap.wordsClaimed.toLocaleString("en-US")} of ${open.toLocaleString("en-US")} open words now have owners`
        : `Each word is 1 of 1 on ${net}`;
      const progress = open
        ? {
            ratio: Math.max(0.02, Math.min(1, snap.wordsClaimed / open)),
            label: `${((snap.wordsClaimed / open) * 100).toFixed(1)}% of open dictionary claimed`,
          }
        : undefined;
      return {
        track: m.track,
        testnet,
        kicker,
        stampTop: "WORDS",
        stampMain: fig,
        figure: `${fig}+`,
        headline: "WORDS CLAIMED",
        subline,
        progress,
        ledger,
        alt: `Lexigotchi milestone card: ${fig}+ unique 1-of-1 words claimed on ${net}.`,
        filename: `milestone-words-${m.threshold}.png`,
      };
    }
    case "burned": {
      const fig = fmtMilestoneWord(m.threshold);
      return {
        track: m.track,
        testnet,
        kicker,
        stampTop: "BURNED",
        stampMain: fig,
        figure: fig,
        figureUnit: u,
        headline: "PERMANENTLY BURNED",
        subline: "Every pack, roll, claim, and ascension shrinks supply",
        ledger,
        alt: `Lexigotchi milestone card: ${fig} ${u} permanently burned through gameplay on ${net}.`,
        filename: `milestone-burned-${fig.toLowerCase()}.png`,
      };
    }
    case "jackpot": {
      const fig = fmtMilestoneWord(m.threshold);
      return {
        track: m.track,
        testnet,
        kicker,
        stampTop: "POT",
        stampMain: fig,
        figure: fig,
        figureUnit: u,
        headline: "DAILY JACKPOT POT",
        subline: "One secret word wins it daily, staked and awake",
        ledger,
        alt: `Lexigotchi milestone card: the daily jackpot pot has reached ${fig} ${u} on ${net}.`,
        filename: `milestone-jackpot-${fig.toLowerCase()}.png`,
      };
    }
    case "firstGilded": {
      const w = (m.word ?? "WORDS").toUpperCase();
      return {
        track: m.track,
        testnet,
        kicker,
        stampTop: "FIRST",
        stampMain: "★1",
        figure: w,
        headline: "FIRST GILDED WORD",
        subline: `The very first word ascended to Stage 1 on ${net}`,
        ledger,
        word: w,
        alt: `Lexigotchi milestone card: ${w} is the very first Gilded Stage 1 word on ${net}.`,
        filename: `milestone-first-gilded-${w.toLowerCase()}.png`,
      };
    }
    case "firstHolo": {
      const w = (m.word ?? "WORDS").toUpperCase();
      return {
        track: m.track,
        testnet,
        kicker,
        stampTop: "FIRST",
        stampMain: "★5",
        figure: w,
        headline: "FIRST HOLOGRAPHIC",
        subline: `The very first word ascended to max Stage 5 on ${net}`,
        ledger,
        word: w,
        alt: `Lexigotchi milestone card: ${w} is the very first Holographic Stage 5 word on ${net}.`,
        filename: `milestone-first-holo-${w.toLowerCase()}.png`,
      };
    }
  }
}

export interface MilestoneXPost {
  text: string;
  spec: MilestonePictureSpec;
}

/**
 * Copy for the X milestone post: punchy, celebratory, player-facing, no trailing periods on short
 * punch lines, `👀`, zero dollar talk, zero player names, guaranteed <= 280 weighted chars.
 */
export function milestoneXPost(
  m: MilestoneCandidate,
  snap: MilestoneSnapshot,
  testnet: boolean,
): MilestoneXPost {
  const u = testnet ? "test $WORD" : "$WORD";
  const net = testnet ? "Base Sepolia" : "Base";
  const spec = milestonePictureSpec(m, snap, testnet);
  const lines: string[] = [];

  switch (m.track) {
    case "packs": {
      const fig = m.threshold.toLocaleString("en-US");
      lines.push(`${fig}+ PACKS RIPPED 👀`);
      const detail =
        snap.wordsClaimed > 0
          ? `${snap.lettersMinted.toLocaleString("en-US")} living letters minted and ${snap.wordsClaimed.toLocaleString("en-US")} unique words claimed on ${net}`
          : `${snap.lettersMinted.toLocaleString("en-US")} living letters minted on ${net}`;
      lines.push(detail);
      lines.push("Claim your 15 free starter letters at lexigotchi.fun");
      break;
    }
    case "words": {
      const fig = m.threshold.toLocaleString("en-US");
      lines.push(`${fig}+ WORDS CLAIMED 👀`);
      lines.push(
        snap.openWords
          ? `${snap.wordsClaimed.toLocaleString("en-US")} of ${snap.openWords.toLocaleString("en-US")} open 1-of-1 words now have owners on ${net}`
          : `Every word in the dictionary is 1 of 1 on ${net}`,
      );
      lines.push("Claim yours before someone else spells it");
      break;
    }
    case "burned": {
      const fig = fmtMilestoneWord(m.threshold);
      lines.push(`${fig} ${u} BURNED 🔥`);
      lines.push("Every pack ripped, letter raised, word claimed, and ascension permanently shrinks supply");
      lines.push(`Play on ${net} at lexigotchi.fun 👀`);
      break;
    }
    case "jackpot": {
      const fig = fmtMilestoneWord(m.threshold);
      lines.push(`THE DAILY JACKPOT JUST PASSED ${fig} ${u} 👀`);
      lines.push("One secret word wins the entire pot every day, as long as it’s staked and awake");
      break;
    }
    case "firstGilded": {
      const w = (m.word ?? "WORDS").toUpperCase();
      lines.push(`FIRST GILDED WORD ON ${net.toUpperCase()}: ${w} ✨`);
      lines.push(`${w} is the very first word ascended to Stage 1 in Lexigotchi 👀`);
      break;
    }
    case "firstHolo": {
      const w = (m.word ?? "WORDS").toUpperCase();
      lines.push(`FIRST HOLOGRAPHIC ★5 WORD ON ${net.toUpperCase()}: ${w} ✨`);
      lines.push(`${w} just reached max ascension in Lexigotchi 👀`);
      break;
    }
  }

  if (testnet) lines.push(TESTNET_LINE);
  let text = lines.join("\n\n");
  // Safety guard: trim last optional CTA line if a long number ever pushed past X_MAX.
  while (xLength(text) > X_MAX && lines.length > 2) {
    lines.splice(testnet ? lines.length - 2 : lines.length - 1, 1);
    text = lines.join("\n\n");
  }
  return { text, spec };
}
