/**
 * The game's own cards, drawn though they are not dictionary words: the beta group's welcome
 * (`/s/HEYOO/card`, lib/telegram.ts). Add to this list only for a card the game itself sends.
 *
 * Its own file, with no imports, so that lib/economy.ts can name it without loading lib/showcase.ts
 * (which loads the word list): a house card is Common, as it was when an unknown word was Common.
 */
export const HOUSE_CARDS: readonly string[] = ["HEYOO"];
