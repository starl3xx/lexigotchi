/**
 * The collab pitch pages' illustrations (./CollabPage; decisions.md, "The collab pitch page"): one
 * entry a company, and each has a page of its own at `/collab/{slug}` (the owner, 2026-11-28: "can
 * you make the bankr collab page lexigotchi.fun/collab/bankr? we'll make ones for Clanker and Base
 * as well... they help w/the pitch").
 *
 * **This is the ONE file that names a real company** (tests/collab-page.test.tsx holds that). An
 * entry is an illustration, never a set: it is these values and two files in public/collab/.
 *
 * TO ADD A COMPANY
 * 1. **Find its own brand guide first, and follow it.** The first draft of the first entry was
 *    drawn before its guide was found, and broke it in three places. Use the supplied mark, only
 *    scaled (never redrawn, recolored, or rebuilt); use the guide's own color values, **its primary
 *    as `a`** (the card's border and ribbon take the FIRST color: lib/collabLook, decisions.md #87);
 *    and write in the entry's note any rule the card can't keep, for the owner to weigh (what the
 *    collab stock's wall does with the two colors among them: its wash and its pinstripes).
 * 2. **Its five words are words of the dictionary** (`isWord`). The first is the card on the page.
 * 3. **The stamp** is the mark as a PNG the game would take (lib/sets/rules sniffStamp, 256 KB at
 *    most), on no ground: `public/collab/{slug}-symbol.png`.
 * 4. **The back** is one picture from the game's own back renderer. Put the entry in a throwaway
 *    LOCAL database as its only set (revealed and released), run the site against it, take
 *    `/s/{WORD}/back`, fill its four clear corners with the color of its own edge (the box it
 *    stands in is the card's one corner: globals.css, .card-corner), and save it as
 *    `public/collab/{slug}-back.webp`, with no alpha. Its "One of N Legendary words" counts this
 *    set's five: the test says what N must be.
 * 5. Nothing else: the route lists this file's slugs, and the tests run over every entry.
 */

export interface Pitch {
  /** The company's name, as it writes it. */
  partner: string;
  /** The made-up set's name. */
  set: string;
  /** Its two colors, "#rrggbb", the brand's primary first: `a` is the card's border and ribbon. The card never draws them as given (lib/collabLook). */
  a: string;
  b: string;
  /** Its mark and its card's back, under public/. */
  stamp: string;
  back: string;
  /** Five words of the dictionary. The first is the card on the page. */
  words: readonly [string, string, string, string, string];
}

