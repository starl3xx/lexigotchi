/**
 * Near-miss retention helpers (Forever Loops #1):
 * - After opening an envelope that doesn't immediately finish a new word, surface the single best
 *   unclaimed word that is now 1 letter away (wished first, then words nudged by this pull, then
 *   rarest) so an envelope tear bridges directly into the Market.
 * - On Today's NextSteps card, surface a quiet milestone progress line when the player is 1 word
 *   from unlocking the next trio of card faces (3, 5, or 10 words spelled) or 1 step from
 *   Holographic (Gilded 4).
 */
import type { Tier } from "./economy";
import { oneLetterShort, rarestFirstBy } from "./market/deals";
import { FACE_MILESTONES, faceListText, type SceneId } from "./scenes";
import type { LetterBag } from "./wordNeed";

export interface PackNearMiss {
  word: string;
  /** Lowercase missing letter ("q", "g", ...). */
  missingLetter: string;
  /** 0..25 index of the missing letter. */
  missingIdx: number;
  tier: Tier;
  wished: boolean;
  /** True when at least one letter from this envelope appears in `word`. */
  touchedByPull: boolean;
  /** How many other unclaimed words this same missing letter would also finish. */
  alsoCount: number;
}

export interface FaceMilestoneNudge {
  current: number;
  target: number;
  faces: readonly SceneId[];
  faceList: string;
}

export interface HoloMilestoneNudge {
  word: string;
  tier: Tier;
}

/**
 * Pick the single strongest "1 letter away" unclaimed word after an envelope lands.
 * Ranking: wished words first, then words that include a letter from this pull, then rarest tier.
 */
export function pickPackNearMiss({
  here,
  all,
  unclaimed,
  pulledLetters,
  tierOf,
  wished = null,
}: {
  here: LetterBag;
  all: LetterBag;
  unclaimed: Iterable<string>;
  /** 0..25 letter indices pulled in this envelope. */
  pulledLetters: readonly number[];
  tierOf: (word: string) => Tier;
  wished?: ReadonlySet<string> | null;
}): PackNearMiss | null {
  const byMissing = oneLetterShort(here, all, unclaimed, tierOf, wished);
  if (byMissing.size === 0) return null;

  const pulledChars = new Set(pulledLetters.map((i) => String.fromCharCode(65 + i)));
  const byRarity = rarestFirstBy(tierOf, wished);
  let best: PackNearMiss | null = null;

  for (const [missingIdx, words] of byMissing) {
    if (words.length === 0) continue;
    const missingLetter = String.fromCharCode(97 + missingIdx);
    for (const word of words) {
      const isWished = Boolean(wished?.has(word));
      const touchedByPull = pulledChars.size > 0 && [...word].some((ch) => pulledChars.has(ch));
      const candidate: PackNearMiss = {
        word,
        missingLetter,
        missingIdx,
        tier: tierOf(word),
        wished: isWished,
        touchedByPull,
        alsoCount: Math.max(0, words.length - 1),
      };
      if (!best) {
        best = candidate;
        continue;
      }
      if (candidate.wished !== best.wished) {
        if (candidate.wished) best = candidate;
        continue;
      }
      if (candidate.touchedByPull !== best.touchedByPull) {
        if (candidate.touchedByPull) best = candidate;
        continue;
      }
      if (byRarity(candidate.word, best.word) < 0) {
        best = candidate;
      }
    }
  }
  return best;
}

/**
 * Return a face-unlock milestone nudge only when the player is 1 spelled word away from the next
 * permanent unlock trio (2 -> 3, 4 -> 5, or 9 -> 10).
 */
export function nextFaceMilestoneNudge(wordsSpelled: number): FaceMilestoneNudge | null {
  if (!Number.isFinite(wordsSpelled) || wordsSpelled <= 0) return null;
  const next = FACE_MILESTONES.find((m) => m.words > wordsSpelled);
  if (!next || next.words - wordsSpelled !== 1) return null;
  return {
    current: wordsSpelled,
    target: next.words,
    faces: next.faces,
    faceList: faceListText(next.faces),
  };
}

/**
 * Return a Holographic nudge when the player owns a connected-wallet word (not listed for sale)
 * sitting at Gilded 4 (prestigeLevel === 4), 1 ascension step from Holographic.
 */
export function nextHoloMilestoneNudge(
  words: readonly { word: string; mine?: boolean; prestigeLevel?: number }[],
  tierOf: (word: string) => Tier,
  forSale?: ReadonlySet<string> | null,
): HoloMilestoneNudge | null {
  const ready = words.filter((w) => w.mine && !forSale?.has(w.word) && (w.prestigeLevel ?? 0) === 4);
  if (ready.length === 0) return null;
  const order = rarestFirstBy(tierOf);
  ready.sort((a, b) => order(a.word, b.word));
  return { word: ready[0].word, tier: tierOf(ready[0].word) };
}
