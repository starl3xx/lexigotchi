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
   * guidelines: https://brand.base.org." Updated 2026-11-30: BASED, DENIM, BUILD, COINS, CHAIN.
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
    words: ["BASED", "DENIM", "BUILD", "COINS", "CHAIN"],
  },
  /**
   * Aero. The owner (2026-12-01): "you can build /aero and /morpho and /degen".
   *
   * Its brand kit is aero.xyz/brand/ (downloaded official `aero-icon.png` / `aero-icon.svg`).
   * - **The mark** is the official supplied Aero pinwheel icon (`aero-icon.png`, vivid blue
   *   `#154afa`, periwinkle `#8c9fff`, and red `#ff1100`), only trimmed of empty canvas margin and
   *   scaled onto transparent ground, centered on the seal's light paper disc.
   * - **The colors** are the pinwheel mark's own two hero colors: Aero Blue `#154afa` (primary) and
   *   Aero Red `#ff1100` (secondary). Through `collabCardLook`, Aero Blue stays exact `#154afa` for
   *   the front frame border, ribbon, and seal rim, and Aero Red stays exact `#ff1100` for the seal
   *   accent line.
   * - **One thing to weigh against the brand kit:** Aero's kit supplies flat multi-color marks
   *   without a published two-color gradient spec, while a set's tiles (`collabFinish`) and back
   *   plate (`collabBack`) blend and deepen the two colors. The pinwheel mark itself stays untouched.
   * - **The wall of its stock card, his to weigh:** on the collab stock (`lib/cardArt/collabStock`),
   *   the wall carries a faint radial wash running from Aero Blue behind the word toward Aero Red at
   *   the corners (under a fifth of full strength), and pinstripes toned from the two colors rather
   *   than the raw hex values so every letter keeps full contrast.
   */
  aero: {
    partner: "Aero",
    set: "The Aero Set",
    a: "#154afa",
    b: "#ff1100",
    stamp: "/collab/aero-symbol.png",
    back: "/collab/aero-back.webp",
    words: ["WINGS", "POOLS", "SWAPS", "GAUGE", "VOTES"],
  },
  /**
   * Morpho. The owner (2026-12-01): "you can build /aero and /morpho and /degen".
   *
   * Its brand guide is brand.morpho.org (downloaded official `Morpho-logo-symbol-lightmode.svg`).
   * - **The mark** is the official supplied light-mode butterfly Symbol (`#004ec3` and `#2470ff`),
   *   rasterized and scaled only, centered on the seal's light paper disc.
   * - **The colors** are the guide's own Brand Blue `#3c80ff` (primary) and Black `#15181a`
   *   (secondary), matching the guide's opening color rule ("Our signature blue and black hues are
   *   inspired by the captivating Morpho butterfly"). Through `collabCardLook`, Brand Blue darkens
   *   slightly to `#356bd0` so frame lettering meets paper contrast, while Morpho Black stays exact
   *   `#15181a` for the seal accent line and back plate border band.
   * - **Two details to weigh against the guide:** the guide's graphics use soft blue gradients on
   *   clean grids rather than blending Brand Blue into Black, and its hex palette is fixed; a set's
   *   tiles (`collabFinish`) blend the two colors and `collabCardLook` / `collabBack` darken Brand
   *   Blue for legibility. The butterfly mark itself stays untouched.
   * - **The wall of its stock card, his to weigh:** on the collab stock (`lib/cardArt/collabStock`),
   *   the wall carries a faint wash from Brand Blue behind the word toward Morpho Black at the
   *   corners (under a fifth of full strength), and pinstripes toned from those two colors rather
   *   than the guide's exact hex values.
   */
  morpho: {
    partner: "Morpho",
    set: "The Morpho Set",
    a: "#3c80ff",
    b: "#15181a",
    stamp: "/collab/morpho-symbol.png",
    back: "/collab/morpho-back.webp",
    words: ["MORPH", "VAULT", "LOANS", "RATES", "STACK"],
  },
  /**
   * Moonwell. The owner (2026-12-01): "Moonwell is good for next one" (replacing the removed
   * prospect page after they passed).
   *
   * Its brand guide is docs.moonwell.fi/moonwell/discover/branding (Revision 1.0, April 2026).
   * - **The mark** is the official supplied Standalone Mark (`512x512` PNG, twin Spacesuit
   *   `#f2f2f2` crescents on the Moonwell Blue `#2474da` rounded tile), used verbatim without
   *   redrawing or recoloring, centered on the seal's light paper disc. The guide explicitly lists
   *   "tight corners of co-branded cards" as an approved slot for the standalone mark.
   * - **The colors** are the guide's own Moonwell Blue `#2474da` (primary: "Blue leads") and
   *   Re-entry Orange `#fd6e31` (secondary accent: "campaign hero frames, headline announcement
   *   cards, and rewards artwork"). Through `collabCardLook`, Moonwell Blue darkens slightly to
   *   `#236bc6` for paper contrast, while Re-entry Orange tones to `#d16d4f` on the seal line and
   *   soft `#ffeee6` on the ribbon tails.
   * - **Two details to weigh against the guide:** the guide says to use Re-entry Orange sparingly
   *   and keeps flat palette roles, while a set's tiles (`collabFinish`) blend the two colors and
   *   the back plate (`collabBack`) frames Moonwell Blue with deepened Re-entry Orange. Also note
   *   the guide's attribution rule: always write exact "Moonwell" (never "MoonWell" or "Moonwell
   *   Finance"). The standalone mark itself stays untouched.
   * - **The wall of its stock card, his to weigh:** on the collab stock (`lib/cardArt/collabStock`),
   *   the wall carries a faint wash from Moonwell Blue behind the word toward Re-entry Orange at
   *   the corners (under a fifth of full strength), and pinstripes toned from those two colors
   *   rather than the guide's raw hex values so every letter keeps full contrast.
   */
  moonwell: {
    partner: "Moonwell",
    set: "The Moonwell Set",
    a: "#2474da",
    b: "#fd6e31",
    stamp: "/collab/moonwell-symbol.png",
    back: "/collab/moonwell-back.webp",
    words: ["LUNAR", "WELLS", "ORBIT", "VAULT", "LENDS"],
  },
  /**
   * Doodles. The owner (2026-12-01): "I have a connection at Doodles... can you prep a page for
   * them? with DOODS, MELLO (we can add that later if they join), etc?"
   *
   * Doodles does not publish a public PDF brand book; assets and colors come directly from its
   * official Rainbow Puke avatar / `$DOOD` mark (used across `@doodles` and CoinGecko).
   * - **The mark** is the official supplied 250x250 Rainbow Puke Doodle icon, masked cleanly into
   *   a circle on transparent ground so it sits concentric inside the seal's light paper disc
   *   without redrawing or recoloring.
   * - **The colors** are sampled straight from that official mark: Doodles Pastel Pink `#ffaddb`
   *   (primary) and Hoodie Sky Blue `#7eb1f7` (secondary). Because both pastels are light,
   *   `collabCardLook` deepens `#ffaddb` to `#8d5e74` for frame lettering contrast on paper and
   *   `collabBack` deepens both on the back plate while keeping `#ffaddb` for the engraved lines
   *   and both pastels on the tile faces.
   * - **Words note:** `DOODS` is already in the dictionary (`MELLO` is not yet in `dictionary.ts`
   *   and can be added if they come on board), paired with four existing Doodles-world dictionary
   *   words: `TOAST` (Burnt Toast), `DREAM` (DreamNet), `SPACE` (Space Doodles), and `CLOUD`.
   * - **One thing to weigh:** because Doodles has no published brand book, confirm with the team
   *   whether they prefer this circular Rainbow Puke avatar or a standalone wordmark/character
   *   mark, and confirm their final two colors and five words (including whether to add `MELLO`).
   * - **The wall of its stock card, his to weigh:** on the collab stock (`lib/cardArt/collabStock`),
   *   the wall carries a faint wash from Doodles Pink behind the word toward Sky Blue at the
   *   corners (under a fifth of full strength), and pinstripes toned from those two pastels so
   *   every letter keeps full contrast.
   */
  doodles: {
    partner: "Doodles",
    set: "The Doodles Set",
    a: "#ffaddb",
    b: "#7eb1f7",
    stamp: "/collab/doodles-symbol.png",
    back: "/collab/doodles-back.webp",
    words: ["DOODS", "TOAST", "DREAM", "SPACE", "CLOUD"],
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
