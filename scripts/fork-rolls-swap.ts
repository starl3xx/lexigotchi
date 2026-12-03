/**
 * Puts the NEW Rolls code at a fork's deployed Rolls address, for the two fork checks that roll on
 * it (`round-relay-fork-check.ts`, `word-round-relay-fork-check.ts`). Not a script of its own.
 *
 * The new code's storage starts one slot later: the price keeper's daily band (`repegDay`,
 * RepegKeeper.sol, decisions.md #118) takes slot 3, so every slot of Rolls' own from there on moves
 * up by one. A real deploy is fresh and never meets this; a fork that swaps code in place does, and
 * would read the roll price where Staking's address was. So the swap moves the four values the
 * checks lean on: Staking and its lock (one slot), the roll price, the signer, and the commit count
 * (the commits array's length).
 *
 * What stays behind: the two mappings (pity, open rolls) and the old commits' bodies, whose places
 * are hashed from their slot's number. Under the new code they read as empty. The checks use a
 * fresh buyer and new commits, so they need none of them. Each check compares what it reads before
 * and after the swap, so a wrong move (a Sepolia Rolls laid out otherwise) fails there, by name.
 */
import { toHex, type Hex } from "viem";

/** Sepolia's Rolls of 2026-12-02: staking + stakingLocked, rollPrice, signer, and the commits' length. */
const MOVED_SLOTS = [3n, 4n, 5n, 8n] as const;

const slotHex = (slot: bigint) => toHex(slot, { size: 32 });

interface StorageReader {
  getStorageAt(a: { address: Hex; slot: Hex }): Promise<Hex | undefined>;
}
interface CodeWriter {
  setCode(a: { address: Hex; bytecode: Hex }): Promise<void>;
  setStorageAt(a: { address: Hex; index: Hex; value: Hex }): Promise<void>;
}

export async function swapInNewRolls(pub: StorageReader, anvil: CodeWriter, rolls: Hex, newCode: Hex): Promise<void> {
  const values = await Promise.all(MOVED_SLOTS.map((slot) => pub.getStorageAt({ address: rolls, slot: slotHex(slot) })));
  await anvil.setCode({ address: rolls, bytecode: newCode });
  for (const [k, slot] of MOVED_SLOTS.entries()) {
    await anvil.setStorageAt({ address: rolls, index: slotHex(slot + 1n), value: values[k] ?? slotHex(0n) });
  }
}
