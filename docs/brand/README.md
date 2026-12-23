# The logos, as files

Made by `npm run brand:art` (`scripts/brand-art.tsx`) from one source,
`src/lib/cardArt/logo.ts` and `seal.ts`. Do not edit these files by hand: change the source and run
the script, so the app icon, these exports, and the seal on a card's back stay the same drawing.

## A, the primary logo

The tile on the game's paper, with the eyes the letters have. It is the app icon, the browser
tab's icon, and the mini app's icon.

| File | Use |
|---|---|
| `logo-a.svg` | The drawing itself, for print and for any size. No paper grain (a grain is pixels). |
| `logo-a-1024.png` … `logo-a-16.png` | With the paper grain. 1024 and 512 for stores and listings, 192 and 180 for home screens, 64, 32, and 16 for tabs. |

## B, the seal

A gilded tile on engraved blue. Round by design: use it where a mark is stamped on something or
cut to a circle.

| File | Use |
|---|---|
| `logo-b.svg`, `logo-b-1024.png` … `logo-b-16.png` | Square, the blue to every edge. A round crop cuts nothing that matters. |
| `logo-b-round.svg`, `logo-b-round-1024.png`, `-512`, `-256` | The circle alone on a clear ground: stickers, profile pictures. |
| `logo-b-one-ink.svg` | One ink (here the game's ink, `#1b1714`), for pressing into a material or printing in one color. Its eyes are inverted for one ink: the eyeball is inked and the pupil is clear. Change the color by replacing `#1b1714` in the file. |

Under 32 px, B's engraving is too fine to see and it reads as a gold tile on blue. For a browser
tab, use A.

## The lockup

A's tile standing where the name's first letter would, then EXIGOTCHI: one word. The name's
letters are outlines of Söhne Fett, the face of the L inside the tile, so no font is needed. There
is no lockup with the seal (starl3xx, 2026-11-27).

| File | Use |
|---|---|
| `lockup.svg`, `lockup-512.png`, `lockup-128.png` | On a light ground: the name in the game's ink. The pictures have a clear ground. |
| `lockup-on-dark.svg`, `lockup-on-dark-512.png`, `lockup-on-dark-128.png` | On a dark ground: the name in the game's paper. The tile is the same. |
| `lockup-one-ink.svg`, `lockup-one-ink-on-dark.svg` | One ink, for a stamp or a single-colour print. Use the one made for the ground. |
| `name.svg`, `name-on-dark.svg` | The name alone, for a place too tight for a mark. |

Every drawing above also comes as two pictures on a clear ground, 512 and 128 px tall
(`lockup-one-ink-512.png`, `name-on-dark-128.png`, and so on). An "on dark" picture is light, so it
shows nothing on a white page.

- **The eyes never invert.** On any ground an eye is a light eyeball with a dark pupil. That is why
  one ink has two files: never recolour one to make the other.
- **Alive only where it is drawn live** (`src/components/brand/Lockup.tsx`): the eyes blink and
  glance in the game, on the landing page, on a shared word's page, and on a shared earnings page.
  In the share video they move on the video's written score. Every file is still.
- Where a mark must be square (an app icon, a tab, a profile picture), use A, not the lockup.

### Where the lockup is used

Wherever the game is named: the game's rail and phone header, its intro, the landing page, a
shared word's page and a shared earnings page, the page after linking X, the unsubscribe page, the
operator console, the corner of the share video and of a saved picture, the game's own link
picture, the head of every email, the player docs' logo, and this repository's README. A link
card carries no name. New places draw the lockup; none sets the name in type.

### Files the same script makes, outside this folder

| File | Use |
|---|---|
| `public/brand/lockup-email.png` | The emails' header. The card's paper is IN the picture (a clear ground would vanish in a mail program that turns a page dark). 507 × 108, shown at 169 × 36. |
| `public/brand/logo-b-192.png` | B, the blue-ground seal at 192 × 192, for circular `@lexigotchi` profile avatars on the site (e.g., the landing page X feed popup). |
| `docs-site/logo/lockup.svg`, `lockup-on-dark.svg` | The player docs' logo, for light and dark. The same drawings as the two files above. |
| `public/favicon.ico` | The site's `/favicon.ico`, for a robot or an old app that asks for that address by habit (every page names `/icon-192.png` in a tag, so a browser does not need it). A at 16, 32, and 48 pixels, as uncompressed bitmaps (`lib/cardArt/ico`). |
| `public/brand/collection/letters-8.png`, `words-8.png` | The NFT collections' own pictures, 1,024 square: A for "Lexigotchi Letters" and B for "Lexigotchi Words" (`lib/cardArt/collectionArt`; decisions.md #73, part 2). A marketplace shows them at 24 to 96 pixels, in a circle or a rounded square. The number in each name is the look's (`COLLECTION_ART_LOOK`, currently `8`): a new look is a new file. |
| `public/brand/collection/letters-banner-8.png` | The Letters collection's banner, 2,800 × 1,050: seven loose letters spell "Letters" (the L raised, in its glory) on the game's paper as a stage, under the card stock's crosshatch. Drawn by the game's own letter rig. A phone shows the middle 16:9. |
| `public/brand/collection/words-banner-8.png` | The Words collection's banner, 2,800 × 1,050: three card fronts on the engraved table (a Legendary, an Uncommon, and a Mythic word), each the server's own picture of that card. |
| `docs-site/images/docs-card-2.png` | The player docs' link picture: what an app shows under a link to any docs page. Paper, the lockup, and "Docs" on an ink pill, 1,200 × 630 (`lib/cardArt/docsCard`; `docs-site/docs.json` names it). **Its look's number is in its name:** a new look is a new file, never new bytes in this one. |

## The Telegram packs

Drawn by `npm run telegram:stickers` (`scripts/telegram-stickers.tsx`; the plan is
`src/lib/telegramPacks.ts`) from the game's own letter rig and the two logos above, and made through
@lexigotchi_bot on the owner's word (starl3xx, 2026-12-02). Both packs belong to the owner's
Telegram account, so he can edit them in @Stickers.

| Pack | What is in it |
|---|---|
| [Lexigotchi letters](https://t.me/addemoji/lexigotchi_letters_by_lexigotchi_bot) (custom emoji) | A, the round seal B, then every letter tile with its eyes and no rarity or gilding: a to z, then A to Z. Then the game's 38 icons: the 25 game objects, the five rarity marks, the star, crown, and twinkle, and the five from the icon review (idle, two coins, the two wishlist hearts, and the flame), drawn for 32 px on a thin paper edge. 100 × 100, still. The bot lays some of the icons over the emoji its messages open with (decisions.md #109). |
| [Lexigotchi](https://t.me/addstickers/lexigotchi_by_lexigotchi_bot) (stickers) | Six moving words (HEYOO, gm, gn, GRAIL, GG, oops), each standing on a die-cut of the card's paper with an ink line, then A and B, still. |

A sticker or emoji is filed under the emoji in `telegramPacks.ts`. A rerun of the upload only adds
what is missing from a pack's end. A changed drawing is swapped in its place by the same run, named
with `--replace` (such as `--replace icon-pot,icon-asleep`), which records its new id; a swap by hand
in @Stickers would leave the bot naming the old one.

## Where B is used in the game

- The back of every card: pressed into the material in one ink (`src/lib/cardArt/seal.ts`).
- The plastic case's sticker, in colour, inside its inner rule (decisions.md #89).
- The `@lexigotchi` avatar in the landing page X feed popup (`public/brand/logo-b-192.png`, matching the X profile picture).

Outside the game, A and B are the first two emoji and the last two stickers of the Telegram packs
(above). Other places it could go (not built): round profile pictures on X, Farcaster, and Telegram; the
corner of a saved card picture and the share video; a stamp on the share picture's table; the mark
of an official Shop item; the head of the reminder emails.
