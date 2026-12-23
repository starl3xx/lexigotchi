/**
 * Whether this tab has shown the homepage. Its "how it works" and the game's intro are the same
 * four steps (lib/howItWorks), so somebody who comes from the homepage isn't shown them twice:
 * the intro counts as seen (GameApp's OnboardingHost), and the Cheat sheet still replays it.
 *
 * Kept for the tab only (sessionStorage), and never sent anywhere.
 */
const KEY = "lexigotchi:saw-home:v1";

export function markSawHome(): void {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    /* storage blocked: the intro shows */
  }
}

export function sawHome(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
