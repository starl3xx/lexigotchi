/**
 * The PRODUCT's bounty theme rotation — the single source both the keeper and the UI read.
 *
 * The keeper picks a period's theme as `period % THEMES.length` and bakes the index into the
 * epoch's on-chain `meta`; the screens render the same index. Before this module existed the
 * keeper rotated over the SIM's theme list, which carries extra experiment themes (7 vs 5) — the
 * indices silently diverged, so the screen would eventually display a different theme than the
 * one the keeper actually paid. One list, imported by both, ends that class of bug.
 *
 * The sim keeps its own longer list on purpose (it sweeps experimental themes); this one is what
 * ships. Order is API: appending is safe, reordering renumbers every future period's meta.
 */
export const THEMES: { name: string; short: string; test: (w: string) => boolean }[] = [
  { name: "Contains a rare letter (Q / Z / X / J)", short: "rare letters", test: (w) => /[QZXJ]/.test(w) },
  { name: "Has a repeated letter", short: "double letters", test: (w) => new Set(w).size < w.length },
  { name: "Ends in -ING", short: "-ING", test: (w) => w.endsWith("ING") },
  { name: "Starts with a vowel", short: "vowel-start", test: (w) => "AEIOU".includes(w[0]) },
  { name: "Ends in Y", short: "-Y", test: (w) => w.endsWith("Y") },
  { name: "Has adjacent double letters", short: "adjacent doubles", test: (w) => /(.)\1/.test(w) },
  { name: "Has three or more vowels", short: "3+ vowels", test: (w) => (w.match(/[AEIOU]/g)?.length ?? 0) >= 3 },
  { name: "Has only one vowel (A / E / I / O / U)", short: "one vowel", test: (w) => (w.match(/[AEIOU]/g)?.length ?? 0) === 1 },
  { name: "Ends in -ER", short: "-ER", test: (w) => w.endsWith("ER") },
  { name: "Starts and ends with the same letter", short: "bookends", test: (w) => w[0] === w[4] },
  { name: "Starts with S", short: "starts with S", test: (w) => w.startsWith("S") },
  { name: "Contains a K or W", short: "K or W", test: (w) => /[KW]/.test(w) },
  { name: "Ends in a vowel (A / E / I / O / U)", short: "vowel-end", test: (w) => "AEIOU".includes(w[4]) },
  { name: "Has two vowels in a row", short: "vowel pair", test: (w) => /[AEIOU]{2}/.test(w) },
  { name: "Contains C and H", short: "C and H", test: (w) => w.includes("C") && w.includes("H") },
  { name: "Starts with two consonants", short: "consonant blend", test: (w) => /^[^AEIOUY]{2}/.test(w) },
  { name: "Ends in -ED", short: "-ED", test: (w) => w.endsWith("ED") },
  { name: "Has no A or E", short: "no A or E", test: (w) => !/[AE]/.test(w) },
  { name: "Contains a V or F", short: "V or F", test: (w) => /[VF]/.test(w) },
  { name: "Ends in -AL, -EL, or -LE", short: "-AL / -EL / -LE", test: (w) => /(?:AL|EL|LE)$/.test(w) },
];

/**
 * A theme's short name as a pill shows it, with a capital: "Bookends", "Double letters", "-ING"
 * (starl3xx, 2026-11-30: "The bounty should also be capitalized in the pill... Bookends instead
 * of bookends"). `short` itself stays lower case, because sentences use it ("for double letters").
 */
export const themePill = (short: string): string => short.charAt(0).toUpperCase() + short.slice(1);

/** The theme index for a weekly period (period = floor(utcDay / 7)). */
export function themeForPeriod(period: number): number {
  return period % THEMES.length;
}
