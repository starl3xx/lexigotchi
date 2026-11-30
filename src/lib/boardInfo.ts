/**
 * What each leaderboard counts, in words: the game's Leaderboard screen and the bot's
 * `/leaderboard` (lib/telegramLeaderboard) both say it from here, so the two can't describe a board
 * differently. Pure: the screen is a client component.
 *
 * The boards themselves are lib/world `buildLeaderboards` (all time) and `buildMonthlyLeaderboards`
 * (this UTC month), served by the shared world (lib/worldSnapshot).
 */
export type BoardKey = "words" | "letters" | "raised" | "wins";
export type BoardScope = "all" | "month";

export interface BoardInfo {
  key: BoardKey;
  label: string;
  unit: (n: number) => string;
  blurbAll: string;
  blurbMonth: (month: string) => string;
}

export const BOARD_INFO: readonly BoardInfo[] = [
  {
    key: "words",
    label: "Words",
    unit: (n) => (n === 1 ? "word" : "words"),
    blurbAll: "Words owned, staked or held.",
    blurbMonth: (m) => `Words spelled in ${m}.`,
  },
  {
    key: "letters",
    label: "Letters",
    unit: (n) => (n === 1 ? "letter" : "letters"),
    blurbAll: "Every letter, loose or spelled into words.",
    blurbMonth: (m) => `Letters opened in ${m}.`,
  },
  {
    key: "raised",
    label: "UPPERCASE",
    unit: (n) => (n === 1 ? "letter" : "letters"),
    blurbAll: "UPPERCASE letters, loose or in words.",
    blurbMonth: (m) => `Letters raised to UPPERCASE in ${m}.`,
  },
  {
    key: "wins",
    label: "Jackpot wins",
    unit: (n) => (n === 1 ? "win" : "wins"),
    blurbAll: "Daily jackpots won.",
    blurbMonth: (m) => `Daily jackpots won in ${m}.`,
  },
];

export const boardInfo = (key: BoardKey): BoardInfo => BOARD_INFO.find((b) => b.key === key)!;
