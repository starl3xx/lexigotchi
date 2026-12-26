/**
 * The letter picture's look, named in its address (`/l/{id}/card?look=…`): a marketplace keeps a
 * picture by its address, so a new look is a new address. Raise it whenever the picture changes.
 * 1 was the letter on the dark table (2026-11-28, read by no marketplace). 2 is the letter on the
 * game's engraved paper under the card's crosshatch, with its points and a rare letter's twinkle (the
 * owner, 2026-11-28, of the proposal: "your proposals are great"). 3 updates the character hands to
 * the sculpted vaudeville 3-finger glove with soft downward-tucked rest thumbs and medium linework.
 *
 * Kept in its own zero-import module so client components (such as MailSheet's rare-pull image
 * saver) can reference `LETTER_LOOK` without pulling `src/lib/dictionary.ts` into the browser bundle.
 */
export const LETTER_LOOK = 3;