export const PITCHES = {
  /**
   * Bankr. The owner: "a mockup of the BANKR collab card (front and back)", "Look up Bankr's
   * colors and its TV logo and use those and also make sure the page is clear that the Bankr thing
   * is for illustration purposes only", "it should maintain their brand's guidelines".
   *
   * Its guide is bankr-brand.vercel.app (September 2026).
   * - **The mark** is its supplied Symbol ("Full Color, on light"), only scaled, on the seal's
   *   light disc: the guide says the Symbol is "always used exactly as supplied".
   * - **The colors** are the guide's own Purple and Orange, the owner's choice ("bankr is purple
   *   and orange... you can see it here https://bankr.bot").
   * - **Two of the guide's rules the card does not keep, his to weigh:** its gradients are "never
   *   orange to purple", and a set's tiles blend its two colors; and its name is "never set in
   *   type", while the card spells BANKR in the game's tiles, because BANKR is a word of the
   *   dictionary and a card is its word.
   * - **The wall of its stock card, his to weigh under the first of those.** Since 2026-11-29 the
   *   page's card stands on the collab stock (lib/cardArt/collabStock), whose wall carries the
   *   stock card's two-color wash and pinstripes in the set's colors. The wash DOES run from purple
   *   to orange: the purple behind the word, the orange toward the card's corners, faint (under a
   *   fifth of full strength everywhere). And the pinstripes are tones of the two colors, not the
   *   guide's own values: the hairline is the purple quieted with a quarter of the orange and some
   *   grey, and the bolder stripe, the dado's upper rule, and the seal's line are the orange taken
   *   a tenth of the way toward the purple, so that it shows on paper.
   * - **The words:** the last is the owner's ("SMILE should be YIELD"). It is a WORD of the game
   *   here, drawn in tiles, never copy about what a word earns (tests/copy-rules.test.ts allows
   *   it in this file for that reason).
   */
  bankr: {
    partner: "Bankr",
    set: "The Bankr Set",
    a: "#7c3aed",
    b: "#ff5f39",
    stamp: "/collab/bankr-symbol.png",
    back: "/collab/bankr-back.webp",
    words: ["BANKR", "AGENT", "SWAPS", "COINS", "YIELD"],
  },
  /**
   * Base. The owner (2026-11-29): "after the collab page is updated, I want one for Base. Brand
   * guidelines: https://brand.base.org. BASED, DENIM, BUILD, STOCK, TRADE".
   *
   * Its guide is brand.base.org (downloaded official kit `base-brand.zip`, July 2025 assets).
   * - **The mark** is the official supplied "The Square" (`Base_square_blue.png`, Base Blue
   *   `#0000ff` with 5% corner radius and 60% corner smoothing), only scaled, centered on the
   *   seal's light paper disc (~53% of the circular seal diameter, matching the guide's ~50%
   *   circular-mask breathing-room rule for light grounds).
   * - **The colors** are Base Blue `#0000ff` (primary) and Cerulean `#3c8aff` (secondary blue from
   *   the guide's own palette). Through `collabCardLook` and `collabBack`, Base Blue stays exact
   *   `#0000ff` for both the front frame ink and back plate primary ground.
   * - **One rule of the guide the card does not keep, his to weigh:** the guide says not to lead
   *   with gradients in core comms and to keep hex values locked rather than interpolating shades,
   *   while a set's tiles and back plate blend its two colors (`collabFinish` / `collabBack`). The
   *   Square mark itself, the seal rim, and the card frame stay flat `#0000ff` / `#3c8aff`.
   * - **The wall of its stock card, his to weigh under that same rule.** Since 2026-11-29 the
   *   page's card stands on the collab stock (lib/cardArt/collabStock), whose wall carries the
   *   stock card's two-color wash and pinstripes in the set's colors. The wash is a faint gradient
   *   of the two blues: Base Blue behind the word, Cerulean toward the card's corners (under a
   *   fifth of full strength everywhere). And the pinstripes are tints, not the locked values: the
   *   hairline is Base Blue quieted with a quarter of Cerulean and some grey (`#1c29c2`, at about
   *   a third of full strength), and the bolder stripe is Cerulean at about seven tenths. The
   *   dado's two rules are the two blues at full strength, under that wash.
   */
  base: {
    partner: "Base",
    set: "The Base Set",
    a: "#0000ff",
    b: "#3c8aff",
    stamp: "/collab/base-symbol.png",
    back: "/collab/base-back.webp",
    words: ["BASED", "DENIM", "BUILD", "STOCK", "TRADE"],
  },
  /**
   * Clanker. The owner (2026-11-29): "I need a collab page for Clanker https://clanker.world/ ...
   * you can use CLANK, SWAPS, ROBOT, CHART, DEGEN as the initial set".
   *
   * Its guide is the Brand Assets reference in the official Clanker docs
   * (`https://clanker.gitbook.io/clanker-documentation/references/brand-assets`, backed by
   * `clanker-devco/DOCS`), which defines three colors — Brand `#8A63D2` ("The default Clanker
   * purple"), Dark `#000000` ("Light backgrounds"), and White `#FFFFFF` ("Dark backgrounds and
   * photos") — and supplies SVGs for the full logo and logo mark in each.
   * - **The mark** is the official supplied Brand Logo Mark (`clanker-logo-mark-brand.svg`, the
   *   three ascending bars in `#8A63D2`, 129 × 109), only scaled to PNG on a transparent ground
   *   and centered on the seal's light paper disc.
   * - **The colors** are Brand `#8a63d2` (primary `a`, from the Brand Assets table) and light
   *   lavender `#c9b2f7` (secondary `b`, from `clanker.world`’s own purple palette; chosen by the
   *   owner on 2026-11-29 over Dark `#000000` and White `#ffffff` so the pinstripes and tiles stay
   *   purple and lavender rather than turning charcoal). On the front, `collabCardLook` darkens
   *   `#8a63d2` slightly to `#7f5bbf` so the frame, ribbon lettering, and seal rim clear 4.5:1 on
   *   card paper, pulls `#c9b2f7` to `#9d7ed5` for the seal's inner ring and bolder pinstripe, and
   *   sets the ribbon tails to pale lavender `#f4f0fe`. On the back, `collabBack` deepens
   *   `#8a63d2` to `#5b4283` for the engraved field against a `#4a4153` outer border with lavender
   *   `#cebaf8` linework.
   * - **The wall of its stock card, his to weigh:** the Brand Assets page lists only flat solid
   *   values (`#8A63D2`, `#000000`, `#FFFFFF`), while a collab set's tiles blend the two colors
   *   and the collab stock card (lib/cardArt/collabStock) lays a faint purple-to-lavender wash
   *   over the window (under a fifth of full strength) with pinstripes that are tones of those two
   *   colors — the hairline is `#70579a` (around a third strength), and the bolder stripe and
   *   upper dado rule are `#9d7ed5`. The Logo Mark itself stays exact `#8A63D2` on clean paper.
   */
  clanker: {
    partner: "Clanker",
    set: "The Clanker Set",
    a: "#8a63d2",
    b: "#c9b2f7",
    stamp: "/collab/clanker-symbol.png",
    back: "/collab/clanker-back.webp",
    words: ["CLANK", "SWAPS", "ROBOT", "CHART", "DEGEN"],
  },
} as const satisfies Record<string, Pitch>;

export type PitchSlug = keyof typeof PITCHES;

/** Every page there is, in the order the entries are written. */
export const PITCH_SLUGS = Object.keys(PITCHES) as PitchSlug[];

/** The entry for a page's address, or null: only this file's own slugs are pages. */
export function pitchOf(slug: string): Pitch | null {
  return Object.prototype.hasOwnProperty.call(PITCHES, slug) ? PITCHES[slug as PitchSlug] : null;
}

/** Beside the cards, in these words. */
export const illustrationOf = (pitch: Pick<Pitch, "partner">): string =>
  `Illustration only. ${pitch.partner} is not a partner and has not endorsed this card. Its name and logo are its own.`;
