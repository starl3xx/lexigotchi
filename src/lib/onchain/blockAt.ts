/**
 * The block a chain made at about a given time. A block has a number and a time, and no call asks
 * for "the block at 14:05", so: measure how fast blocks come, jump back by that, read where the
 * jump landed, and correct. Base mainnet makes a block about every 0.2 s (measured 2026-11-29),
 * Base Sepolia at its own pace, and either may change, so the pace is measured every time, never
 * typed.
 */
/** How many blocks apart the two blocks are that measure the pace. */
const PACE_SAMPLE = 10_000n;
/** How close is close enough, in seconds: the callers ask about minutes, not seconds. */
export const BLOCK_AT_TOLERANCE_S = 30;
/**
 * The most reads after the first jump. At a steady pace the first lands within the tolerance; the
 * rest are for a pace that changed, and every other one halves the stretch left.
 */
const TRIES = 16;

export interface BlockAt {
  number: bigint;
  /** The block's own time, unix seconds. */
  timestamp: number;
}

/** Only what is read of a client: a block's number and time (any chain's client fits). */
type Reader = { getBlock(args?: { blockNumber: bigint }): Promise<{ number: bigint | null; timestamp: bigint }> };

const at = (b: { number: bigint | null; timestamp: bigint }): BlockAt => ({ number: b.number ?? 0n, timestamp: Number(b.timestamp) });

/**
 * The block made closest to `t` (unix seconds), within `BLOCK_AT_TOLERANCE_S` when the chain allows
 * (never later than the latest block, never before block 0). Throws when the chain can't be read.
 */
export async function blockAtTime(client: Reader, t: number): Promise<BlockAt> {
  const latest = at(await client.getBlock());
  if (t >= latest.timestamp) return latest;
  const sampleNumber = latest.number > PACE_SAMPLE ? latest.number - PACE_SAMPLE : 0n;
  const sample = sampleNumber === latest.number ? latest : at(await client.getBlock({ blockNumber: sampleNumber }));
  const span = Number(latest.number - sample.number);
  const pace = span > 0 && latest.timestamp > sample.timestamp ? (latest.timestamp - sample.timestamp) / span : 2;

  // `after` is a block made after t, `before` one made at or before it, once one is found. The first
  // jump uses the pace just measured; once both sides are known, each read lands between them (by
  // their own pace, and every other read halfway), so a pace that changed inside the stretch can't
  // send it the wrong way for long.
  let after = latest;
  let before: BlockAt | null = null;
  let best = latest;
  let guess = latest.number - BigInt(Math.round((latest.timestamp - t) / pace));
  for (let i = 0; i < TRIES; i++) {
    const floor = before ? before.number + 1n : 0n;
    if (guess < floor) guess = floor;
    if (guess > after.number - 1n) guess = after.number - 1n;
    if (guess < 0n) return best;
    const b = at(await client.getBlock({ blockNumber: guess }));
    if (Math.abs(b.timestamp - t) < Math.abs(best.timestamp - t)) best = b;
    if (Math.abs(b.timestamp - t) <= BLOCK_AT_TOLERANCE_S) return b;
    if (b.timestamp > t) after = b;
    else before = b;
    if (before && after.number - before.number <= 1n) return best;
    if (!before) {
      // Still after t: jump back again by the pace between here and the latest block, and a half
      // more, to get past t.
      const seen = after.number < latest.number ? (latest.timestamp - after.timestamp) / Number(latest.number - after.number) : pace;
      guess = after.number - BigInt(Math.ceil(((after.timestamp - t) / Math.max(seen, 1e-3)) * 1.5));
    } else if (i % 2 === 1) {
      guess = (before.number + after.number) / 2n;
    } else {
      const share = (t - before.timestamp) / Math.max(1, after.timestamp - before.timestamp);
      guess = before.number + BigInt(Math.round(Number(after.number - before.number) * share));
    }
  }
  return best;
}
