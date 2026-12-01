/**
 * The dictionary's salts (decisions.md #106): each word's leaf in the Merkle tree `Words.claim`
 * checks is (word, tier, salt), and the salt is an HMAC of the word under a SECRET that only this
 * server and the owner's machine hold (`DICTIONARY_SALT_SECRET`, Vercel Production and
 * `.env.local`; never in this public repository, never logged).
 *
 * Why: every claim carries its Merkle proof in public calldata. With unsalted leaves, anyone could
 * hash the public dictionary and match the proof's neighbouring hashes, and so work out which words
 * the root leaves out (the words held back in sets). With salts, a neighbouring hash matches no word
 * anyone can compute. The proof route hands out the salt of the word being claimed, with its proof;
 * that word is claimable, so its salt says nothing about a held word.
 *
 * Server only: `node:crypto` keeps this out of a browser bundle (the build fails if a client
 * component ever imports it). Losing or changing the secret is recoverable: a new secret gives a new
 * root, and the owner sends it with `Words.setDictionaryRoot` (`npm run sets -- reserve`).
 */
import { createHmac } from "node:crypto";
import { NETWORK } from "./network";

export const SALT_SECRET_ENV = "DICTIONARY_SALT_SECRET";
/** A secret shorter than this is refused: it must not be guessable (`openssl rand -hex 32` gives 64). */
export const SALT_SECRET_MIN = 32;

/** The secret isn't set (or is too short): no salted tree can be built here. */
export class MissingSaltSecret extends Error {
  constructor() {
    super(`${SALT_SECRET_ENV} is not set (or is shorter than ${SALT_SECRET_MIN} characters)`);
    this.name = "MissingSaltSecret";
  }
}

function secretOf(secret: string | undefined): string {
  if (!secret || secret.length < SALT_SECRET_MIN) throw new MissingSaltSecret();
  return secret;
}

/** A word's salt: HMAC-SHA256 of the network and the UPPERCASE word, as a bytes32. */
export function dictionarySalt(word: string, secret: string | undefined = process.env[SALT_SECRET_ENV], chainId: number = NETWORK.id): `0x${string}` {
  const msg = `lexigotchi/dictionary-salt/v1/${chainId}/${word.trim().toUpperCase()}`;
  return `0x${createHmac("sha256", secretOf(secret)).update(msg).digest("hex")}`;
}

/**
 * What `treeWithout` takes for the salted format: the salt of each word, and a short key that tells
 * trees built with different secrets apart in its cache (an HMAC of a fixed text: it says nothing
 * of the secret). Throws `MissingSaltSecret` when the secret isn't set.
 */
export function saltOptions(secret: string | undefined = process.env[SALT_SECRET_ENV], chainId: number = NETWORK.id): { salt: (word: string) => `0x${string}`; saltKey: string } {
  const s = secretOf(secret);
  return {
    salt: (word) => dictionarySalt(word, s, chainId),
    saltKey: createHmac("sha256", s).update(`lexigotchi/dictionary-salt/v1/${chainId}/key`).digest("hex").slice(0, 16),
  };
}
